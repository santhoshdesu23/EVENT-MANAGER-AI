import type { ReviewFinding, ScheduleItem } from '../schemas/index.js';

export function timeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function findDependencyCycle<T extends { id: string }>(
  items: readonly T[],
  depsOf: (item: T) => readonly string[],
): string[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (item: T): string[] => {
    state.set(item.id, 1);
    stack.push(item.id);
    for (const depId of depsOf(item)) {
      const dep = byId.get(depId);
      if (!dep) continue;
      if (state.get(dep.id) === 1) return [...stack.slice(stack.indexOf(dep.id)), dep.id];
      if (!state.has(dep.id)) {
        const found = visit(dep);
        if (found.length) return found;
      }
    }
    stack.pop();
    state.set(item.id, 2);
    return [];
  };
  for (const item of items) {
    if (!state.has(item.id)) {
      const found = visit(item);
      if (found.length) return found;
    }
  }
  return [];
}

/** Deterministic schedule integrity check: format, intervals, overlaps, dependencies, cycles. */
export function auditSchedule(items: readonly ScheduleItem[]): ReviewFinding[] {
  const findings: ReviewFinding[] = [];
  if (items.length < 3) {
    findings.push({
      id: 'sched-too-few',
      deliverable: 'schedule',
      severity: 'critical',
      issue: `Schedule only has ${items.length} activities; at least 3 distinct blocks are needed.`,
      whyItMatters:
        'An incomplete event-day timeline leaves arrivals, main program, or wrap-up uncovered.',
      fixInstruction: 'Provide at least 3 chronological non-overlapping event-day schedule blocks.',
    });
    return findings;
  }

  const ids = new Set<string>();
  const parsed = items.map((item) => {
    if (ids.has(item.id)) {
      findings.push({
        id: `sched-dup-${item.id}`,
        deliverable: 'schedule',
        severity: 'critical',
        issue: `Duplicate schedule item id "${item.id}".`,
        whyItMatters: 'Dependency links and timeline entries become ambiguous.',
        fixInstruction: `Assign a unique id to "${item.activity}".`,
      });
    }
    ids.add(item.id);
    const start = timeToMinutes(item.startTime);
    const end = timeToMinutes(item.endTime);
    if (start < 0 || end < 0 || start >= end) {
      findings.push({
        id: `sched-time-${item.id}`,
        deliverable: 'schedule',
        severity: 'critical',
        issue: `Activity "${item.activity}" has invalid time range ${item.startTime}–${item.endTime}.`,
        whyItMatters: 'End time must be strictly after start time in 24-hour HH:MM format.',
        fixInstruction: `Set valid HH:MM startTime < endTime for "${item.activity}".`,
      });
    }
    return { item, start, end };
  });

  const sorted = [...parsed].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (prev && curr && prev.start >= 0 && curr.start >= 0 && curr.start < prev.end) {
      findings.push({
        id: `sched-overlap-${curr.item.id}`,
        deliverable: 'schedule',
        severity: 'critical',
        issue: `"${curr.item.activity}" (${curr.item.startTime}–${curr.item.endTime}) overlaps "${prev.item.activity}" (${prev.item.startTime}–${prev.item.endTime}).`,
        whyItMatters: 'Overlapping main schedule blocks cause double-booking and confusion.',
        fixInstruction: `Adjust "${curr.item.activity}" so its startTime is at or after ${prev.item.endTime}.`,
      });
    }
  }

  const byId = new Map(parsed.map((p) => [p.item.id, p]));
  for (const { item, start } of parsed) {
    for (const depId of item.dependencies) {
      if (depId === item.id || !ids.has(depId)) {
        findings.push({
          id: `sched-dep-${item.id}-${depId}`,
          deliverable: 'schedule',
          severity: 'critical',
          issue: `Schedule item "${item.activity}" references invalid dependency "${depId}".`,
          whyItMatters: 'Broken or self-referential dependencies corrupt timeline sequencing.',
          fixInstruction: `Remove or fix dependency "${depId}" on "${item.activity}".`,
        });
      } else {
        const dep = byId.get(depId);
        if (dep && dep.start > start && dep.start >= 0 && start >= 0) {
          findings.push({
            id: `sched-order-${item.id}-${depId}`,
            deliverable: 'schedule',
            severity: 'critical',
            issue: `"${item.activity}" (${item.startTime}) starts before its dependency "${dep.item.activity}" (${dep.item.startTime}).`,
            whyItMatters: 'A dependent activity cannot run before its prerequisite finishes.',
            fixInstruction: `Schedule "${item.activity}" after "${dep.item.activity}" finishes.`,
          });
        }
      }
    }
  }
  const cycle = findDependencyCycle(items, (i) => i.dependencies);
  if (cycle.length > 0) {
    findings.push({
      id: 'sched-cycle',
      deliverable: 'schedule',
      severity: 'critical',
      issue: `Circular schedule dependency detected: ${cycle.join(' -> ')}.`,
      whyItMatters: 'Cyclic dependencies cannot be ordered chronologically.',
      fixInstruction: 'Break the circular dependency in schedule items.',
    });
  }
  return findings;
}

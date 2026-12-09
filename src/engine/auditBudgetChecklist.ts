import type {
  Category,
  ReviewFinding,
  WorkhorseBudgetAllocation,
  WorkhorseChecklistItem,
} from '../schemas/index.js';
import { isValidISO } from './dates.js';
import { formatINR } from './money.js';
import { findDependencyCycle } from './auditSchedule.js';

/** Deterministic budget arithmetic audit: exact sum, contingency presence, valid percentages. */
export function auditBudget(
  allocations: readonly WorkhorseBudgetAllocation[],
  totalBudget: number,
): ReviewFinding[] {
  const findings: ReviewFinding[] = [];
  if (allocations.length < 3) {
    findings.push({
      id: 'budget-too-few',
      deliverable: 'budget',
      severity: 'critical',
      issue: `Only ${allocations.length} budget categories provided; need at least 3.`,
      whyItMatters: 'An event budget must separate venue, food/operations, and contingency.',
      fixInstruction:
        'Allocate the budget across at least 3 relevant categories including contingency.',
    });
  }
  const seen = new Set<Category>();
  let sum = 0;
  for (const row of allocations) {
    if (seen.has(row.category)) {
      findings.push({
        id: `budget-dup-${row.category}`,
        deliverable: 'budget',
        severity: 'critical',
        issue: `Duplicate budget category "${row.category}".`,
        whyItMatters: 'Duplicate rows double-count spending.',
        fixInstruction: `Include "${row.category}" at most once.`,
      });
    }
    seen.add(row.category);
    if (!Number.isInteger(row.allocatedAmount) || row.allocatedAmount < 0) {
      findings.push({
        id: `budget-neg-${row.category}`,
        deliverable: 'budget',
        severity: 'critical',
        issue: `Category "${row.category}" has invalid amount ${row.allocatedAmount}.`,
        whyItMatters: 'Budget allocations must be non-negative integer rupees.',
        fixInstruction: `Set a valid integer rupee amount >= 0 for "${row.category}".`,
      });
    }
    sum += row.allocatedAmount;
    const expectedPct = totalBudget > 0 ? (row.allocatedAmount / totalBudget) * 100 : 0;
    if (totalBudget > 0 && Math.abs(row.percentage - expectedPct) > 0.6) {
      findings.push({
        id: `budget-pct-${row.category}`,
        deliverable: 'budget',
        severity: 'warning',
        issue: `${row.category} percentage (${row.percentage}%) does not match ${formatINR(row.allocatedAmount)} (${expectedPct.toFixed(1)}%).`,
        whyItMatters: 'Displayed shares must reflect actual rupee allocations.',
        fixInstruction: `Update percentage of ${row.category} to ${expectedPct.toFixed(1)}%.`,
      });
    }
  }
  if (sum !== totalBudget) {
    const diff = sum - totalBudget;
    findings.push({
      id: 'budget-sum-mismatch',
      deliverable: 'budget',
      severity: 'critical',
      issue:
        diff > 0
          ? `Allocated total ${formatINR(sum)} exceeds total budget ${formatINR(totalBudget)} by ${formatINR(diff)}.`
          : `Allocated total ${formatINR(sum)} falls short of total budget ${formatINR(totalBudget)} by ${formatINR(-diff)}.`,
      whyItMatters:
        'All allocations must add up exactly to the user total budget without silent overrun.',
      fixInstruction: `Adjust allocations so they sum strictly to ${formatINR(totalBudget)}.`,
    });
  }
  const contingency = allocations.find((a) => a.category === 'contingency' || a.isContingency);
  if (!contingency || contingency.allocatedAmount <= 0) {
    findings.push({
      id: 'budget-no-contingency',
      deliverable: 'budget',
      severity: 'critical',
      issue: 'Emergency contingency allocation is missing or zero.',
      whyItMatters: 'Events frequently face unexpected add-ons or vendor surcharges.',
      fixInstruction: 'Include an explicit contingency category with ~10% of the budget.',
    });
  } else if (totalBudget >= 1000 && (contingency.allocatedAmount / totalBudget) * 100 < 5) {
    findings.push({
      id: 'budget-thin-contingency',
      deliverable: 'budget',
      severity: 'warning',
      issue: 'Contingency buffer is under 5% of total budget.',
      whyItMatters:
        'A buffer below 5% offers thin protection against last-minute guest or vendor changes.',
      fixInstruction: 'Consider keeping emergency contingency near 10%.',
    });
  }
  return findings;
}

/** Deterministic checklist audit: stage coverage, valid deadlines, acyclic dependencies. */
export function auditChecklist(
  tasks: readonly WorkhorseChecklistItem[],
  eventDate: string,
  today: string,
): ReviewFinding[] {
  const findings: ReviewFinding[] = [];
  if (tasks.length < 4) {
    findings.push({
      id: 'check-too-few',
      deliverable: 'checklist',
      severity: 'critical',
      issue: `Checklist only has ${tasks.length} tasks; at least 4 actionable tasks are required.`,
      whyItMatters: 'A sparse checklist leaves key preparation steps untracked.',
      fixInstruction: 'Provide actionable tasks covering planning, verification, and event day.',
    });
  }
  const stages = new Set(tasks.map((t) => t.stage));
  if (!stages.has('pre_event_verification')) {
    findings.push({
      id: 'check-no-verify',
      deliverable: 'checklist',
      severity: 'critical',
      issue: 'Checklist is missing a pre-event verification stage task.',
      whyItMatters:
        'Final headcount, AV, and vendor confirmations catch mistakes before guests arrive.',
      fixInstruction: 'Add at least one pre_event_verification task shortly before the event date.',
    });
  }
  if (!stages.has('event_day')) {
    findings.push({
      id: 'check-no-event-day',
      deliverable: 'checklist',
      severity: 'critical',
      issue: 'Checklist is missing an event-day execution task.',
      whyItMatters: 'On-site coordination must be tracked on the checklist.',
      fixInstruction: 'Add at least one event_day task.',
    });
  }

  const byId = new Map<string, WorkhorseChecklistItem>();
  for (const task of tasks) {
    if (byId.has(task.id)) {
      findings.push({
        id: `check-dup-${task.id}`,
        deliverable: 'checklist',
        severity: 'critical',
        issue: `Duplicate checklist task id "${task.id}".`,
        whyItMatters: 'Task completion and dependency tracking require unique IDs.',
        fixInstruction: `Assign a unique id to "${task.title}".`,
      });
    }
    byId.set(task.id, task);
    if (!isValidISO(task.deadline)) {
      findings.push({
        id: `check-bad-date-${task.id}`,
        deliverable: 'checklist',
        severity: 'critical',
        issue: `Task "${task.title}" has invalid deadline "${task.deadline}".`,
        whyItMatters: 'Deadlines must be valid YYYY-MM-DD calendar dates.',
        fixInstruction: `Set a valid YYYY-MM-DD deadline <= ${eventDate} for "${task.title}".`,
      });
    } else if (task.deadline > eventDate && task.stage !== 'post_event') {
      findings.push({
        id: `check-after-event-${task.id}`,
        deliverable: 'checklist',
        severity: 'critical',
        issue: `Preparation task "${task.title}" has deadline ${task.deadline} after event date ${eventDate}.`,
        whyItMatters:
          'Preparation and verification tasks must complete on or before the event date.',
        fixInstruction: `Move deadline for "${task.title}" to on or before ${eventDate}.`,
      });
    } else if (eventDate >= today && task.deadline < today) {
      findings.push({
        id: `check-past-${task.id}`,
        deliverable: 'checklist',
        severity: 'warning',
        issue: `Task "${task.title}" deadline (${task.deadline}) is already in the past.`,
        whyItMatters: 'Schedules should start from today onward for upcoming events.',
        fixInstruction: `Move deadline for "${task.title}" to at least ${today}.`,
      });
    }
  }

  for (const task of tasks) {
    for (const depId of task.dependencies) {
      const dep = byId.get(depId);
      if (!dep || depId === task.id) {
        findings.push({
          id: `check-dep-${task.id}-${depId}`,
          deliverable: 'checklist',
          severity: 'critical',
          issue: `Task "${task.title}" references unknown or self dependency "${depId}".`,
          whyItMatters: 'Invalid dependencies prevent accurate scheduling.',
          fixInstruction: `Fix dependencies on "${task.title}".`,
        });
      } else if (
        isValidISO(dep.deadline) &&
        isValidISO(task.deadline) &&
        dep.deadline > task.deadline
      ) {
        findings.push({
          id: `check-dep-order-${task.id}-${depId}`,
          deliverable: 'checklist',
          severity: 'critical',
          issue: `Task "${task.title}" (${task.deadline}) is due before prerequisite "${dep.title}" (${dep.deadline}).`,
          whyItMatters: 'A dependent task cannot finish before its prerequisite.',
          fixInstruction: `Set "${dep.title}" deadline on or before ${task.deadline}.`,
        });
      }
    }
  }
  const cycle = findDependencyCycle(tasks, (t) => t.dependencies);
  if (cycle.length > 0) {
    findings.push({
      id: 'check-cycle',
      deliverable: 'checklist',
      severity: 'critical',
      issue: `Circular checklist dependency detected: ${cycle.join(' -> ')}.`,
      whyItMatters: 'Tasks with cyclic dependencies cannot be completed sequentially.',
      fixInstruction: 'Remove the circular dependency between checklist tasks.',
    });
  }
  return findings;
}

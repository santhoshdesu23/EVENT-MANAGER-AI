import type { Plan } from '../schemas/index.js';
import { addDays } from './dates.js';
import { categoryLabel, eventTypeLabel, STAGE_LABELS } from './presets.js';
import type { ScheduledTask } from './timeline.js';

const encoder = new TextEncoder();

/** RFC 5545 text escaping: backslash, semicolon, comma and newlines. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Folds lines at <= 75 UTF-8 octets (RFC 5545) without splitting multi-byte characters. */
export function foldUtf8(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n ');
}

const compact = (iso: string) => iso.replace(/-/g, '');
const compactTime = (iso: string, hhmm: string) => `${compact(iso)}T${hhmm.replace(':', '')}00`;

function allDayEvent(
  uid: string,
  stamp: string,
  date: string,
  summary: string,
  description: string,
) {
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${compact(stamp)}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(date)}`,
    `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
  ];
}

function timedEvent(
  uid: string,
  stamp: string,
  date: string,
  startTime: string,
  endTime: string,
  summary: string,
  description: string,
) {
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${compact(stamp)}T000000Z`,
    `DTSTART:${compactTime(date, startTime)}`,
    `DTEND:${compactTime(date, endTime)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
  ];
}

/**
 * Calendar file for the event day schedule and every open checklist task on its effective date.
 */
export function timelineToIcs(
  plan: Plan,
  schedule: readonly ScheduledTask[],
  stamp: string,
): string {
  const occasion = eventTypeLabel(plan.occasion, plan.customEventName);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Event Manager AI//Celebration and Event Planner//EN',
    'CALSCALE:GREGORIAN',
    ...allDayEvent(
      `event-${plan.eventDate}@eventmanager.ai`,
      stamp,
      plan.eventDate,
      `${occasion} day`,
      `${plan.guests} guests. Planned with Event Manager AI.`,
    ),
  ];
  for (const item of plan.schedule) {
    lines.push(
      ...timedEvent(
        `sched-${item.id}-${plan.eventDate}@eventmanager.ai`,
        stamp,
        plan.eventDate,
        item.startTime,
        item.endTime,
        item.activity,
        item.description,
      ),
    );
  }
  for (const task of schedule) {
    if (task.status === 'done') continue;
    const owner = task.assignee ?? task.responsibleRole;
    const ownerNote = owner ? ` Owner: ${owner}.` : '';
    lines.push(
      ...allDayEvent(
        `${task.id}-${plan.eventDate}@eventmanager.ai`,
        stamp,
        task.effectiveDate,
        task.title,
        `${occasion}: ${categoryLabel(plan.occasion, task.category)}.${ownerNote}`,
      ),
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldUtf8).join('\r\n') + '\r\n';
}

/** Exports the event-day schedule as a clean Markdown summary for sharing or printing. */
export function scheduleToMarkdown(plan: Plan): string {
  const title = eventTypeLabel(plan.occasion, plan.customEventName);
  const lines = [
    `# ${title} — Event Schedule (${plan.eventDate})`,
    `Guests: ${plan.guests}`,
    '',
    '| Time | Activity | Priority | Details |',
    '| --- | --- | --- | --- |',
    ...plan.schedule.map(
      (item) =>
        `| ${item.startTime}–${item.endTime} | ${item.activity} | ${item.priority.toUpperCase()} | ${item.description} |`,
    ),
  ];
  return lines.join('\n') + '\n';
}

function csvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

/** Exports the actionable checklist as RFC 4180 CSV. */
export function checklistToCsv(scheduled: readonly ScheduledTask[]): string {
  const header = [
    'Stage',
    'Task',
    'Priority',
    'Deadline',
    'Responsible Role',
    'Status',
    'Description',
  ];
  const rows = scheduled.map((t) => [
    STAGE_LABELS[t.stage],
    t.title,
    t.priority,
    t.effectiveDate,
    t.assignee ?? t.responsibleRole ?? '',
    t.status,
    t.description ?? '',
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

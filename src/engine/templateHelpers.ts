import type { ChecklistStage, Priority, ScheduleItem, Task, Category } from '../schemas/index.js';

export type Template = Omit<Task, 'status'>;

export const t = (
  id: string,
  title: string,
  category: Category,
  stage: ChecklistStage,
  priority: Priority,
  responsibleRole: string,
  leadDays: number,
  durationDays: number,
  dependsOn: string[] = [],
): Template => ({
  id,
  title,
  category,
  stage,
  priority,
  responsibleRole,
  leadDays,
  durationDays,
  dependsOn,
});

export const s = (
  id: string,
  startTime: string,
  endTime: string,
  activity: string,
  description: string,
  priority: Priority = 'medium',
  dependencies: string[] = [],
): ScheduleItem => ({
  id,
  startTime,
  endTime,
  activity,
  description,
  priority,
  dependencies,
});

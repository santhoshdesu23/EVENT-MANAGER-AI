import type { EventType, ScheduleItem } from '../schemas/index.js';
import type { Template } from './templateHelpers.js';
import { TASK_TEMPLATES_WEDDING_BIRTHDAY } from './taskTemplatesWeddingBirthday.js';
import { TASK_TEMPLATES_ANNIVERSARY_CUSTOM } from './taskTemplatesAnniversaryCustom.js';
import { TASK_TEMPLATES_PROFESSIONAL } from './taskTemplatesProfessional.js';
import { TASK_TEMPLATES_CAMPUS_COMMUNITY } from './taskTemplatesCampusCommunity.js';
import { RUN_SHEETS_PERSONAL } from './runSheetPersonal.js';
import { RUN_SHEETS_ORG } from './runSheetOrg.js';

export const TASK_TEMPLATES: Record<EventType, Template[]> = {
  ...TASK_TEMPLATES_WEDDING_BIRTHDAY,
  ...TASK_TEMPLATES_ANNIVERSARY_CUSTOM,
  ...TASK_TEMPLATES_PROFESSIONAL,
  ...TASK_TEMPLATES_CAMPUS_COMMUNITY,
};

export const RUN_SHEETS: Record<EventType, ScheduleItem[]> = {
  ...RUN_SHEETS_PERSONAL,
  ...RUN_SHEETS_ORG,
};

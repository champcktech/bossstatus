import type { Timestamp } from 'firebase/firestore';

export type LineFormat = 'standard' | 'table' | 'compact';

export interface RosterEntry {
  order: number;
  firstName: string;
  lastName: string;
  position: string;
  remark: string;
}

export interface DailyRosterDoc {
  workspaceId: string;
  date: string; // YYYY-MM-DD
  entries: RosterEntry[];
  dayNote: string;
  copiedToLineAt: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExecutiveDoc {
  id: string;
  workspaceId: string;
  firstName: string;
  lastName: string;
  position: string;
  defaultRemark: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkspaceSettingsDoc {
  workspaceId: string;
  morningNotifyEnabled: boolean;
  morningNotifyTime: string; // HH:MM
  lineFormat: LineFormat;
  lineHeader: string;
  lineFooter: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  FIRST_NAME_MAX: 100,
  LAST_NAME_MAX: 100,
  POSITION_MAX: 100,
  REMARK_MAX: 200,
  DAY_NOTE_MAX: 500,
  LINE_HEADER_MAX: 120,
  LINE_FOOTER_MAX: 120,
  MAX_ENTRIES: 30,
  TIME_REGEX: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export const REMARK_PRESETS = [
  'มาปฏิบัติงาน',
  'ไปราชการ',
  'ประชุมภายนอก',
  'ลาพักผ่อน',
  'ลากิจ',
  'Work from Home',
] as const;

export const INITIAL_EXECUTIVES_SEED = [
  {
    firstName: 'นายไวยวิทย์',
    lastName: 'ศรีบุญยวง',
    position: 'ผจก.',
    defaultRemark: 'มาปฏิบัติงาน',
    sortOrder: 1,
    isActive: true,
  },
  {
    firstName: 'นายประสาร',
    lastName: 'หน่อแก้ว',
    position: 'รจก.(ท)',
    defaultRemark: 'มาปฏิบัติงาน',
    sortOrder: 2,
    isActive: true,
  },
  {
    firstName: 'นายอดิภล',
    lastName: 'โรจนรัตน์',
    position: 'ชจก.(ล)',
    defaultRemark: 'มาปฏิบัติงาน',
    sortOrder: 3,
    isActive: true,
  },
];

export function sanitizeEntries(entries: RosterEntry[]): RosterEntry[] {
  return entries
    .slice(0, FIELD_LIMITS.MAX_ENTRIES)
    .map((item, idx) => ({
      order: idx + 1,
      firstName: item.firstName.trim().slice(0, FIELD_LIMITS.FIRST_NAME_MAX) || '-',
      lastName: item.lastName.trim().slice(0, FIELD_LIMITS.LAST_NAME_MAX),
      position: item.position.trim().slice(0, FIELD_LIMITS.POSITION_MAX) || '-',
      remark: item.remark.trim().slice(0, FIELD_LIMITS.REMARK_MAX) || 'มาปฏิบัติงาน',
    }));
}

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

export interface MeetingEntry {
  order: number;
  time: string;
  title: string;
  location: string;
  attendees: string;
  note: string;
}

export interface DailyMeetingsDoc {
  workspaceId: string;
  date: string; // YYYY-MM-DD
  meetings: MeetingEntry[];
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

export type AccessRole = 'editor' | 'admin';

export interface AdminUserDoc {
  id: string;
  workspaceId: string;
  email: string;
  label: string;
  role?: AccessRole;
  addedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AttachmentSection = 'roster' | 'meetings';

export type AttachmentMimeType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif';

export interface AttachmentDoc {
  id: string;
  workspaceId: string;
  date: string; // YYYY-MM-DD
  section: AttachmentSection;
  fileName: string;
  mimeType: AttachmentMimeType;
  fileSize: number;
  chunkCount: number;
  previewDataUrl: string;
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
  MEETING_TIME_MAX: 40,
  MEETING_TITLE_MAX: 200,
  MEETING_LOCATION_MAX: 150,
  MEETING_ATTENDEES_MAX: 200,
  MEETING_NOTE_MAX: 200,
  ADMIN_EMAIL_MAX: 128,
  ADMIN_LABEL_MAX: 100,
  ATTACHMENT_FILE_NAME_MAX: 180,
  ATTACHMENT_FILE_SIZE_MAX: 5242880,
  ATTACHMENT_RAW_UPLOAD_MAX: 4.5 * 1024 * 1024,
  ATTACHMENT_CHUNK_CHARS: 650000,
  ATTACHMENT_MAX_CHUNKS: 12,
  ATTACHMENT_PREVIEW_MAX: 120000,
  ATTACHMENT_MAX_PER_SECTION: 5,
  MAX_ENTRIES: 30,
  TIME_REGEX: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  ADMIN_EMAIL_REGEX: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/,
} as const;

export const REMARK_PRESETS = [
  'มาปฏิบัติงาน',
  'มาปฏิบัติงาน(รักษาการแทน)',
  'มาปฏิบัติงาน(ปฏิบัติงานแทน)',
  'ไปราชการ',
  'ประชุมภายนอก',
  'ลาพักผ่อน',
  'ลากิจ',
  'Work from Home',
] as const;

export const MEETING_TIME_PRESETS = [
  '09:00 - 11:00 น.',
  '09:30 - 12:00 น.',
  '13:30 - 16:00 น.',
  'ตลอดวัน',
] as const;

export const MEETING_LOCATION_PRESETS = [
  'ห้องประชุมใหญ่',
  'ห้องประชุมเล็ก',
  'Webex',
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

export function sanitizeMeetings(meetings: MeetingEntry[]): MeetingEntry[] {
  return meetings
    .slice(0, FIELD_LIMITS.MAX_ENTRIES)
    .filter((item) => item.title.trim().length > 0 || item.time.trim().length > 0 || item.location.trim().length > 0)
    .map((item, idx) => ({
      order: idx + 1,
      time: item.time.trim().slice(0, FIELD_LIMITS.MEETING_TIME_MAX),
      title: item.title.trim().slice(0, FIELD_LIMITS.MEETING_TITLE_MAX) || 'ประชุม',
      location: item.location.trim().slice(0, FIELD_LIMITS.MEETING_LOCATION_MAX),
      attendees: item.attendees.trim().slice(0, FIELD_LIMITS.MEETING_ATTENDEES_MAX),
      note: item.note.trim().slice(0, FIELD_LIMITS.MEETING_NOTE_MAX),
    }));
}

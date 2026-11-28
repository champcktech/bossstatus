/**
 * Security Rules Verification Suite (Google Admin RBAC + Public Read-Only)
 */

export interface SecurityRuleTestCase {
  id: number;
  name: string;
  auth: { email: string; emailVerified: boolean } | null;
  method: 'GET' | 'LIST' | 'PATCH' | 'POST' | 'DELETE';
  path: string;
  payload?: Record<string, unknown>;
  expectedStatus: 403;
}

export const SECURITY_RULE_CASES: SecurityRuleTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write on DailyRoster Rejected',
    auth: null,
    method: 'POST',
    path: 'dailyRosters/2026-11-27',
    payload: { workspaceId: 'default', date: '2026-11-27', entries: [], dayNote: '', copiedToLineAt: '' },
    expectedStatus: 403,
  },
  {
    id: 2,
    name: 'Non-Admin Google User Write on DailyMeetings Rejected',
    auth: { email: 'viewer@gmail.com', emailVerified: true },
    method: 'POST',
    path: 'dailyMeetings/2026-11-27',
    payload: { workspaceId: 'default', date: '2026-11-27', meetings: [], copiedToLineAt: '' },
    expectedStatus: 403,
  },
  {
    id: 3,
    name: 'Email Spoofing (email_verified = false) Rejected',
    auth: { email: 'champ5698@gmail.com', emailVerified: false },
    method: 'PATCH',
    path: 'settings/default',
    payload: { morningNotifyEnabled: false },
    expectedStatus: 403,
  },
  {
    id: 4,
    name: 'Self-Assigned Admin Registration Rejected',
    auth: { email: 'viewer@gmail.com', emailVerified: true },
    method: 'POST',
    path: 'admins/viewer@gmail.com',
    payload: { workspaceId: 'default', email: 'viewer@gmail.com', label: 'Self', role: 'admin', addedBy: 'viewer@gmail.com' },
    expectedStatus: 403,
  },
  {
    id: 13,
    name: 'Data-Entry Helper (editor) Cannot Modify Settings',
    auth: { email: 'helper@gmail.com', emailVerified: true },
    method: 'PATCH',
    path: 'settings/default',
    payload: { morningNotifyEnabled: false },
    expectedStatus: 403,
  },
  {
    id: 5,
    name: 'Non-Root Admin List Scraping Rejected',
    auth: { email: 'viewer@gmail.com', emailVerified: true },
    method: 'LIST',
    path: 'admins',
    expectedStatus: 403,
  },
  {
    id: 6,
    name: 'Cross-User Admin PII Read Rejected',
    auth: { email: 'viewer@gmail.com', emailVerified: true },
    method: 'GET',
    path: 'admins/other@gmail.com',
    expectedStatus: 403,
  },
  {
    id: 7,
    name: 'Shadow Ghost Field Injection on Settings',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'PATCH',
    path: 'settings/default',
    payload: { workspaceId: 'default', isAdmin: true },
    expectedStatus: 403,
  },
  {
    id: 8,
    name: 'Settings Delete Forbidden Even For Admin',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'DELETE',
    path: 'settings/default',
    expectedStatus: 403,
  },
  {
    id: 9,
    name: 'Path ID Poisoning on Executive',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'PATCH',
    path: 'executives/invalid$id!',
    payload: { workspaceId: 'default', firstName: 'Test' },
    expectedStatus: 403,
  },
  {
    id: 10,
    name: 'Invalid Date ID on DailyMeetings',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'PATCH',
    path: 'dailyMeetings/not-a-date',
    payload: { workspaceId: 'default', date: 'not-a-date', meetings: [] },
    expectedStatus: 403,
  },
  {
    id: 11,
    name: 'Timestamp Forgery on DailyRoster',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'PATCH',
    path: 'dailyRosters/2026-11-27',
    payload: { workspaceId: 'default', date: '2026-11-27', createdAt: '2020-01-01T00:00:00Z' },
    expectedStatus: 403,
  },
  {
    id: 12,
    name: 'Array Exhaustion Attack (> 30 entries)',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'PATCH',
    path: 'dailyRosters/2026-11-27',
    payload: {
      workspaceId: 'default',
      date: '2026-11-27',
      entries: Array.from({ length: 31 }, (_, i) => ({
        order: i + 1,
        firstName: 'A',
        lastName: 'B',
        position: 'C',
        remark: 'D',
      })),
    },
    expectedStatus: 403,
  },
  {
    id: 14,
    name: 'Disallowed Attachment MIME Type (text/html) Rejected',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'POST',
    path: 'attachments/att_xss_1',
    payload: {
      workspaceId: 'default',
      date: '2026-11-27',
      section: 'meetings',
      fileName: 'bad.html',
      mimeType: 'text/html',
      fileSize: 100,
      chunkCount: 1,
      previewDataUrl: '',
    },
    expectedStatus: 403,
  },
  {
    id: 15,
    name: 'Orphaned Attachment Chunk Without Parent Rejected',
    auth: { email: 'champ5698@gmail.com', emailVerified: true },
    method: 'POST',
    path: 'attachments/missing_parent/chunks/chunk_0',
    payload: {
      workspaceId: 'default',
      chunkIndex: 0,
      data: 'AA==',
    },
    expectedStatus: 403,
  },
];


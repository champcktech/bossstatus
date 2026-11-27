/**
 * Security Rules Verification Suite (Direct Workspace Mode)
 */

export interface SecurityRuleTestCase {
  id: number;
  name: string;
  method: 'GET' | 'PATCH' | 'POST' | 'DELETE';
  path: string;
  payload?: Record<string, unknown>;
  expectedStatus: 403;
}

export const SECURITY_RULE_CASES: SecurityRuleTestCase[] = [
  {
    id: 1,
    name: 'Shadow Ghost Field Injection on Settings',
    method: 'PATCH',
    path: 'settings/default',
    payload: { workspaceId: 'default', isAdmin: true },
    expectedStatus: 403,
  },
  {
    id: 2,
    name: 'Settings Delete Forbidden',
    method: 'DELETE',
    path: 'settings/default',
    expectedStatus: 403,
  },
  {
    id: 3,
    name: 'Settings List Scraping Forbidden',
    method: 'GET',
    path: 'settings',
    expectedStatus: 403,
  },
  {
    id: 4,
    name: 'Path ID Poisoning on Executive',
    method: 'PATCH',
    path: 'executives/invalid$id!',
    payload: { workspaceId: 'default', firstName: 'Test' },
    expectedStatus: 403,
  },
  {
    id: 5,
    name: 'Invalid Date ID on DailyRoster',
    method: 'PATCH',
    path: 'dailyRosters/not-a-date',
    payload: { workspaceId: 'default', date: 'not-a-date', entries: [] },
    expectedStatus: 403,
  },
  {
    id: 6,
    name: 'Timestamp Forgery on DailyRoster',
    method: 'PATCH',
    path: 'dailyRosters/2026-11-27',
    payload: { workspaceId: 'default', date: '2026-11-27', createdAt: '2020-01-01T00:00:00Z' },
    expectedStatus: 403,
  },
  {
    id: 7,
    name: 'Array Exhaustion Attack (> 30 entries)',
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
    id: 8,
    name: 'Array Element Type Poisoning',
    method: 'PATCH',
    path: 'dailyRosters/2026-11-27',
    payload: { workspaceId: 'default', date: '2026-11-27', entries: ['invalid'] },
    expectedStatus: 403,
  },
];

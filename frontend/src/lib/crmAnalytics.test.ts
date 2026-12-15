import { describe, expect, it } from 'vitest';
import { crmOverview, followupBucket } from './crmAnalytics';
import type { Lead } from './crmTypes';
const lead = (
  id: number,
  status: Lead['status'],
  budget = 0,
  source = 'Manual',
  assignedUserId?: number
): Lead => ({ id, name: `Lead ${id}`, phone: '9876543210', status, budget, source, assignedUserId });
describe('CRM analytics', () => {
  it('calculates conversion, active pipeline value and source/owner breakdowns', () => {
    const result = crmOverview(
      [
        lead(1, 'New Enquiry', 8000, 'Website', 101),
        lead(2, 'Converted', 9000, 'Referral', 101),
        lead(3, 'Lost', 7000, 'Website'),
        lead(4, 'Interested', 8500, 'Manual', 102),
      ],
      [],
      [],
      [],
      Date.parse('2026-12-15T10:00:00Z')
    );
    expect(result.total).toBe(4);
    expect(result.active).toBe(2);
    expect(result.conversionRate).toBe(25);
    expect(result.pipelineValue).toBe(16500);
    expect(result.sources).toEqual([
      { name: 'Website', count: 2 },
      { name: 'Manual', count: 1 },
      { name: 'Referral', count: 1 },
    ]);
    expect(result.assignees.map((a) => a.id)).toEqual([101, 102]);
  });
  it('separates overdue, today and upcoming follow-ups', () => {
    const now = Date.parse('2026-12-15T10:00:00Z');
    expect(followupBucket('2026-12-14T10:00:00Z', now)).toBe('overdue');
    expect(followupBucket('2026-12-15T11:00:00Z', now)).toBe('today');
    expect(followupBucket('2026-12-16T10:00:00Z', now)).toBe('upcoming');
  });
  it('uses India calendar days for reminders across UTC midnight', () => {
    const now = Date.parse('2026-12-15T18:45:00Z');
    expect(followupBucket('2026-12-15T19:00:00Z', now)).toBe('today');
    expect(followupBucket('2026-12-16T19:00:00Z', now)).toBe('upcoming');
  });
});

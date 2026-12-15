import type { Booking, CrmActivity, CrmOverview, Followup, Lead } from './crmTypes';
import { leadStages } from './crmTypes';

export const followupBucket = (dueAt: string, now = Date.now()): 'overdue' | 'today' | 'upcoming' => {
  const due = new Date(dueAt);
  const current = new Date(now);
  if (due.getTime() < now) return 'overdue';
  const day = (date: Date) => {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    return `${p.find((x) => x.type === 'year')?.value}-${p.find((x) => x.type === 'month')?.value}-${p.find((x) => x.type === 'day')?.value}`;
  };
  if (day(due) === day(current)) return 'today';
  return 'upcoming';
};

export function crmOverview(
  leads: Lead[],
  followups: Followup[],
  bookings: Booking[],
  activities: CrmActivity[],
  now = Date.now()
): CrmOverview {
  const active = leads.filter((l) => !['Converted', 'Lost'].includes(l.status));
  const converted = leads.filter((l) => l.status === 'Converted').length;
  const lost = leads.filter((l) => l.status === 'Lost').length;
  const open = followups
    .filter((f) => f.status === 'OPEN')
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  const stages = leadStages.map((name) => ({ name, count: leads.filter((l) => l.status === name).length }));
  const sourceMap = new Map<string, number>();
  const assigneeMap = new Map<string, { id: number; name: string; count: number }>();
  for (const lead of leads) {
    const source = lead.source || 'Manual';
    sourceMap.set(source, (sourceMap.get(source) || 0) + 1);
  }
  for (const lead of active) {
    const key = String(lead.assignedUserId || 0);
    const current = assigneeMap.get(key) || {
      id: lead.assignedUserId || 0,
      name: lead.assignee || 'Unassigned',
      count: 0,
    };
    current.count++;
    assigneeMap.set(key, current);
  }
  return {
    total: leads.length,
    active: active.length,
    converted,
    lost,
    conversionRate: leads.length ? Math.round((converted / leads.length) * 1000) / 10 : 0,
    pipelineValue: active.reduce((sum, l) => sum + (l.budget ?? l.amount ?? 0), 0),
    confirmedBookings: bookings.filter((b) => b.status === 'Confirmed').length,
    overdue: open.filter((f) => followupBucket(f.dueAt, now) === 'overdue').length,
    today: open.filter((f) => followupBucket(f.dueAt, now) === 'today').length,
    upcoming: open.filter((f) => followupBucket(f.dueAt, now) === 'upcoming').length,
    stages,
    sources: [...sourceMap]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    assignees: [...assigneeMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    followups: open.slice(0, 8),
    activities: [...activities]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8),
  };
}

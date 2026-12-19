import { describe, expect, it } from 'vitest';
import { buildReport, reportRange } from './reporting';
import type { ReportInput } from './reporting';
import type { Property, Tenant, WorkspaceRecord } from './types';

const property = (id: number): Property => ({ id, name: `Property ${id}`, code: String(id), address: '', city: '', state: '', pin: '', gender: '', floors: 1, rooms: 1, beds: 10, occupied: 4, rent: 0, deposit: 0, revenue: 0, manager: '', status: 'Active', amenities: [] });
const record = (id: number, module: string, propertyId: number, date: string, status: string, amount = 100, extra: Partial<WorkspaceRecord> = {}): WorkspaceRecord => ({ id, module, name: `Record ${id}`, property: `Property ${propertyId}`, propertyId, date, status, amount, ...extra });
const tenant = (id: number, propertyId: number, status: string, joined: string, checkout?: string): Tenant => ({ id, name: `Tenant ${id}`, property: `Property ${propertyId}`, propertyId, room: '1', bed: 'A', status, joined, checkout, email: '', phone: '', rent: 100, deposit: 100 });
const data: ReportInput = { properties: [property(1), property(2)], tenants: [tenant(1, 1, 'Active', '2026-12-01'), tenant(2, 2, 'Checked Out', '2026-10-01', '2026-12-15')], records: {
  payments: [record(1, 'payments', 1, '2026-12-15', 'Paid', 100, { reference: 'INV-1', category: 'Monthly Rent' }), record(2, 'payments', 2, '2026-12-15', 'Paid', 200, { category: 'Monthly Rent' }), record(3, 'payments', 1, '2026-11-15', 'Paid', 300, { category: 'Monthly Rent' }), record(4, 'payments', 1, '2026-12-15', 'Paid', 400, { category: 'Security Deposit' }), record(5, 'payments', 1, '2026-12-15', 'Pending', 150, { category: 'Monthly Rent' })],
  invoices: [record(6, 'invoices', 1, '2026-12-15', 'Paid', 100, { name: 'INV-1', category: 'Monthly Rent' }), record(7, 'invoices', 1, '2026-12-15', 'Pending', 75, { name: 'INV-2', category: 'Monthly Rent' })],
  expenses: [record(8, 'expenses', 1, '2026-12-15', 'Paid', 25), record(9, 'expenses', 1, '2026-12-15', 'Pending', 500)],
  enquiries: [record(10, 'enquiries', 1, '2026-12-15', 'Converted', 0, { source: 'Website', assignee: 'Priya' }), record(11, 'enquiries', 2, '2026-12-15', 'Lost', 0, { source: 'Website' })],
  staff: [record(12, 'staff', 1, '2026-12-01', 'Active', 0, { name: 'Priya' })],
}, followups: [] };
const opts = { propertyId: '1', range: 'Custom', start: '2026-12-15', end: '2026-12-15' };

describe('reports', () => {
  it('calculates India date ranges and rejects invalid dates', () => {
    expect(reportRange({ range: 'Today', now: new Date('2026-12-15T18:45:00Z') })).toEqual({ start: '2026-12-16', end: '2026-12-16' });
    expect(reportRange({ range: 'This quarter', now: new Date('2026-12-15T10:00:00Z') })).toEqual({ start: '2026-10-01', end: '2026-12-15' });
    expect(() => reportRange({ start: '2026-12-16', end: '2026-12-15' })).toThrow('valid date range');
    expect(() => reportRange({ range: 'Custom' })).toThrow('both start and end');
  });
  it('scopes rows to selected property and dates', () => {
    expect(buildReport('rent-collection', data, opts).rows.map(r => r.id)).toEqual([1]);
    expect(buildReport('rent-collection', data, { propertyId: '1', range: 'Custom', start: '2026-11-01', end: '2026-12-15' }).rows.map(r => r.id)).toEqual([1, 3]);
  });
  it('excludes deposits and duplicate paid invoices from operating totals', () => {
    expect(buildReport('summary', data, opts).rows[0]).toEqual({ revenue: 100, pending: 225, expenses: 25, income: 75 });
    expect(buildReport('pending-dues', data, opts).rows.map(r => r.id)).toEqual([5, 7]);
  });
  it('reports current snapshots and scoped conversion data', () => {
    expect(buildReport('occupancy', data, opts).rows).toEqual([{ metric: 'Total beds', value: 10 }, { metric: 'Occupied beds', value: 4 }, { metric: 'Occupancy percentage', value: 40 }]);
    expect(buildReport('enquiry-conversion', data, opts).rows).toEqual([{ source: 'Website', enquiries: 1, converted: 1, lost: 0, conversionRate: 100 }]);
    expect(buildReport('staff-performance', data, opts).rows).toEqual([{ staff: 'Priya', staffId: '', enquiries: 1, converted: 1, completedFollowups: 0, conversionRate: 100 }]);
  });
  it('filters tenant history by joining or checkout in range', () => {
    expect(buildReport('tenant-history', data, opts).rows).toEqual([]);
    expect(buildReport('tenant-history', data, { ...opts, propertyId: '2' }).rows.map(r => r.id)).toEqual([2]);
  });
});

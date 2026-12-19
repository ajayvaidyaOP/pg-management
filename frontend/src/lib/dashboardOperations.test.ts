import { describe, expect, it } from 'vitest';
import { lowStock, operationalSummary, renewalDue } from './dashboardOperations';
import type { Room, Tenant, WorkspaceRecord } from './types';

const record = (id: number, module: string, status: string, propertyId = 1, extra: Partial<WorkspaceRecord> = {}): WorkspaceRecord => ({ id, name: `Record ${id}`, module, status, property: `Property ${propertyId}`, propertyId, ...extra });

describe('PG operational dashboard', () => {
  it('scopes queues and prioritises open work without leaking another property', () => {
    const records = { complaints: [record(1,'complaints','New',1,{priority:'Low'}),record(2,'complaints','Assigned',1,{priority:'High'}),record(3,'complaints','Resolved',1),record(4,'complaints','New',2,{priority:'Urgent'})], maintenance: [record(5,'maintenance','Scheduled',1),record(6,'maintenance','Completed',1)], visitors: [record(7,'visitors','Approved',1,{date:'2026-12-15'}),record(8,'visitors','Checked Out',1,{date:'2026-12-15'})], inventory: [record(9,'inventory','Good',1,{amount:2,details:{minimumStock:3}})], agreements: [record(10,'agreements','Active',1,{details:{endDate:'2026-12-25'}})] };
    const rooms = [{id:1,propertyId:1,beds:[{id:1,status:'Reserved'},{id:2,status:'Blocked'},{id:3,status:'Under Maintenance'}]}] as Room[];
    const tenants = [{id:1,propertyId:1,status:'Notice Period'}] as Tenant[];
    const summary = operationalSummary(records,tenants,rooms,'1','2026-12-15');
    expect(summary.complaints.map(r => r.id)).toEqual([2,1]); expect(summary.complaintsCount).toBe(2); expect(summary.openMaintenance).toBe(1); expect(summary.visitorsToday).toBe(1); expect(summary.lowStock).toBe(1); expect(summary.renewals).toBe(1); expect(summary.checkOuts).toBe(1); expect(summary.reserved).toBe(1); expect(summary.blocked).toBe(1); expect(summary.maintenanceBeds).toBe(1);
  });
  it('only flags live inventory thresholds and agreements within 30 days', () => {
    expect(lowStock(record(1,'inventory','Good',1,{amount:2,details:{minimumStock:2}}))).toBe(true);
    expect(lowStock(record(1,'inventory','Replaced',1,{amount:0,details:{minimumStock:2}}))).toBe(false);
    expect(lowStock(record(1,'inventory','Good',1,{amount:3,details:{minimumStock:2}}))).toBe(false);
    expect(renewalDue(record(1,'agreements','Active',1,{details:{endDate:'2027-01-14'}}),'2026-12-15')).toBe(true);
    expect(renewalDue(record(1,'agreements','Active',1,{details:{endDate:'2027-01-15'}}),'2026-12-15')).toBe(false);
    expect(renewalDue(record(1,'agreements','Renewed',1,{details:{endDate:'2026-12-20'}}),'2026-12-15')).toBe(false);
  });
});

describe('operational boundaries', () => {
  it('excludes stale renewals and past confirmed bookings', () => {
    expect(renewalDue(record(1,'agreements','Expiring Soon',1,{date:'2026-11-01'}),'2026-12-15')).toBe(false);
    const summary = operationalSummary({bookings:[record(1,'bookings','Confirmed',1,{date:'2026-12-14'}),record(2,'bookings','Confirmed',1,{date:'2026-12-15'}),record(3,'bookings','Pending',1,{date:'2026-12-16'})]},[],[],'1','2026-12-15');
    expect(summary.checkIns).toBe(1);
  });
});

describe('operational detail normalization', () => {
  it('keeps known fields, merges updates and lets an expense category be cleared', async () => {
    const { mergeOperationalDetails, validateOperational, expenseCategory } = await import('./operations');
    expect(mergeOperationalDetails('complaints',{resolution:'Fixed'},{category:'Plumbing',unknown:'ignore'})).toEqual({category:'Plumbing',resolution:'Fixed'});
    expect(mergeOperationalDetails('expenses',{category:''},{category:'Maintenance'})).toEqual({});
    expect(expenseCategory(record(1,'expenses','Approved',1,{name:'Electricity bill'}))).toBe('Utilities');
    expect(() => validateOperational('inventory',{amount:1.5})).toThrow('whole number');
    expect(() => validateOperational('agreements',{details:{noticeDays:4294967296}})).toThrow('365');
  });
});

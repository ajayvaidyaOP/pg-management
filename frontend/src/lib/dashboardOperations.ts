import type { Room, Tenant, WorkspaceRecord } from './types';
import { today as localToday } from './utils';

export interface OperationItem { id: number; name: string; property?: string; propertyId?: number; status: string; priority?: string; date?: string; assignee?: string; description?: string; }
export interface DashboardOperations { reserved: number; blocked: number; maintenanceBeds: number; openMaintenance: number; visitorsToday: number; lowStock: number; complaints: OperationItem[]; maintenance: OperationItem[]; visitors: OperationItem[]; }
export const emptyOperations: DashboardOperations = { reserved: 0, blocked: 0, maintenanceBeds: 0, openMaintenance: 0, visitorsToday: 0, lowStock: 0, complaints: [], maintenance: [], visitors: [] };
export const openComplaint = (record: WorkspaceRecord) => !['Resolved', 'Closed'].includes(record.status);
export const openMaintenance = (record: WorkspaceRecord) => !['Completed', 'Cancelled'].includes(record.status);
export const lowStock = (record: WorkspaceRecord) => { const minimum = Number(record.details?.minimumStock); return record.status !== 'Replaced' && Number.isFinite(minimum) && minimum > 0 && Number(record.amount ?? 0) <= minimum; };
export const renewalDue = (record: WorkspaceRecord, today: string) => {
  if (['Renewed', 'Expired', 'Draft'].includes(record.status)) return false;
  const end = String(record.details?.endDate || (record.status === 'Expiring Soon' ? record.date : '') || '');
  if (!end) return record.status === 'Expiring Soon';
  const limit = new Date(`${today}T12:00:00Z`); limit.setUTCDate(limit.getUTCDate() + 30);
  return end >= today && end <= limit.toISOString().slice(0, 10);
};
export const operationItem = (r: WorkspaceRecord): OperationItem => ({ id: r.id, name: r.name, property: r.property, propertyId: r.propertyId, status: r.status, priority: r.priority, date: r.date, assignee: r.assignee, description: r.description });
const rank = (r: OperationItem) => r.priority === 'High' || r.priority === 'Urgent' ? 0 : r.priority === 'Medium' ? 1 : 2;
export function operationalSummary(records: Record<string, WorkspaceRecord[]>, tenants: Tenant[], rooms: Room[], propertyId?: string, today = localToday()): DashboardOperations & { complaintsCount: number; renewals: number; checkIns: number; checkOuts: number } {
  const scoped = (list: WorkspaceRecord[] = []) => list.filter(r => !propertyId || String(r.propertyId) === propertyId);
  const beds = rooms.filter(r => !propertyId || String(r.propertyId) === propertyId).flatMap(r => r.beds);
  const complaints = scoped(records.complaints).filter(openComplaint).map(operationItem).sort((a,b) => rank(a) - rank(b));
  const maintenance = scoped(records.maintenance).filter(openMaintenance).map(operationItem).sort((a,b) => rank(a) - rank(b));
  const visitors = scoped(records.visitors).filter(r => r.date?.slice(0,10) === today && ['Pending','Approved','Checked In'].includes(r.status)).map(operationItem);
  return { reserved: beds.filter(b => b.status === 'Reserved').length, blocked: beds.filter(b => b.status === 'Blocked').length, maintenanceBeds: beds.filter(b => b.status === 'Under Maintenance').length, openMaintenance: maintenance.length, visitorsToday: visitors.length, lowStock: scoped(records.inventory).filter(lowStock).length, complaints, maintenance, visitors, complaintsCount: complaints.length, renewals: scoped(records.agreements).filter(r => renewalDue(r, today)).length, checkIns: scoped(records.bookings).filter(r => r.status === 'Confirmed' && (!r.date || r.date.slice(0,10) >= today)).length, checkOuts: tenants.filter(t => (!propertyId || String(t.propertyId) === propertyId) && t.status === 'Notice Period').length };
}

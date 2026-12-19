import type { WorkspaceRecord } from './types';

export const expenseCategories = ['Food & groceries','Staff salaries','Utilities','Maintenance','Other'];
export const expenseCategory = (record: WorkspaceRecord) => { const explicit = String(record.details?.category || record.category || ''); if (expenseCategories.includes(explicit)) return explicit; const text = `${record.name || ''} ${record.description || ''}`.toLowerCase(); if (/grocer|food|provision|kitchen|meal/.test(text)) return 'Food & groceries'; if (/salary|staff|payroll|wage/.test(text)) return 'Staff salaries'; if (/electric|wifi|wi-fi|internet|water|gas|utility|utilities/.test(text)) return 'Utilities'; if (/maintenance|servic|repair|plumb|appliance|cleaning/.test(text)) return 'Maintenance'; return 'Other'; };
export const operationalModules = ['complaints','maintenance','visitors','attendance','food','inventory','agreements'];
export const operationStatuses: Record<string,string[]> = { complaints:['New','Assigned','In Progress','Resolved','Closed'], maintenance:['Scheduled','In Progress','Completed','Cancelled'], visitors:['Pending','Approved','Checked In','Checked Out','Denied'], attendance:['Present','Absent','On Leave','Late','Outing'], food:['Active','Draft','Archived'], inventory:['Good','Needs Repair','Under Maintenance','Replaced'], agreements:['Draft','Active','Expiring Soon','Expired','Renewed'], expenses:['Pending','Approved','Rejected','Paid'] };
export const operationDefaults: Record<string,string> = { complaints:'New', maintenance:'Scheduled', visitors:'Pending', attendance:'Present', food:'Active', inventory:'Good', agreements:'Draft', expenses:'Pending' };
export const operationalDetails: Record<string,string[]> = { complaints:['category','resolution','resolvedAt'], maintenance:['category','scheduledDate','completedAt'], visitors:['purpose','entryTime','exitTime'], attendance:['shift','checkIn','checkOut','leaveReason'], food:['breakfast','lunch','dinner'], inventory:['location','vendor','minimumStock'], agreements:['startDate','endDate','noticeDays'], expenses:['category'] };
export function mergeOperationalDetails(module: string, incoming?: Record<string,unknown>, existing?: Record<string,unknown>): Record<string,unknown> | undefined {
  const fields = operationalDetails[module]; if (!fields) return incoming;
  const result = { ...(existing || {}) };
  for (const key of Object.keys(result)) if (!fields.includes(key)) delete result[key];
  for (const [key,value] of Object.entries(incoming || {})) if (fields.includes(key)) { if (value === undefined || value === null || value === '') delete result[key]; else result[key] = value; }
  return result;
}
export const localTime = () => new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
export function validateOperational(module: string, data: Partial<WorkspaceRecord>): void {
  const d = data.details || {};
  if (operationStatuses[module] && data.status && !operationStatuses[module].includes(data.status)) throw new Error('Invalid status for this module.');
  if (module === 'expenses' && d.category && !expenseCategories.includes(String(d.category))) throw new Error('Select a valid expense category.');
  if (['complaints','maintenance'].includes(module) && data.priority && !['Low','Medium','High','Urgent'].includes(data.priority)) throw new Error('Select a valid priority.');
  if (module === 'complaints' && data.status === 'Resolved' && !String(d.resolution || '').trim()) throw new Error('Add a resolution before marking the complaint resolved.');
  if (module === 'inventory') { if (data.amount !== undefined && (!Number.isInteger(data.amount) || data.amount < 0)) throw new Error('Quantity must be a non-negative whole number.'); if (d.minimumStock !== undefined && d.minimumStock !== '' && (!Number.isInteger(Number(d.minimumStock)) || Number(d.minimumStock) < 0 || Number(d.minimumStock) > 999999999999)) throw new Error('Minimum stock must be a non-negative whole number within 999999999999.'); }
  if (module === 'agreements') { const start = String(d.startDate || ''), end = String(d.endDate || ''); if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start) || end && !/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new Error('Enter a valid agreement date.'); if (start && end && end < start) throw new Error('Agreement end date must be on or after the start date.'); if (d.noticeDays !== undefined && d.noticeDays !== '' && (!Number.isInteger(Number(d.noticeDays)) || Number(d.noticeDays) < 0 || Number(d.noticeDays) > 365)) throw new Error('Notice period must be between 0 and 365 days.'); }
  if (module === 'visitors') { const entry = String(d.entryTime || ''), exit = String(d.exitTime || ''); if (entry && !/^\d{2}:\d{2}$/.test(entry) || exit && !/^\d{2}:\d{2}$/.test(exit)) throw new Error('Enter a valid visitor time.'); if (entry && exit && exit < entry) throw new Error('Exit time must be after entry time.'); }
}

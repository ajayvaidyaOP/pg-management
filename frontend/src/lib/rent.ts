import type { Tenant, WorkspaceRecord } from './types';
import type { LedgerItem, RecurringInvoice } from './crmTypes';
export interface RentSettings { enabled: boolean; day: number; daysBefore: number; }
export interface RentRow { tenantId: number; tenant: string; email?: string; phone?: string; propertyId?: number; property?: string; dueDate: string; amount: number; expected: number; paid: number; status: 'Paid' | 'Overdue' | 'Due today' | 'Upcoming'; reminderStatus?: string; reminderId?: number; lastAttemptAt?: string; }
export interface RentReminder { id: number; businessId?: number; tenantId: number; tenant?: string; propertyId?: number; dueDate: string; recipient?: string; amount: number; status: string; attempts: number; message?: string; lastAttemptAt?: string; sentAt?: string; }
export interface RentOverview { settings: RentSettings; rows: RentRow[]; history: RentReminder[]; emailConfigured: boolean; automation: boolean; today: string; demo?: boolean; }
export interface RentApproval { amount?: number; date?: string; method?: string; reference?: string; notes?: string; dueDate?: string; }
export interface RentRun { enabled: boolean; sent: number; queued: number; failed: number; missing: number; skipped: number; simulated?: number; }
export const defaultRentSettings: RentSettings = { enabled: true, day: 1, daysBefore: 0 };
export const rentPending = (status?: string) => ['Pending','Overdue','Partially Paid'].includes(status || '');
export const rentActive = (status?: string) => ['Active','Notice Period'].includes(status || '');
export const rentMonth = (date?: string) => date?.slice(0,7) || '';
export const rentDue = (month: string, day: number, joined?: string) => { const d = `${month.slice(0,7)}-${String(Math.min(day,28)).padStart(2,'0')}`; return joined?.slice(0,7) === month.slice(0,7) && joined > d ? joined : d; };
export const previousMonth = (month: string) => { const d = new Date(`${month.slice(0,7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth()-1); return d.toISOString().slice(0,10); };
export const rentStatus = (due: string, today: string, remaining: number): RentRow['status'] => remaining <= 0 ? 'Paid' : due < today ? 'Overdue' : due === today ? 'Due today' : 'Upcoming';
export const rentEligible = (due: string, today: string, daysBefore: number) => { const d = new Date(`${due}T12:00:00Z`); d.setUTCDate(d.getUTCDate()-daysBefore); return d.toISOString().slice(0,10) <= today; };
export const rentMessage = (business: string, row: RentRow) => `Hi ${row.tenant}, your rent of ₹${row.amount.toLocaleString('en-IN')} for ${row.property || business} is due on ${row.dueDate}. Please pay the outstanding amount. Thank you, ${business}.`;
interface Entry { invoice: boolean; status: string; amount: number; date?: string; dueDate?: string; record?: WorkspaceRecord; ledger?: LedgerItem; }
const linked = (r: WorkspaceRecord,t: Tenant) => r.tenantId === t.id || (r.tenantId == null && r.propertyId === t.propertyId && (r.name === t.name || (r.description || '').includes(t.name)));
export const rentEntries = (t: Tenant, records: Record<string,WorkspaceRecord[]>, ledger: LedgerItem[] = []): Entry[] => {
  const out: Entry[] = []; const linkedIds = new Set<number>();
  for (const module of ['payments','invoices']) for (const r of records[module] || []) if (linked(r,t)) { const e = r.ledgerId ? ledger.find(x => x.id === r.ledgerId) : undefined; if (e) linkedIds.add(e.id); const category = r.category || e?.category || 'Monthly Rent'; if (category !== 'Monthly Rent') continue; out.push({invoice:module==='invoices',status:r.status,amount:Number(r.amount || 0),date:r.date,dueDate:r.dueDate || e?.dueDate,record:r}); }
  for (const e of ledger) if (e.tenantId === t.id && !linkedIds.has(e.id) && e.category === 'Monthly Rent') out.push({invoice:!!e.invoiceNumber&&(!e.reference||e.reference.toLowerCase()===e.invoiceNumber.toLowerCase()||e.invoiceNumber.startsWith('RENT-')||rentPending(e.status)),status:e.status,amount:e.amount,date:e.date,dueDate:e.dueDate,ledger:e});
  return out;
};
export const rentRows = (tenants: Tenant[], records: Record<string,WorkspaceRecord[]>, ledger: LedgerItem[], recurring: RecurringInvoice[], settings: RentSettings, today: string, propertyId?: string): RentRow[] => {
  const rows: RentRow[] = [];
  for (const t of tenants) {
    if ((!rentActive(t.status) && t.status !== 'Checked Out') || (propertyId && String(t.propertyId) !== propertyId) || (t.joined && t.joined > today)) continue;
    const schedule = recurring.find(r => r.tenantId === t.id && r.active); const day = schedule?.dayOfMonth || settings.day; const current = rentDue(today,day,t.joined); const entries = rentEntries(t,records,ledger); const dates = new Set<string>(rentActive(t.status) ? [current] : []);
    for (const e of entries) { const date=e.dueDate || e.date; if (rentPending(e.status) && date && (date < today.slice(0,7)+'-01' || (t.status === 'Checked Out' && date <= today))) dates.add(e.dueDate || rentDue(date,day,t.joined)); }
    const previous = rentDue(previousMonth(today),day,t.joined);
    const cycle = (due: string): RentRow => { const same = entries.filter(e => rentMonth(e.dueDate || e.date) === rentMonth(due)); let expected = schedule?.amount || t.rent || 0; for (const e of same) if (e.invoice && e.amount > expected) expected=e.amount; if (!expected) for (const e of same) expected=Math.max(expected,e.amount); const receipts=same.filter(e=>!e.invoice&&e.status==='Paid').reduce((s,e)=>s+e.amount,0); const invoices=same.filter(e=>e.invoice&&e.status==='Paid').reduce((s,e)=>s+e.amount,0); const paid=receipts>0?receipts:invoices; const amount=Math.max(0,Math.round((expected-paid)*100)/100); return {tenantId:t.id,tenant:t.name,email:t.email,phone:t.phone,propertyId:t.propertyId,property:t.property,dueDate:due,amount,expected,paid,status:rentStatus(due,today,amount)}; };
    if (rentActive(t.status) && today < current && t.joined && t.joined <= previous && cycle(previous).amount > 0) dates.add(previous);
    for (const date of dates) { const row=cycle(date); if (row.expected>0) rows.push(row); }
  }
  return rows.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.tenant.localeCompare(b.tenant));
};

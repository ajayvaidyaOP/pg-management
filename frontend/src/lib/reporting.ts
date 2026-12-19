import type { Property, Tenant, WorkspaceRecord } from './types';
import type { Followup } from './crmTypes';
import { today } from './utils';

export const reportDefinitions = [
  { id: 'revenue', title: 'Revenue', description: 'Collected operating revenue, excluding deposits and booking amounts.' },
  { id: 'rent-collection', title: 'Rent collection', description: 'Paid operating payments in the selected period.' },
  { id: 'pending-dues', title: 'Pending dues', description: 'Unpaid and partially paid operating balances.' },
  { id: 'overdue-payments', title: 'Overdue payments', description: 'Operating payments marked overdue in the selected period.' },
  { id: 'expenses', title: 'Expenses', description: 'Approved and paid expenses in the selected period.' },
  { id: 'profit-loss', title: 'Operating profit & loss', description: 'Collected operating revenue less approved and paid expenses.' },
  { id: 'occupancy', title: 'Occupancy', description: 'Current bed occupancy for the selected property.' },
  { id: 'vacant-beds', title: 'Vacant beds', description: 'Current available beds for the selected property.' },
  { id: 'property-performance', title: 'Property performance', description: 'Current occupancy and operating revenue by property.' },
  { id: 'tenant-history', title: 'Tenant history', description: 'Residents who joined or checked out in the selected period.' },
  { id: 'deposit-liabilities', title: 'Deposit liabilities', description: 'Deposits currently recorded as held or partially refunded.' },
  { id: 'refunds', title: 'Refunds', description: 'Refund transactions recorded in the selected period.' },
  { id: 'staff-performance', title: 'Staff performance', description: 'Enquiries, conversions and completed follow-ups by staff member.' },
  { id: 'enquiry-conversion', title: 'Enquiry conversion', description: 'Enquiry and conversion totals grouped by source.' },
] as const;
export type ReportId = (typeof reportDefinitions)[number]['id'] | 'summary';
export type ReportRow = Record<string, string | number | boolean | null | undefined>;
export interface ReportResponse { start: string; end: string; rows: ReportRow[]; }
export interface ReportInput { records: Record<string, WorkspaceRecord[]>; tenants: Tenant[]; properties: Property[]; followups?: Followup[]; }
export interface ReportOptions { propertyId?: string; range?: string; start?: string; end?: string; now?: Date; }

const toDate = (value?: string): string => value?.slice(0, 10) || '';
const day = (value: Date) => today(value);
const shift = (value: string, days: number) => {
  const d = new Date(`${value}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
};
export const reportRange = (options: ReportOptions = {}): { start: string; end: string } => {
  if (options.range?.toLowerCase() === 'custom' && (!options.start || !options.end)) throw new Error('Select both start and end dates.');
  const end = options.end || day(options.now || new Date());
  let start = options.start || end;
  if (!options.start) {
    const [year, month] = end.split('-').map(Number);
    switch (options.range || 'This month') {
      case 'Today': break;
      case 'This week': start = shift(end, -6); break;
      case 'This quarter': start = `${end.slice(0, 4)}-${String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0')}-01`; break;
      case 'This year': start = `${year}-01-01`; break;
      default: start = `${end.slice(0, 7)}-01`;
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) throw new Error('Select a valid date range. Start date must be on or before end date.');
  return { start, end };
};
const inRange = (value: string | undefined, range: { start: string; end: string }) => {
  const date = toDate(value); return !!date && date >= range.start && date <= range.end;
};
const matchProperty = (propertyId: number | undefined, selected?: string) => !selected || String(propertyId ?? '') === selected;
const amount = (record: WorkspaceRecord) => Number(record.amount || 0);
const operating = (record: WorkspaceRecord) => !['Security Deposit', 'Booking Amount'].includes(record.category || '');
const paid = (record: WorkspaceRecord) => record.status === 'Paid' && operating(record);
const pending = (record: WorkspaceRecord) => ['Pending', 'Overdue', 'Partially Paid'].includes(record.status) && operating(record);
const reference = (record: WorkspaceRecord) => (record.reference || '').trim().toLowerCase();
const invoiceName = (record: WorkspaceRecord) => (record.name || '').trim().toLowerCase();
const sameCycle = (a: WorkspaceRecord,b: WorkspaceRecord) => !!a.tenantId && a.tenantId===b.tenantId && (a.dueDate || a.date)?.slice(0,7)===(b.dueDate || b.date)?.slice(0,7) && (a.category || 'Monthly Rent')==='Monthly Rent' && (b.category || 'Monthly Rent')==='Monthly Rent';
const matched = (invoice: WorkspaceRecord, payments: WorkspaceRecord[]) => payments.some(p => sameCycle(invoice,p) || (invoice.tenantId && p.tenantId === invoice.tenantId && p.date === invoice.date && amount(p) === amount(invoice)) || (reference(p) && reference(p) === invoiceName(invoice)));
const invoiceBalance = (invoice: WorkspaceRecord, payments: WorkspaceRecord[]): WorkspaceRecord => { const paid=payments.filter(p=>p.status==='Paid'&&sameCycle(invoice,p)).reduce((n,p)=>n+amount(p),0); return paid>0?{...invoice,amount:Math.max(0,amount(invoice)-paid)}:invoice; };
const sum = (rows: WorkspaceRecord[], selector = amount) => Math.round(rows.reduce((total, r) => total + selector(r), 0) * 100) / 100;
const recordRow = (r: WorkspaceRecord): ReportRow => ({ id: r.id, name: r.name, property: r.property, propertyId: r.propertyId ?? '', date: r.date || '', status: r.status, category: r.category || '', amount: amount(r), reference: r.reference || '', method: r.method || '', tenantId: r.tenantId ?? '', description: r.description || '' });
const propertyRow = (p: Property, rows: WorkspaceRecord[]): ReportRow => ({ property: p.name, propertyId: p.id, beds: p.beds, occupied: p.occupied, available: Math.max(0, p.beds - p.occupied), occupancy: p.beds ? Math.round(p.occupied * 1000 / p.beds) / 10 : 0, revenue: sum(rows.filter(r => r.propertyId === p.id && paid(r))) });

export function buildReport(report: ReportId, input: ReportInput, options: ReportOptions = {}): ReportResponse {
  const range = reportRange(options); const selected = options.propertyId || undefined;
  const list = (module: string) => (input.records[module] || []).filter(r => matchProperty(r.propertyId, selected));
  const dated = (module: string) => list(module).filter(r => inRange(r.date, range));
  const payments = dated('payments'); const invoices = dated('invoices');
  const paidPayments = payments.filter(paid);
  const paidInvoices = invoices.filter(i => paid(i) && !matched(i, paidPayments));
  const pendingPayments = payments.filter(pending);
  const pendingInvoices = invoices.filter(i => pending(i) && !matched(i, pendingPayments)).map(i => invoiceBalance(i,paidPayments)).filter(i => amount(i)>0);
  const expenses = dated('expenses').filter(r => ['Approved', 'Paid'].includes(r.status));
  const operatingRows = [...paidPayments, ...paidInvoices];
  const revenue = sum(operatingRows), due = sum([...pendingPayments, ...pendingInvoices]), expense = sum(expenses);
  const activeProperties = input.properties.filter(p => p.status !== 'Archived' && matchProperty(p.id, selected));
  const tenants = input.tenants.filter(t => matchProperty(t.propertyId, selected));
  let rows: ReportRow[] = [];
  switch (report) {
    case 'summary': rows = [{ revenue, pending: due, expenses: expense, income: Math.round((revenue - expense) * 100) / 100 }]; break;
    case 'revenue': rows = [{ metric: 'Collected operating revenue', amount: revenue }, { metric: 'Pending operating dues', amount: due }]; break;
    case 'rent-collection': rows = paidPayments.map(recordRow); break;
    case 'pending-dues': rows = [...pendingPayments, ...pendingInvoices].map(recordRow); break;
    case 'overdue-payments': rows = [...payments, ...invoices.filter(i => !matched(i, payments))].filter(r => r.status === 'Overdue' && operating(r)).map(recordRow); break;
    case 'expenses': rows = expenses.map(recordRow); break;
    case 'profit-loss': rows = [{ metric: 'Collected operating revenue', amount: revenue }, { metric: 'Operating expenses', amount: expense }, { metric: 'Net operating income', amount: Math.round((revenue - expense) * 100) / 100 }]; break;
    case 'occupancy': {
      const beds = activeProperties.reduce((n, p) => n + p.beds, 0), occupied = activeProperties.reduce((n, p) => n + p.occupied, 0);
      rows = [{ metric: 'Total beds', value: beds }, { metric: 'Occupied beds', value: occupied }, { metric: 'Occupancy percentage', value: beds ? Math.round(occupied * 1000 / beds) / 10 : 0 }]; break;
    }
    case 'vacant-beds': rows = activeProperties.map(p => ({ property: p.name, propertyId: p.id, available: Math.max(0, p.beds - p.occupied) })); break;
    case 'property-performance': rows = activeProperties.map(p => propertyRow(p, operatingRows)); break;
    case 'tenant-history': rows = tenants.filter(t => inRange(t.joined, range) || inRange(t.checkout, range)).map(t => ({ id: t.id, name: t.name, property: t.property, propertyId: t.propertyId ?? '', room: t.room, bed: t.bed, status: t.status, joined: t.joined, checkout: t.checkout || '', rent: t.rent, deposit: t.deposit })); break;
    case 'deposit-liabilities': rows = list('deposits').filter(r => ['Held', 'Partially Refunded'].includes(r.status) && inRange(r.date, range)).map(recordRow); break;
    case 'refunds': rows = dated('deposits').filter(r => ['Refunded', 'Partially Refunded'].includes(r.status)).map(recordRow); break;
    case 'staff-performance': {
      const enquiries = dated('enquiries'); const followups = (input.followups || []).filter(f => f.status === 'DONE' && inRange(f.completedAt || f.dueAt, range) && matchProperty(f.propertyId, selected));
      const staff = new Map<string, { name: string; id: number | string; enquiries: number; converted: number; followups: number }>();
      const owner = (id: number | undefined, name: string | undefined) => { if (!id && !name) return; const key = id ? String(id) : String(name); if (!staff.has(key)) staff.set(key, { name: name || 'Unassigned', id: id || '', enquiries: 0, converted: 0, followups: 0 }); return staff.get(key)!; };
      list('staff').forEach(r => owner(undefined, r.name));
      enquiries.forEach(r => { const s = owner(r.assignedUserId, r.assignee); if (s) { s.enquiries++; if (r.status === 'Converted') s.converted++; } });
      followups.forEach(f => { const s = owner(f.assignedUserId, f.assignee); if (s) s.followups++; });
      rows = [...staff.values()].map(s => ({ staff: s.name, staffId: s.id, enquiries: s.enquiries, converted: s.converted, conversionRate: s.enquiries ? Math.round(s.converted * 1000 / s.enquiries) / 10 : 0, completedFollowups: s.followups })); break;
    }
    case 'enquiry-conversion': {
      const sources = new Map<string, { total: number; converted: number; lost: number }>();
      dated('enquiries').forEach(r => { const key = r.source || 'Manual'; const value = sources.get(key) || { total: 0, converted: 0, lost: 0 }; value.total++; if (r.status === 'Converted') value.converted++; if (r.status === 'Lost') value.lost++; sources.set(key, value); });
      rows = [...sources].map(([source, v]) => ({ source, enquiries: v.total, converted: v.converted, lost: v.lost, conversionRate: Math.round(v.converted * 1000 / v.total) / 10 })).sort((a, b) => Number(b.enquiries) - Number(a.enquiries) || String(a.source).localeCompare(String(b.source))); break;
    }
    default: throw new Error('Unknown report.');
  }
  return { ...range, rows };
}

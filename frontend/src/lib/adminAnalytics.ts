import { propertySlots, subscriptionPrice } from './propertySubscriptions';
import type {
  AdminBusiness,
  AdminOverview,
  Plan,
  PlanRequest,
  SubscriptionInvoice,
} from './crmTypes';

export const subscriberStatuses = [
  'ACTIVE',
  'TRIAL',
  'PAST_DUE',
  'EXPIRED',
  'SUSPENDED',
  'CANCELLED',
];
export const statusLabel = (status: string) =>
  (
    ({
      ACTIVE: 'Active',
      TRIAL: 'Free trial',
      PAST_DUE: 'Past due',
      EXPIRED: 'Expired',
      SUSPENDED: 'Suspended',
      CANCELLED: 'Cancelled',
    }) as Record<string, string>
  )[status] || status.replaceAll('_', ' ');
export const statusColor = (status: string) =>
  (
    ({
      ACTIVE: 'green',
      TRIAL: 'purple',
      PAST_DUE: 'amber',
      EXPIRED: 'red',
      SUSPENDED: 'red',
      CANCELLED: 'gray',
    }) as Record<string, string>
  )[status] || 'gray';
export const cycleLabel = (cycle: string) =>
  cycle === 'ANNUAL' ? 'Annual' : 'Monthly';
export const daysUntil = (date?: string, now = Date.now()) =>
  date ? Math.ceil((new Date(date).getTime() - now) / 86400000) : undefined;
export const effectiveStatus = (business: AdminBusiness, now = Date.now()) => {
  if (business.status === 'SUSPENDED') return 'SUSPENDED';
  if (
    business.status === 'TRIAL' &&
    business.trialEnds &&
    new Date(business.trialEnds).getTime() <= now
  )
    return 'EXPIRED';
  if (
    ['ACTIVE', 'CANCELLED'].includes(business.status) &&
    business.endsAt &&
    new Date(business.endsAt).getTime() <= now
  )
    return business.graceEnds && new Date(business.graceEnds).getTime() > now
      ? 'PAST_DUE'
      : 'EXPIRED';
  return business.status;
};
export const paidInvoices = (
  invoices: SubscriptionInvoice[],
  businessId?: number,
) =>
  invoices.filter(
    (i) =>
      i.status === 'PAID' &&
      i.amount > 0 &&
      (businessId === undefined || i.businessId === businessId),
  );
export const subscriberPaid = (
  business: AdminBusiness,
  invoices: SubscriptionInvoice[],
) => paidInvoices(invoices, business.id).length > 0;
export const subscriberMrr = (business: AdminBusiness, plans: Plan[], invoices: SubscriptionInvoice[] = []) => {
  if (
    business.billingMode === 'COMP' ||
    (business.billingMode === 'PAID' && business.amount === 0)
  )
    return 0;
  const plan = plans.find((p) => p.name === business.plan);
  const latest = invoices.filter(i=>i.businessId===business.id && i.status==='PAID' && i.amount>0 && i.plan===business.plan && i.cycle===business.cycle && i.kind!=='ADDON').sort((a,b)=>b.id-a.id)[0];
  const amount =
    business.amount && business.amount > 0
      ? business.amount
      : latest?.amount ?? subscriptionPrice((business.cycle === 'ANNUAL'
          ? plan?.annualPrice
          : plan?.monthlyPrice) || 0, propertySlots(business.propertySlots));
  return business.cycle === 'ANNUAL'
    ? Math.round((amount / 12) * 100) / 100
    : amount;
};
export function adminMetrics(
  businesses: AdminBusiness[],
  invoices: SubscriptionInvoice[],
  requests: PlanRequest[],
  plans: Plan[],
  now = Date.now(),
): AdminOverview {
  const counts = (status: string) =>
    businesses.filter((b) => effectiveStatus(b, now) === status).length;
  const paid = businesses.filter((b) => subscriberPaid(b, invoices));
  const recurring = paid.filter(
    (b) =>
      b.billingMode !== 'COMP' &&
      ['ACTIVE', 'PAST_DUE'].includes(effectiveStatus(b, now)),
  );
  const mrr =
    Math.round(
      recurring.reduce((sum, b) => sum + subscriberMrr(b, plans, invoices), 0) * 100,
    ) / 100;
  const pending = invoices.filter((i) => i.status === 'PENDING');
  return {
    businesses: businesses.length,
    propertySubscriptions: businesses.reduce((sum,b)=>sum+propertySlots(b.propertySlots),0),
    active: counts('ACTIVE'),
    paidSubscribers: paid.length,
    activePaid: recurring.filter((b) => effectiveStatus(b, now) === 'ACTIVE')
      .length,
    trials: counts('TRIAL'),
    expired: counts('EXPIRED'),
    pastDue: counts('PAST_DUE'),
    suspended: counts('SUSPENDED'),
    cancelled: counts('CANCELLED'),
    pendingInvoices: pending.length,
    pendingAmount: pending.reduce((sum, i) => sum + i.amount, 0),
    collected: paidInvoices(invoices).reduce((sum, i) => sum + i.amount, 0),
    mrr,
    arr: Math.round(mrr * 12 * 100) / 100,
    trialsExpiring: businesses.filter(
      (b) =>
        effectiveStatus(b, now) === 'TRIAL' &&
        b.trialEnds &&
        daysUntil(b.trialEnds, now)! <= 7,
    ).length,
    requests: requests.filter((r) => r.status === 'REQUESTED').length,
    newBusinesses: businesses.filter(
      (b) =>
        b.createdAt && new Date(b.createdAt).getTime() >= now - 30 * 86400000,
    ).length,
  };
}
export function matchesSubscriber(
  business: AdminBusiness,
  query: string,
  status: string,
  plan: string,
  cycle: string,
  invoices: SubscriptionInvoice[],
  now = Date.now(),
) {
  const text = [
    business.name,
    business.email,
    business.ownerName,
    business.ownerEmail,
    business.phone,
    business.city,
    business.id,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const current = effectiveStatus(business, now);
  const state =
    status === 'PAID'
      ? subscriberPaid(business, invoices)
      : status === 'UNPAID'
        ? !subscriberPaid(business, invoices)
        : status === 'EXPIRING'
          ? current === 'TRIAL' &&
            !!business.trialEnds &&
            daysUntil(business.trialEnds, now)! <= 7
          : !status || status === 'ALL' || current === status;
  return (
    text.includes(query.trim().toLowerCase()) &&
    state &&
    (!plan || plan === 'ALL' || business.plan === plan) &&
    (!cycle || cycle === 'ALL' || business.cycle === cycle)
  );
}

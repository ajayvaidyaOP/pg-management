import { describe, expect, it } from 'vitest';
import {
  adminMetrics,
  effectiveStatus,
  matchesSubscriber,
  statusLabel,
  subscriberMrr,
} from './adminAnalytics';
import type {
  AdminBusiness,
  Plan,
  PlanRequest,
  SubscriptionInvoice,
} from './crmTypes';

const now = Date.parse('2026-12-15T12:00:00Z');
const date = (days: number) => new Date(now + days * 86400000).toISOString();
const plan = (
  name: string,
  monthlyPrice: number,
  annualPrice: number,
): Plan => ({
  name,
  monthlyPrice,
  annualPrice,
  propertyLimit: 1,
  bedLimit: 100,
  staffLimit: 10,
});
const plans = [plan('Growth', 2499, 23990), plan('Starter', 999, 9590)];
const business = (
  id: number,
  status: string,
  extra: Partial<AdminBusiness> = {},
): AdminBusiness => ({
  id,
  name: `Business ${id}`,
  email: `owner${id}@example.com`,
  plan: 'Growth',
  cycle: 'MONTHLY',
  status,
  createdAt: date(-2),
  ...extra,
});
const invoice = (
  id: number,
  businessId: number,
  status: string,
  amount: number,
): SubscriptionInvoice => ({
  id,
  businessId,
  status,
  amount,
  plan: 'Growth',
  cycle: 'MONTHLY',
  currency: 'INR',
  provider: 'MANUAL',
});

describe('platform subscriber analytics', () => {
  it('separates paid customers, active access, trials and pending invoices', () => {
    const businesses = [
      business(1, 'ACTIVE', { amount: 2499 }),
      business(2, 'TRIAL', { trialEnds: date(3) }),
      business(3, 'ACTIVE', { billingMode: 'COMP' }),
    ];
    const invoices = [
      invoice(1, 1, 'PAID', 2499),
      invoice(2, 2, 'PENDING', 2499),
    ];
    const requests: PlanRequest[] = [
      {
        id: 1,
        businessId: 2,
        business: 'Business 2',
        plan: 'Growth',
        cycle: 'MONTHLY',
        status: 'REQUESTED',
        createdAt: date(-1),
      },
    ];
    const m = adminMetrics(businesses, invoices, requests, plans, now);
    expect(m.businesses).toBe(3);
    expect(m.active).toBe(2);
    expect(m.paidSubscribers).toBe(1);
    expect(m.activePaid).toBe(1);
    expect(m.trials).toBe(1);
    expect(m.pendingInvoices).toBe(1);
    expect(m.pendingAmount).toBe(2499);
    expect(m.collected).toBe(2499);
    expect(m.mrr).toBe(2499);
    expect(m.arr).toBe(29988);
    expect(m.trialsExpiring).toBe(1);
    expect(m.requests).toBe(1);
  });
  it('normalizes annual revenue and excludes complimentary current access even with historical payment', () => {
    const annual = business(1, 'ACTIVE', { cycle: 'ANNUAL', amount: 23990 });
    const comp = business(2, 'ACTIVE', { billingMode: 'COMP', amount: 0 });
    const invoices = [
      invoice(1, 1, 'PAID', 23990),
      invoice(2, 2, 'PAID', 2499),
    ];
    const m = adminMetrics([annual, comp], invoices, [], plans, now);
    expect(m.paidSubscribers).toBe(2);
    expect(m.activePaid).toBe(1);
    expect(m.mrr).toBe(1999.17);
    expect(subscriberMrr(comp, plans)).toBe(0);
  });
  it('derives expired and past-due statuses and preserves suspension', () => {
    expect(
      effectiveStatus(business(1, 'TRIAL', { trialEnds: date(-1) }), now),
    ).toBe('EXPIRED');
    expect(
      effectiveStatus(
        business(2, 'ACTIVE', { endsAt: date(-1), graceEnds: date(2) }),
        now,
      ),
    ).toBe('PAST_DUE');
    expect(
      effectiveStatus(
        business(3, 'ACTIVE', { endsAt: date(-4), graceEnds: date(-1) }),
        now,
      ),
    ).toBe('EXPIRED');
    expect(
      effectiveStatus(business(4, 'SUSPENDED', { endsAt: date(-4) }), now),
    ).toBe('SUSPENDED');
    expect(statusLabel('PAST_DUE')).toBe('Past due');
  });
  it('does not count zero-value invoices as paid customers', () => {
    const b = business(1, 'ACTIVE', { billingMode: 'PAID', amount: 0 });
    const m = adminMetrics([b], [invoice(1, 1, 'PAID', 0)], [], plans, now);
    expect(m.paidSubscribers).toBe(0);
    expect(m.activePaid).toBe(0);
    expect(m.mrr).toBe(0);
  });
  it('uses the aggregate amount for new multi-property paid subscriptions without inflating legacy amounts', () => {
    const b=business(1,'ACTIVE',{propertySlots:4,amount:9996,billingMode:'PAID'});
    const legacy=business(2,'ACTIVE',{propertySlots:8,amount:47990,plan:'Business',cycle:'ANNUAL',billingMode:'PAID'});
    const invoices=[invoice(1,1,'PAID',9996),{...invoice(2,2,'PAID',47990),plan:'Business',cycle:'ANNUAL',quantity:1,kind:'LEGACY'}];
    expect(subscriberMrr(b,plans)).toBe(9996);
    expect(subscriberMrr(business(3,'ACTIVE',{propertySlots:4}),plans)).toBe(9996);
    expect(subscriberMrr(legacy,[...plans,plan('Business',4999,47990)])).toBe(3999.17);
    expect(subscriberMrr(business(4,'ACTIVE',{propertySlots:4}),plans,[{...invoice(4,4,'PAID',2499),kind:'LEGACY'}])).toBe(2499);
    expect(adminMetrics([b,legacy],invoices,[],[...plans,plan('Business',4999,47990)],now).mrr).toBe(13995.17);
  });
  it('filters by owner, payment evidence, status, plan and cycle', () => {
    const b = business(1, 'TRIAL', {
      ownerName: 'Priya Nair',
      trialEnds: date(2),
    });
    const invoices = [invoice(1, 1, 'PENDING', 2499)];
    expect(
      matchesSubscriber(
        b,
        'priya',
        'EXPIRING',
        'Growth',
        'MONTHLY',
        invoices,
        now,
      ),
    ).toBe(true);
    expect(
      matchesSubscriber(b, 'priya', 'PAID', 'Growth', 'MONTHLY', invoices, now),
    ).toBe(false);
    expect(
      matchesSubscriber(
        b,
        'priya',
        'UNPAID',
        'Growth',
        'MONTHLY',
        invoices,
        now,
      ),
    ).toBe(true);
    expect(
      matchesSubscriber(b, '', 'ALL', 'Starter', 'ALL', invoices, now),
    ).toBe(false);
  });
});

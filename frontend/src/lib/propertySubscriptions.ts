import type { SubscriptionState } from './crmTypes';

export const propertySlots = (value?: number) => Math.max(1, Number.isInteger(value) ? value! : 1);
export const propertyQuantity = (value: number) => { if (!Number.isInteger(value) || value < 1 || value > 2147483647) throw new Error('Property subscriptions must be a positive whole number.'); return value; };
export const addPropertySlots = (current: number, additional: number) => { if (current < 1 || !Number.isInteger(additional) || additional < 0 || current + additional > 2147483647) throw new Error('Too many property subscriptions.'); return current + additional; };
export const subscriptionPrice = (unit: number, quantity: number) => Math.round(unit * quantity * 100) / 100;
export const addonPrice = (unit: number, quantity: number, cycle: string, endsAt?: string, now = Date.now()) => {
  if (!endsAt || new Date(endsAt).getTime() <= now) return subscriptionPrice(unit, quantity);
  const period = cycle === 'ANNUAL' ? 365 : 30; const days = Math.min(period, Math.max(1, Math.ceil((new Date(endsAt).getTime() - now) / 86400000)));
  return Math.round(unit * quantity * days / period * 100) / 100;
};
export const propertyQuote = (s: SubscriptionState, unit: number, plan: string, cycle: string, additional = 0, now = Date.now()) => {
  if (!Number.isInteger(additional) || additional < 0) throw new Error('Additional subscriptions must be a positive whole number.');
  const current = propertySlots(s.propertySlots); const target = addPropertySlots(current, additional);
  const addon = additional > 0 && s.billingMode === 'PAID' && !!s.endsAt && new Date(s.endsAt).getTime() > now && s.plan === plan && s.cycle === cycle && ['ACTIVE','PAST_DUE','CANCELLED'].includes(s.status);
  return { kind: addon ? 'ADDON' : 'FULL', quantity: addon ? additional : target, targetSlots: target, amount: addon ? addonPrice(unit, additional, cycle, s.endsAt, now) : subscriptionPrice(unit, target) };
};

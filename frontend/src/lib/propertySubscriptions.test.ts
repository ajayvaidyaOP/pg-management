import { describe, expect, it } from 'vitest';
import { addPropertySlots, addonPrice, propertyQuantity, propertyQuote, propertySlots, subscriptionPrice } from './propertySubscriptions';
import type { SubscriptionState } from './crmTypes';
const now=Date.parse('2026-12-15T12:00:00Z');
const end=(days:number)=>new Date(now+days*86400000).toISOString();
const state=(extra:Partial<SubscriptionState>={}):SubscriptionState=>({plan:'Growth',cycle:'MONTHLY',status:'TRIAL',propertySlots:1,...extra});
describe('one subscription per property',()=>{
 it('normalizes old subscriptions to one and validates explicit quantities',()=>{
  expect(propertySlots()).toBe(1);expect(propertySlots(0)).toBe(1);expect(propertySlots(4)).toBe(4);expect(propertyQuantity(2)).toBe(2);expect(()=>propertyQuantity(0)).toThrow();expect(()=>propertyQuantity(1.5)).toThrow();expect(()=>addPropertySlots(2147483647,1)).toThrow();
 });
 it('quotes two and four properties as separate subscriptions',()=>{
  expect(propertyQuote(state({propertySlots:2}),2499,'Growth','MONTHLY',0,now)).toMatchObject({kind:'FULL',quantity:2,targetSlots:2,amount:4998});
  expect(propertyQuote(state({propertySlots:4}),2499,'Growth','MONTHLY',0,now)).toMatchObject({kind:'FULL',quantity:4,targetSlots:4,amount:9996});
  expect(propertyQuote(state({propertySlots:4}),2499,'Growth','MONTHLY',1,now)).toMatchObject({kind:'FULL',quantity:5,targetSlots:5,amount:12495});
 });
 it('prorates only same-plan, same-cycle paid add-ons without extending the term',()=>{
  const paid=state({status:'ACTIVE',billingMode:'PAID',propertySlots:2,endsAt:end(15)});
  expect(propertyQuote(paid,2499,'Growth','MONTHLY',2,now)).toMatchObject({kind:'ADDON',quantity:2,targetSlots:4,amount:2499});
  expect(propertyQuote(paid,2499,'Growth','MONTHLY',0,now)).toMatchObject({kind:'FULL',quantity:2,amount:4998});
  expect(propertyQuote(paid,4999,'Business','MONTHLY',1,now)).toMatchObject({kind:'FULL',quantity:3,amount:14997});
  expect(propertyQuote(paid,23990,'Growth','ANNUAL',1,now)).toMatchObject({kind:'FULL',quantity:3,amount:71970});
  expect(propertyQuote({...paid,endsAt:end(-1)},2499,'Growth','MONTHLY',1,now)).toMatchObject({kind:'FULL',quantity:3,amount:7497});
 });
 it('rounds annual proration and never grants extra properties for complimentary access',()=>{
  expect(addonPrice(23990,2,'ANNUAL',end(100),now)).toBe(13145.21);
  expect(addonPrice(2499,1,'MONTHLY',end(0.5),now)).toBe(83.3);
  expect(propertyQuote(state({status:'ACTIVE',billingMode:'COMP',propertySlots:2,endsAt:end(15)}),2499,'Growth','MONTHLY',1,now)).toMatchObject({kind:'FULL',quantity:3,amount:7497});
  expect(subscriptionPrice(2499,4)).toBe(9996);
 });
});

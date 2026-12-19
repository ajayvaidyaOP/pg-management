import { describe, expect, it } from 'vitest';
import { billingMoney, csrfCookieToken, csvText, initials, money, notificationTime, shortDate, whatsappUrl } from './utils';
describe('INR formatting',()=>{it('formats Indian currency grouping',()=>expect(money(842500)).toBe('₹8,42,500'));it('formats compact lakhs',()=>expect(money(842500,true)).toBe('₹8.43L'));it('handles zero',()=>expect(money(0)).toBe('₹0'));
it('guards non-numeric input',()=>{expect(money(Number.NaN)).toBe('₹0');expect(money(Number.NaN,true)).toBe('₹0');});it('preserves prorated paise',()=>{expect(billingMoney(1249.5)).toBe('₹1,249.50');expect(billingMoney(2499)).toBe('₹2,499');});});
describe('display helpers',()=>{it('creates initials',()=>expect(initials('Ajay Kumar')).toBe('AK'));it('formats dates',()=>expect(shortDate('2026-12-15')).toBe('15 Dec 2026'));});


describe('WhatsApp manual link',()=>{it('normalizes Indian and international numbers without sending messages',()=>{expect(whatsappUrl('+91 98765 43210')).toBe('https://wa.me/919876543210');expect(whatsappUrl('09876543210')).toBe('https://wa.me/919876543210');expect(whatsappUrl('+1 202 555 0100')).toBe('https://wa.me/12025550100');expect(whatsappUrl('123')).toBeUndefined();});});


describe('CSRF cookie',()=>{it('finds the token even when it is not the first cookie',()=>{expect(csrfCookieToken('JSESSIONID=abc; XSRF-TOKEN=token-123; theme=light')).toBe('token-123');expect(csrfCookieToken('JSESSIONID=abc')).toBeUndefined();});});

describe('India workspace date',()=>{it('uses Asia/Kolkata across midnight',async()=>{const {today}=await import('./utils');expect(today(new Date('2026-12-15T19:00:00Z'))).toBe('2026-12-16');});});

describe('CSV export columns',()=>{
  it('unions keys across every row so later-row fields are not dropped',()=>{
    const [header,first,second]=csvText([{a:1,b:'x'},{a:2,c:'y'}]).split('\n');
    expect(header).toBe('"a","b","c"');
    expect(first).toBe('"1","x",""');
    expect(second).toBe('"2","","y"');
  });
  it('escapes leading formula characters',()=>{
    expect(csvText([{v:'=SUM(A1)'}])).toBe('"v"\n"\'=SUM(A1)"');
  });
});

describe('notification time',()=>{
  it('formats ISO timestamps and passes human strings through untouched',()=>{
    const iso=notificationTime('2026-12-15T18:23:40.123Z');
    expect(iso).toContain('15 Dec');
    expect(iso).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(notificationTime('10 min ago')).toBe('10 min ago');
    expect(notificationTime(undefined)).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import { initials, money, shortDate } from './utils';
describe('INR formatting',()=>{it('formats Indian currency grouping',()=>expect(money(842500)).toBe('₹8,42,500'));it('formats compact lakhs',()=>expect(money(842500,true)).toBe('₹8.43L'));it('handles zero',()=>expect(money(0)).toBe('₹0'));});
describe('display helpers',()=>{it('creates initials',()=>expect(initials('Ajay Kumar')).toBe('AK'));it('formats dates',()=>expect(shortDate('2026-12-15')).toBe('15 Dec 2026'));});

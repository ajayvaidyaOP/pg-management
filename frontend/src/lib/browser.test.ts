import { describe, expect, it } from 'vitest';
import { demoDashboard, demoProperties } from './demo';
describe('demo workspace consistency',()=>{it('has consistent bed totals',()=>{expect(demoProperties.reduce((s,p)=>s+p.beds,0)).toBe(demoDashboard.beds);expect(demoProperties.reduce((s,p)=>s+p.occupied,0)).toBe(demoDashboard.occupied);});it('keeps deposits out of revenue',()=>{expect(demoDashboard.income).toBe(demoDashboard.revenue-demoDashboard.expenses);});});

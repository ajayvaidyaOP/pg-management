import { describe, expect, it } from 'vitest';
import { invoicePdf } from './invoicePdf';
import type { WorkspaceRecord } from './types';

const invoice: WorkspaceRecord = { id: 1, name: 'RENT-1-202612', module: 'invoices', status: 'Pending', property: 'Hinjewadi', amount: 8500, date: '2026-12-01', description: 'Rent (December)' };

describe('invoice PDF', () => {
  it('creates a parseable PDF with correct byte offsets and escaped content', async () => {
    const blob = invoicePdf(invoice, undefined, 'Urban Nest (Pune)');
    expect(blob.type).toBe('application/pdf');
    const text = await blob.text();
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('RENT-1-202612');
    expect(text).toContain('KIRAYABOOK - TENANT INVOICE');
    expect(text).toContain('Powered by Invincible Systems');
    expect(text).toContain('Urban Nest \\(Pune\\)');
    expect(text).toContain('8500.00');
    const xref = Number(text.match(/startxref\n(\d+)/)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    expect(text.match(/\d{10} 00000 n/g)).toHaveLength(5);
    expect(text.endsWith('%%EOF\n')).toBe(true);
  });
});

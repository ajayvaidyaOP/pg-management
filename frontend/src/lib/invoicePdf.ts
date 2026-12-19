import type { Tenant, WorkspaceRecord } from './types';
import { brand } from './brand';

const escape = (value: string) => value.normalize('NFKD').replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '/').replace(/\(/g, '\\(').replace(/\)/g, '\\)').slice(0, 105);
export function invoicePdf(invoice: WorkspaceRecord, tenant?: Tenant, business: string = brand.name): Blob {
  const lines = [`${brand.name.toUpperCase()} - TENANT INVOICE`, `Business: ${business}`, `Invoice: ${invoice.name}`, `Date: ${invoice.date || ''}`, `Resident: ${tenant?.name || invoice.name}`, `Property: ${invoice.property || 'All properties'}`, `Amount: INR ${Number(invoice.amount || 0).toFixed(2)}`, `Status: ${invoice.status}`, `Description: ${invoice.description || 'Monthly rent'}`, 'This is a payment record, not a tax invoice.', brand.credit];
  const stream = `BT\n/F1 20 Tf\n50 780 Td\n(${escape(lines[0])}) Tj\n/F1 11 Tf\n0 -34 Td\n${lines.slice(1).map(line => `(${escape(line)}) Tj\n0 -24 Td\n`).join('')}ET\n`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}endstream`];
  let output = `%PDF-1.4\n%${brand.name}\n`; const offsets = [0]; for (let i = 0; i < objects.length; i++) { offsets.push(output.length); output += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`; } const xref = output.length; output += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`; for (let i = 1; i < offsets.length; i++) output += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`; output += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([output], { type: 'application/pdf' });
}

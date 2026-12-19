import { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { adminApi } from '../lib/api';
import type { Plan, ProvisionedSubscriber, SubscriberProvision } from '../lib/crmTypes';
import { generatePassword } from '../lib/demoCredentials';
import { Button, Field, Input, Modal, Select } from './ui';
import { errorMessage } from '../lib/utils';

export default function SubscriberForm({ plans, onClose, onSaved }: { plans: Plan[]; onClose: () => void; onSaved: (result: ProvisionedSubscriber, password: string) => void }) {
  const options = plans.length ? plans.map(p => p.name) : ['Growth', 'Starter', 'Business', 'Enterprise'];
  const [data, setData] = useState<SubscriberProvision>({ businessName: '', ownerName: '', email: '', password: '', plan: options.includes('Growth') ? 'Growth' : options[0], cycle: 'MONTHLY', propertySlots: 1, trialDays: 14, phone: '', city: '', state: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = (key: keyof SubscriberProvision, value: string | number) => setData(d => ({ ...d, [key]: value }));
  const generate = () => { setData(d => ({ ...d, password: generatePassword() })); setShow(true); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (!data.businessName.trim() || !data.ownerName.trim()) { setError('Enter a business name and owner name.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email.trim())) { setError('Enter a valid login email.'); return; }
    if (data.password.length < 8 || data.password.length > 128) { setError('Password must be between 8 and 128 characters.'); return; }
    if (!Number.isInteger(data.propertySlots) || data.propertySlots < 1 || data.propertySlots > 2147483647) { setError('Property subscriptions must be a positive whole number.'); return; }
    if (!Number.isInteger(data.trialDays) || data.trialDays < 1 || data.trialDays > 90) { setError('Trial must be between 1 and 90 days.'); return; }
    setBusy(true);
    try {
      const result = await adminApi.provision({ ...data, businessName: data.businessName.trim(), ownerName: data.ownerName.trim(), email: data.email.trim().toLowerCase(), phone: data.phone?.trim() || undefined, city: data.city?.trim() || undefined, state: data.state?.trim() || undefined });
      onSaved(result, data.password); onClose();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Add subscriber" description="Create the client’s owner login. Only a super admin can provision accounts; the client can then manage their own workspace." onClose={onClose}>
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="form-grid">
            <Field label="Business name" required><Input required maxLength={160} value={data.businessName} onChange={e => field('businessName', e.target.value)} placeholder="Client PG name" /></Field>
            <Field label="Owner name" required><Input required maxLength={160} value={data.ownerName} onChange={e => field('ownerName', e.target.value)} placeholder="Client owner" /></Field>
            <Field label="Login email (User ID)" required><Input type="email" required maxLength={180} value={data.email} onChange={e => field('email', e.target.value)} placeholder="owner@example.com" autoComplete="off" /></Field>
            <Field label="Temporary password" required hint="At least 8 characters. Share it securely; it is only shown once after creation."><div className="subscription-password"><Input type={show ? 'text' : 'password'} required minLength={8} maxLength={128} value={data.password} onChange={e => field('password', e.target.value)} autoComplete="new-password" /><button type="button" className="text-link" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field>
            <Field label="Plan"><Select value={data.plan} onChange={e => field('plan', e.target.value)}>{options.map(p => <option key={p}>{p}</option>)}</Select></Field>
            <Field label="Billing cycle"><Select value={data.cycle} onChange={e => field('cycle', e.target.value)}><option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option></Select></Field>
            <Field label="Property subscriptions" required hint="1 subscription = 1 active property. Choose 4 for 4 properties."><Input type="number" min="1" max="2147483647" step="1" required value={data.propertySlots} onChange={e => field('propertySlots', Number(e.target.value))} /></Field>
            <Field label="Trial days" required><Input type="number" min="1" max="90" step="1" required value={data.trialDays} onChange={e => field('trialDays', Number(e.target.value))} /></Field>
            <Field label="Phone (optional)"><Input type="tel" maxLength={30} value={data.phone || ''} onChange={e => field('phone', e.target.value)} /></Field>
            <Field label="City (optional)"><Input maxLength={100} value={data.city || ''} onChange={e => field('city', e.target.value)} /></Field>
            <Field label="State (optional)"><Input maxLength={100} value={data.state || ''} onChange={e => field('state', e.target.value)} /></Field>
          </div>
          <div className="sa-inline-note"><ShieldCheck size={17} /><span>Provisioning creates a trial, not a paid invoice. The owner can add their own properties, rooms, beds and staff within the assigned subscriptions.</span></div>
          <Button type="button" variant="secondary" onClick={generate}><KeyRound size={15} />Generate password</Button>
          {error && <div className="error-banner" role="alert">{error}</div>}
        </div>
        <div className="modal-footer"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Create subscriber</Button></div>
      </form>
    </Modal>
  );
}

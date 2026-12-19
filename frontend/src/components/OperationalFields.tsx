import type { WorkspaceRecord } from '../lib/types';
import { Field, Input, Select } from './ui';
import { expenseCategories } from '../lib/operations';

export default function OperationalFields({ module, data, setData }: { module: string; data: Partial<WorkspaceRecord>; setData: (data: Partial<WorkspaceRecord>) => void }) {
  const details = data.details || {};
  const field = (key: string, value: string | number) => setData({ ...data, details: { ...details, [key]: value } });
  const text = (key: string, label: string, placeholder?: string) => <Field key={key} label={label}><Input value={String(details[key] ?? '')} onChange={e => field(key,e.target.value)} placeholder={placeholder} /></Field>;
  const date = (key: string, label: string) => <Field key={key} label={label}><Input type="date" value={String(details[key] ?? '')} onChange={e => field(key,e.target.value)} /></Field>;
  const time = (key: string, label: string) => <Field key={key} label={label}><Input type="time" value={String(details[key] ?? '')} onChange={e => field(key,e.target.value)} /></Field>;
  const number = (key: string, label: string, max?: number) => <Field key={key} label={label}><Input type="number" min="0" max={max} step="1" value={String(details[key] ?? '')} onChange={e => field(key,e.target.value === '' ? '' : Number(e.target.value))} /></Field>;
  const choice = (key: string, label: string, options: string[]) => <Field key={key} label={label}><Select value={String(details[key] ?? '')} onChange={e => field(key,e.target.value)}><option value="">Select {label.toLowerCase()}</option>{options.map(o => <option key={o}>{o}</option>)}</Select></Field>;
  const priority = <Field key="priority" label="Priority"><Select value={data.priority || 'Medium'} onChange={e => setData({ ...data, priority:e.target.value })}>{['Low','Medium','High','Urgent'].map(p => <option key={p}>{p}</option>)}</Select></Field>;
  if (module === 'expenses') return <div className="form-grid operational-fields">{choice('category','Expense category',expenseCategories)}</div>;
  if (module === 'complaints') return <div className="form-grid operational-fields">{priority}{choice('category','Complaint category',['Plumbing','Electrical','Wi-Fi','Housekeeping','Noise','Security','Other'])}<Field label="Resolution" required={data.status === 'Resolved'}><textarea className="input" rows={2} required={data.status === 'Resolved'} value={String(details.resolution ?? '')} onChange={e => field('resolution',e.target.value)} placeholder="What was fixed and how?" /></Field></div>;
  if (module === 'maintenance') return <div className="form-grid operational-fields">{priority}{choice('category','Maintenance category',['Preventive','Repair','Cleaning','Electrical','Plumbing','Appliance','Other'])}{date('scheduledDate','Scheduled date')}{date('completedAt','Completed date')}</div>;
  if (module === 'visitors') return <div className="form-grid operational-fields">{text('purpose','Purpose of visit','Parent, friend, delivery or service')}{time('entryTime','Entry time')}{time('exitTime','Exit time')}</div>;
  if (module === 'attendance') return <div className="form-grid operational-fields">{choice('shift','Shift',['Day','Night','Full day'])}{time('checkIn','Check-in time')}{time('checkOut','Check-out time')}{text('leaveReason','Leave / outing reason')}</div>;
  if (module === 'food') return <div className="form-grid operational-fields">{text('breakfast','Breakfast')}{text('lunch','Lunch')}{text('dinner','Dinner')}</div>;
  if (module === 'inventory') return <div className="form-grid operational-fields">{number('minimumStock','Minimum stock alert',999999999999)}{text('location','Storage / room location')}{text('vendor','Vendor')}</div>;
  if (module === 'agreements') return <div className="form-grid operational-fields">{date('startDate','Agreement start date')}{date('endDate','Agreement end date')}{number('noticeDays','Notice period (days)',365)}</div>;
  return null;
}

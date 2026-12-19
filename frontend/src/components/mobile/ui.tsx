import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { X, ArrowLeft, Building2, ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import type { Property } from '../../lib/types';
import { cn } from '../../lib/utils';

export function MobileHeader({ title, subtitle, onBack, action, eyebrow }: { title: string; subtitle?: string; onBack?: () => void; action?: ReactNode; eyebrow?: string }) {
  return <header className="mobile-page-header"><div className="mobile-page-title">{onBack && <button className="mobile-icon-button" type="button" onClick={onBack} aria-label="Go back"><ArrowLeft size={21} /></button>}<div>{eyebrow && <span className="mobile-eyebrow">{eyebrow}</span>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div></div>{action && <div className="mobile-page-action">{action}</div>}</header>;
}

export function MobileSearch({ value, onChange, placeholder, action }: { value: string; onChange: (value: string) => void; placeholder: string; action?: ReactNode }) {
  return <div className="mobile-search-row"><label className="mobile-search"><Search size={19} /><input aria-label={placeholder} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />{value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><X size={16} /></button>}</label>{action}</div>;
}

export function MobileChips({ options, value, onChange, label }: { options: { value: string; label: string; count?: number }[]; value: string; onChange: (value: string) => void; label: string }) {
  return <div className="mobile-chips" role="group" aria-label={label}>{options.map(option => <button type="button" key={option.value} className={cn('mobile-chip', value === option.value && 'selected')} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}{option.count !== undefined && <span>{option.count}</span>}</button>)}</div>;
}

export function MobilePropertyPicker({ properties, value, onChange, label = 'All properties' }: { properties: Property[]; value: string; onChange: (value: string) => void; label?: string }) {
  return <label className="mobile-property-picker"><span className="mobile-property-picker-icon"><Building2 size={19} /></span><span><small>Property scope</small><strong>{properties.find(p => String(p.id) === value)?.name || label}</strong></span><select aria-label="Select property" value={value} onChange={e => onChange(e.target.value)}><option value="">{label}</option>{properties.filter(p => p.status !== 'Archived').map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><ChevronDown size={17} /></label>;
}

export function MobileMetric({ icon: Icon, label, value, detail, tone = 'blue', onClick }: { icon: LucideIcon; label: string; value: string; detail?: string; tone?: string; onClick?: () => void }) {
  const content = <><span className={cn('mobile-metric-icon', tone)}><Icon size={20} /></span><span className="mobile-metric-copy"><small>{label}</small><strong>{value}</strong>{detail && <span>{detail}</span>}</span>{onClick && <ChevronRight size={17} className="mobile-metric-chevron" />}</>;
  return onClick ? <button type="button" className="mobile-metric" onClick={onClick}>{content}</button> : <div className="mobile-metric">{content}</div>;
}

export function MobileEmpty({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return <div className="mobile-empty"><span><Icon size={29} /></span><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function MobileFab({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="mobile-fab" onClick={onClick} aria-label={label}><Plus size={24} /><span>{label}</span></button>;
}

export function MobileSection({ title, action, children, subtitle }: { title: string; action?: ReactNode; children: ReactNode; subtitle?: string }) {
  return <section className="mobile-section"><div className="mobile-section-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}

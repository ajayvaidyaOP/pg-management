import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, DoorOpen, LogIn, LogOut } from 'lucide-react';
import { crmApi, tenantApi } from '../lib/api';
import { useApp } from '../lib/context';
import type { Tenant } from '../lib/types';
import type { Booking } from '../lib/crmTypes';
import { Avatar, Badge, Button, Empty, SearchInput, Skeleton } from '../components/ui';
import { errorMessage, shortDate } from '../lib/utils';

export default function CheckInOut() {
  const navigate = useNavigate(); const { property } = useApp();
  const [tenants, setTenants] = useState<Tenant[]>([]); const [bookings, setBookings] = useState<Booking[]>([]);
  const [tab, setTab] = useState('Upcoming'); const [query, setQuery] = useState(''); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    Promise.all([tenantApi.list(), crmApi.bookings()]).then(([t, b]) => { if (active) { setTenants(t); setBookings(b); } }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);
  const nameMatches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const inProperty = (id?: number) => !property || String(id) === property;
  const upcoming = bookings.filter(b => b.status === 'Confirmed' && inProperty(b.propertyId) && nameMatches(b.name));
  const active = tenants.filter(t => ['Active', 'Notice Period'].includes(t.status) && inProperty(t.propertyId) && nameMatches(t.name));
  const out = tenants.filter(t => t.status === 'Checked Out' && inProperty(t.propertyId) && nameMatches(t.name));
  const rows = tab === 'Upcoming' ? upcoming : tab === 'Checked In' ? active : out;
  return <div className="page-enter">
    <div className="page-heading"><div><div className="eyebrow">PROPERTY OPERATIONS</div><h1>Check-in / Check-out</h1><p>Upcoming admissions and resident departures, connected to bookings and tenant history.</p></div><Button onClick={() => navigate('/bookings')}><LogIn size={16} />Manage bookings</Button></div>
    <div className="module-toolbar"><div className="filter-tabs">{['Upcoming', 'Checked In', 'Checked Out'].map(t => <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>{t}</button>)}</div><SearchInput value={query} onChange={setQuery} placeholder="Search residents..." /></div>
    {error && <div className="error-banner" role="alert">{error} <button onClick={() => setRefresh(x => x + 1)}>Retry</button></div>}
    <div className="card module-table"><div className="table-wrap"><table className="data-table"><thead><tr><th>Resident</th><th>Property</th><th>Room / bed</th><th>{tab === 'Upcoming' ? 'Expected date' : tab === 'Checked Out' ? 'Checkout date' : 'Joining date'}</th><th>Status</th><th>Action</th></tr></thead><tbody>{tab === 'Upcoming' ? upcoming.map(b => <tr key={b.id}><td><div className="table-person"><Avatar name={b.name} /><strong>{b.name}</strong></div></td><td>{b.property || 'All properties'}</td><td>{b.room || '—'} / {b.bed || '—'}</td><td>{shortDate(b.date)}</td><td><Badge>Upcoming</Badge></td><td><Button variant="ghost" onClick={() => navigate(`/bookings?search=${encodeURIComponent(b.name)}`)}>Open booking</Button></td></tr>) : (tab === 'Checked In' ? active : out).map(t => <tr key={t.id}><td><div className="table-person"><Avatar name={t.name} /><strong>{t.name}</strong></div></td><td>{t.property || 'All properties'}</td><td>{t.room || '—'} / {t.bed || '—'}</td><td>{shortDate(tab === 'Checked Out' ? t.checkout : t.joined)}</td><td><Badge>{t.status}</Badge></td><td><Button variant="ghost" onClick={() => navigate(`/tenants?tenant=${t.id}`)}>{tab === 'Checked Out' ? 'View history' : 'Manage stay'}</Button></td></tr>)}</tbody></table></div>{loading && <div className="p-4"><Skeleton className="h-40" /></div>}{!loading && !error && !rows.length && <Empty icon={<DoorOpen size={28} />} title={`No ${tab.toLowerCase()} stays`} description={tab === 'Upcoming' ? 'Confirmed bookings will appear here.' : tab === 'Checked In' ? 'Only active residents and residents on notice are shown here.' : 'Tenant checkout actions appear here.'} />}</div>
    <div className="card settings-card"><h3><CalendarDays size={17} /> Stay workflow</h3><p>Reserve a bed in Bookings, convert the enquiry to a tenant, and use the tenant profile to record checkout and deposit settlement.</p><div className="page-actions"><Button variant="secondary" onClick={() => navigate('/enquiries')}><LogIn size={15} />Open enquiries</Button><Button variant="secondary" onClick={() => navigate('/tenants')}><LogOut size={15} />Open tenants</Button></div></div>
  </div>;
}

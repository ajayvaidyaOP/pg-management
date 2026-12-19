import { useEffect, useState } from 'react';
import { useIsMobile } from '../lib/useIsMobile';
import { MobileTenants } from '../components/mobile/PropertyViews';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LogOut,
  Plus,
  ReceiptText,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { crmApi, roomApi, tenantApi } from '../lib/api';
import { useApp } from '../lib/context';
import type { Room, Tenant } from '../lib/types';
import type { TenantProfile } from '../lib/crmTypes';
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Modal,
  SearchInput,
  Select,
  Skeleton,
} from '../components/ui';
import { dateTime, errorMessage, exportCsv, money, shortDate, today } from '../lib/utils';
import DocumentsPanel from '../components/DocumentsPanel';

export default function Tenants() {
  const { property, properties, toast } = useApp(); const mobile=useIsMobile();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [query, setQuery] = useState(params.get('search') || '');
  const [status, setStatus] = useState(params.get('status') || 'All tenants');
  const [selected, setSelected] = useState<Tenant>();
  const [profile, setProfile] = useState<TenantProfile>();
  const [tab, setTab] = useState('Overview');
  const [form, setForm] = useState(false);
  const [editing, setEditing] = useState<Tenant>();
  const [data, setData] = useState<Partial<Tenant>>({ status: 'Active', rent: 8500, deposit: 17000 });
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const refresh = () => tenantApi.list().then(setTenants);
  useEffect(() => {
    roomApi
      .list()
      .then(setRooms)
      .catch(() => {});
  }, []);
  useEffect(() => {
    setLoading(true);
    refresh()
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);
  const searchParam = params.get('search');
  const statusParam = params.get('status');
  const addParam = params.get('add');
  useEffect(() => {
    setQuery(searchParam || '');
    setStatus(statusParam || 'All tenants');
    setPage(1);
  }, [searchParam, statusParam]);
  useEffect(() => {
    if (addParam) { edit(); const next=new URLSearchParams(params); next.delete('add'); setParams(next,{replace:true}); }
  }, [addParam]);
  useEffect(() => {
    const target = params.get('tenant');
    if (target && tenants.length) {
      const t = tenants.find((x) => x.id === Number(target));
      if (t) open(t);
    }
  }, [params, tenants]);
  const filtered = tenants.filter(
    (t) =>
      (!property || String(t.propertyId) === property) &&
      (status === 'All tenants' || t.status === status) &&
      `${t.name} ${t.email} ${t.phone} ${t.property} ${t.room}`.toLowerCase().includes(query.toLowerCase())
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / 8));
  const current = Math.min(page, pageCount);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  const open = async (t: Tenant) => {
    setSelected(t);
    setProfile(undefined);
    setTab('Overview');
    try {
      setProfile(await crmApi.profile(t.id));
    } catch (e) {
      toast('Unable to load tenant profile', errorMessage(e), 'error');
    }
  };
  const close = () => {
    setSelected(undefined);
    setProfile(undefined);
    if (params.get('tenant')) {
      const next = new URLSearchParams(params);
      next.delete('tenant');
      setParams(next, { replace: true });
    }
  };
  const edit = (t?: Tenant) => {
    setEditing(t);
    setData(
      t
        ? { ...t }
        : {
            status: 'Active',
            rent: 8500,
            deposit: 17000,
            propertyId: property ? Number(property) : undefined,
          }
    );
    setForm(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const p = properties.find((p) => String(p.id) === String(data.propertyId));
      if (editing)
        await tenantApi.update(editing.id, {
          ...data,
          property: p?.name || data.property || 'All properties',
        });
      else await tenantApi.create({ ...data, property: p?.name || data.property || 'All properties' });
      await refresh();
      await roomApi.list().then(setRooms);
      setForm(false);
      toast(editing ? 'Tenant updated' : 'Tenant added');
    } catch (e) {
      toast('Unable to save tenant', errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };
  const reloadProfile = async () => {
    if (selected) setProfile(await crmApi.profile(selected.id));
    await refresh();
  };
  return (
    <div className="page-enter">
      {mobile ? <MobileTenants tenants={filtered} query={query} setQuery={setQuery} status={status} setStatus={setStatus} page={page} setPage={setPage} loading={loading} onAdd={()=>edit()} onOpen={open} /> : <><div className="page-heading">
        <div>
          <div className="eyebrow">PROPERTY OPERATIONS</div>
          <h1>Tenants</h1>
          <p>Everything you need to know about your residents.</p>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            onClick={() => {
              if (!filtered.length) {
                toast('Nothing to export', 'No tenants match your current filters.', 'info');
                return;
              }
              exportCsv('kirayabook-tenants', filtered);
              toast('Tenants exported');
            }}
          >
            <Download size={16} />
            Export
          </Button>
          <Button onClick={() => edit()}>
            <Plus size={17} />
            Add tenant
          </Button>
        </div>
      </div>
      <div className="module-toolbar">
        <div className="filter-tabs">
          {['All tenants', 'Active', 'Notice Period', 'Reserved', 'Checked Out', 'Cancelled'].map((s) => (
            <button
              className={s === status ? 'selected' : ''}
              key={s}
              aria-pressed={s === status}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
            >
              {s}
              {s === 'All tenants' && <span>{tenants.length}</span>}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <SearchInput
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
            placeholder="Search tenants..."
          />
        </div>
      </div>
      {error && (
        <div className="error-banner">
          {error}{' '}
          <button
            onClick={() => {
              setError('');
              refresh().catch((e) => setError(errorMessage(e)));
            }}
          >
            Retry
          </button>
        </div>
      )}
      <div className="card module-table">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Property</th>
                <th>Room / bed</th>
                <th>Monthly rent</th>
                <th>Joining date</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.slice((current - 1) * 8, current * 8).map((t, i) => (
                <tr key={t.id} onClick={() => open(t)}>
                  <td>
                    <div className="table-person">
                      <Avatar name={t.name} color={['purple', 'blue', 'orange', 'green'][i % 4]} />
                      <span>
                        <strong>{t.name}</strong>
                        <small>{t.phone}</small>
                      </span>
                    </div>
                  </td>
                  <td>{t.property}</td>
                  <td>
                    {t.room || '—'} / {t.bed || '—'}
                  </td>
                  <td className="amount">{money(t.rent)}</td>
                  <td>{shortDate(t.joined)}</td>
                  <td>
                    <Badge>{t.status}</Badge>
                  </td>
                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && (
          <div className="p-4">
            <Skeleton className="h-40" />
          </div>
        )}
        {!filtered.length && !loading && (
          <Empty
            icon={<Users size={28} />}
            title="No tenants found"
            description="Try a different search or add a new tenant."
          />
        )}
        <div className="pagination">
          <span>
            Showing {filtered.length ? Math.min((current - 1) * 8 + 1, filtered.length) : 0}–
            {Math.min(current * 8, filtered.length)} of {filtered.length} tenants
          </span>
          <div>
            <button disabled={current <= 1} onClick={() => setPage(Math.max(1, current - 1))} aria-label="Previous page">
              <ChevronLeft size={15} />
            </button>
            <span className="selected pagination-current" aria-current="page" aria-label={`Page ${current}`}>{current}</span>
            <button
              disabled={current * 8 >= filtered.length}
              onClick={() => setPage(current + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
      </> } {form && (
        <Modal
          title={editing ? 'Edit tenant' : 'Add tenant'}
          description="Add an active resident to an available bed, or update their profile."
          wide
          onClose={() => setForm(false)}
        >
          <form onSubmit={save}>
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Full name" required>
                  <Input
                    required
                    value={data.name || ''}
                    onChange={(e) => setData({ ...data, name: e.target.value })}
                  />
                </Field>
                <Field label="Mobile number" required>
                  <Input
                    required
                    type="tel"
                    value={data.phone || ''}
                    onChange={(e) => setData({ ...data, phone: e.target.value })}
                  />
                </Field>
                <Field label="Email">
                  <Input
                    type="email"
                    value={data.email || ''}
                    onChange={(e) => setData({ ...data, email: e.target.value })}
                  />
                </Field>
                <Field label="Property" required>
                  <Select
                    required
                    value={data.propertyId || ''}
                    onChange={(e) =>
                      setData({
                        ...data,
                        propertyId: e.target.value ? Number(e.target.value) : undefined,
                        bedId: undefined,
                        room: undefined,
                        bed: undefined,
                      })
                    }
                  >
                    <option value="">Select property</option>
                    {properties
                      .filter((p) => p.status !== 'Archived')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field label="Available bed" required={!editing}>
                  <Select
                    required={!editing}
                    value={data.bedId || ''}
                    onChange={(e) => {
                      const bedId = e.target.value ? Number(e.target.value) : undefined;
                      const room = rooms.find((r) => r.beds.some((b) => b.id === bedId));
                      const bed = room?.beds.find((b) => b.id === bedId);
                      setData({ ...data, bedId, room: room?.number, bed: bed?.number, rent: bed?.rent ?? room?.rent ?? data.rent });
                    }}
                  >
                    <option value="">
                      {editing && data.bedId
                        ? `Current: ${data.room} / ${data.bed}`
                        : rooms.some(
                              (r) =>
                                r.propertyId === data.propertyId &&
                                r.beds.some((b) => b.status === 'Available')
                            )
                          ? 'Select an available bed'
                          : 'No available beds — add rooms first'}
                    </option>
                    {rooms
                      .filter((r) => r.propertyId === data.propertyId)
                      .flatMap((r) =>
                        r.beds
                          .filter((b) => b.status === 'Available' || (editing && b.id === data.bedId))
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              Room {r.number} · Bed {b.number}
                            </option>
                          ))
                      )}
                  </Select>
                </Field>
                <Field label="Joining date">
                  <Input
                    type="date"
                    value={data.joined || today()}
                    onChange={(e) => setData({ ...data, joined: e.target.value })}
                  />
                </Field>
                <Field label="Monthly rent (INR)">
                  <Input
                    type="number"
                    min="0"
                    value={data.rent ?? 0}
                    onChange={(e) => setData({ ...data, rent: Number(e.target.value) })}
                  />
                </Field>
                <Field label="Security deposit (INR)">
                  <Input
                    type="number"
                    min="0"
                    value={data.deposit ?? 0}
                    onChange={(e) => setData({ ...data, deposit: Number(e.target.value) })}
                  />
                </Field>
              </div>
            </div>
            <div className="modal-footer">
              <Button type="button" variant="secondary" onClick={() => setForm(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing ? 'Save changes' : 'Add tenant'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {selected && (
        <Modal
          title="Tenant profile"
          description={`Tenant ID: ST-${String(selected.id).padStart(4, '0')}`}
          wide
          onClose={close}
        >
          <div className="modal-body">
            <div className="profile-header">
              <Avatar name={selected.name} size="lg" />
              <div>
                <h3>{selected.name}</h3>
                <p>{selected.property}</p>
              </div>
              <span className="ml-auto">
                <Badge>{selected.status}</Badge>
              </span>
            </div>
            <div className="tenant-profile-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  edit(selected);
                  close();
                }}
              >
                Edit profile
              </Button>
              {profile?.lead && (
                <Button variant="secondary" onClick={() => navigate(`/enquiries?lead=${profile.lead!.id}`)}>
                  <ArrowRight size={15} />
                  View enquiry
                </Button>
              )}
              <Button variant="secondary" onClick={() => setPayment(true)}>
                <Wallet size={15} />
                Record payment
              </Button>
              {!['Reserved', 'Cancelled'].includes(selected.status) && <Button onClick={() => { navigate(`/rent-reminders?tenant=${selected.id}&approve=true`); }}><ReceiptText size={15}/>Approve rent</Button>}
              {!['Checked Out', 'Reserved', 'Cancelled'].includes(selected.status) && (
                <Button variant="secondary" onClick={() => setCheckout(true)}>
                  <LogOut size={15} />
                  Check out
                </Button>
              )}
            </div>
            <div className="profile-tabs">
              {[
                'Overview',
                'Payments',
                'Deposits',
                'Bookings',
                'Complaints',
                'Agreements',
                'Documents',
                'Visitors',
                'Activity',
              ].map((t) => (
                <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
            {!profile ? (
              <Skeleton className="h-40" />
            ) : tab === 'Overview' ? (
              <div className="detail-grid">
                <div>
                  <small>Mobile</small>
                  <strong>{profile.phone}</strong>
                </div>
                <div>
                  <small>Email</small>
                  <strong>{profile.email || 'Not provided'}</strong>
                </div>
                <div>
                  <small>Room / bed</small>
                  <strong>
                    {profile.room || '—'} / {profile.bed || '—'}
                  </strong>
                </div>
                <div>
                  <small>Joining date</small>
                  <strong>{shortDate(profile.joined)}</strong>
                </div>
                <div>
                  <small>Monthly rent</small>
                  <strong>{money(profile.rent)}</strong>
                </div>
                <div>
                  <small>Security deposit</small>
                  <strong>{money(profile.deposit)}</strong>
                </div>
              </div>
            ) : tab === 'Payments' || tab === 'Deposits' ? (
              <>
                <div className="tenant-linked-list">
                  {(tab === 'Payments' ? profile.payments : profile.deposits).map((p) => (
                    <div key={p.id}>
                      <div>
                        <strong>{p.category}</strong>
                        <small>
                          {shortDate(p.date)} · {p.method || p.reference || 'Recorded manually'}
                        </small>
                      </div>
                      <Badge>{p.status}</Badge>
                      <strong className="amount">{money(p.amount)}</strong>
                    </div>
                  ))}
                </div>
                {!(tab === 'Payments' ? profile.payments : profile.deposits).length && (
                  <Empty
                    icon={<Wallet size={27} />}
                    title={`No ${tab.toLowerCase()} yet`}
                    description={
                      tab === 'Deposits'
                        ? 'Security deposits are liabilities, not operating revenue.'
                        : 'Record a rent payment to start the tenant ledger.'
                    }
                  />
                )}
              </>
            ) : tab === 'Bookings' ? (
              <div className="tenant-linked-list">
                {profile.bookings.map((b) => (
                  <div key={b.id}>
                    <div>
                      <strong>{b.property || 'All properties'}</strong>
                      <small>
                        {shortDate(b.date)} · {b.room ? `Room ${b.room}, Bed ${b.bed}` : 'Bed not assigned'}
                      </small>
                    </div>
                    <Badge>{b.status}</Badge>
                    {b.leadId && (
                      <Button variant="ghost" onClick={() => navigate(`/enquiries?lead=${b.leadId}`)}>
                        View enquiry
                      </Button>
                    )}
                  </div>
                ))}
                {!profile.bookings.length && (
                  <Empty
                    icon={<CalendarDays size={27} />}
                    title="No bookings yet"
                    description="Linked CRM reservations will appear here."
                  />
                )}
              </div>
            ) : tab === 'Documents' ? (
              <DocumentsPanel tenantId={selected.id} propertyId={selected.propertyId} compact />
            ) : tab === 'Activity' ? (
              <div className="crm-timeline">
                {profile.activities.map((a) => (
                  <div key={a.id}>
                    <span className="kpi-icon purple">
                      <CalendarDays size={15} />
                    </span>
                    <div>
                      <strong>
                        {a.type} <small>· {a.actor || 'Team'}</small>
                      </strong>
                      <p>{a.note}</p>
                      <small>{dateTime(a.createdAt)}</small>
                    </div>
                  </div>
                ))}
                {!profile.activities.length && (
                  <Empty
                    icon={<CalendarDays size={27} />}
                    title="No activity yet"
                    description="Bookings, payments and checkout actions appear here."
                  />
                )}
              </div>
            ) : (
              <div className="tenant-linked-list">
                {(tab === 'Complaints'
                  ? profile.complaints
                  : tab === 'Agreements'
                    ? profile.agreements
                    : tab === 'Documents'
                      ? profile.documents
                      : profile.visitors
                ).map((r) => (
                  <div key={r.id}>
                    <div>
                      <strong>{r.name}</strong>
                      <small>{r.description || shortDate(r.date)}</small>
                    </div>
                    <Badge>{r.status}</Badge>
                  </div>
                ))}
                {!(
                  tab === 'Complaints'
                    ? profile.complaints
                    : tab === 'Agreements'
                      ? profile.agreements
                      : tab === 'Documents'
                        ? profile.documents
                        : profile.visitors
                ).length && (
                  <Empty
                    icon={<FileText size={27} />}
                    title={`No ${tab.toLowerCase()} yet`}
                    description="Linked records will appear here when created for this tenant."
                  />
                )}
              </div>
            )}
          </div>
          <div className="modal-footer">
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            <Button onClick={close}>Done</Button>
          </div>
        </Modal>
      )}
      {payment && selected && (
        <PaymentDialog
          tenant={selected}
          onClose={() => setPayment(false)}
          onSaved={async () => {
            await reloadProfile();
            setPayment(false);
            toast('Payment recorded');
          }}
        />
      )}
      {checkout && selected && (
        <CheckoutDialog
          tenant={selected}
          onClose={() => setCheckout(false)}
          onSaved={async () => {
            await reloadProfile();
            setCheckout(false);
            toast(
              'Tenant checked out',
              selected?.bedId
                ? 'The bed has been released.'
                : 'Checkout recorded. No linked bed was assigned.'
            );
          }}
        />
      )}
    </div>
  );
}

function PaymentDialog({
  tenant,
  onClose,
  onSaved,
}: {
  tenant: Tenant;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useApp();
  const [amount, setAmount] = useState(String(tenant.rent || ''));
  const [category, setCategory] = useState('Monthly Rent');
  const [status, setStatus] = useState('Paid');
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState('UPI');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={`Record payment · ${tenant.name}`}
      description="Record only payments you have verified. Security deposits are not revenue."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await crmApi.payment({
              tenantId: tenant.id,
              amount: Number(amount),
              category,
              status,
              date,
              method,
              reference,
              notes,
            });
            await onSaved();
          } catch (e) {
            toast('Unable to record payment', errorMessage(e), 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="modal-body">
          <div className="form-grid">
            <Field label="Category">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {['Monthly Rent', 'Security Deposit', 'Booking Amount', 'Other'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                {['Paid', 'Pending', 'Overdue', 'Partially Paid'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Amount (INR)" required>
              <Input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Date" required>
              <Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Method">
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                {['UPI', 'Bank transfer', 'Cash', 'Card', 'Other'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reference">
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR / receipt number"
              />
            </Field>
          </div>
          <Field label="Notes">
            <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <div className="modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Record payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function CheckoutDialog({
  tenant,
  onClose,
  onSaved,
}: {
  tenant: Tenant;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useApp();
  const [date, setDate] = useState(today());
  const [deductions, setDeductions] = useState(0);
  const [refund, setRefund] = useState(tenant.deposit || 0);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={`Check out ${tenant.name}`}
      description="Release the bed and record the deposit settlement without treating it as revenue."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await crmApi.checkout(tenant.id, date, deductions, refund, notes);
            await onSaved();
          } catch (e) {
            toast('Unable to check out', errorMessage(e), 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="modal-body">
          <Field label="Checkout date" required>
            <Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Deductions (INR)">
            <Input
              type="number"
              min="0"
              max={tenant.deposit}
              value={deductions}
              onChange={(e) => {
                const d = Number(e.target.value);
                setDeductions(d);
                setRefund(Math.max(0, tenant.deposit - d));
              }}
            />
          </Field>
          <Field label="Refund (INR)">
            <Input
              type="number"
              min="0"
              max={Math.max(0, tenant.deposit - deductions)}
              value={refund}
              onChange={(e) => setRefund(Number(e.target.value))}
            />
          </Field>
          <div className="checkout-summary">
            <div>
              <small>Deposit held</small>
              <strong>{money(tenant.deposit)}</strong>
            </div>
            <div>
              <small>Deductions</small>
              <strong>{money(deductions)}</strong>
            </div>
            <div>
              <small>Refund</small>
              <strong>{money(refund)}</strong>
            </div>
          </div>
          <Field label="Settlement notes">
            <textarea
              className="input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Damage, dues or refund details"
            />
          </Field>
        </div>
        <div className="modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Confirm checkout
          </Button>
        </div>
      </form>
    </Modal>
  );
}

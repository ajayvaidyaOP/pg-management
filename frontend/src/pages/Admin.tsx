import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowRight,
  BellRing,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Copy,
  Edit3,
  Eye,
  Filter,
  History,
  IndianRupee,
  Info,
  Layers3,
  Phone,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { adminApi, auth, demoEnabled, getMode } from '../lib/api';
import SubscriberForm from '../components/SubscriberForm';
import { propertyQuote, propertySlots } from '../lib/propertySubscriptions';
import { useApp } from '../lib/context';
import {
  cycleLabel,
  daysUntil,
  matchesSubscriber,
  statusColor,
  statusLabel,
  subscriberPaid,
  subscriberStatuses,
} from '../lib/adminAnalytics';
import type {
  AdminBusiness,
  AdminOverview,
  AdminSubscriber,
  Plan,
  PlanRequest,
  ProvisionedSubscriber,
  SubscriptionInvoice,
} from '../lib/crmTypes';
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
import {
  cn,
  dateTime,
  errorMessage,
  exportCsv,
  billingMoney as money,
  shortDate,
} from '../lib/utils';

const tabs = ['Overview', 'Subscribers', 'Plan requests', 'Invoices', 'Plans'];
const key = (tab: string) => tab.toLowerCase().replaceAll(' ', '-');
const pageSize = 8;
const colors = ['#6965e8', '#27ae8b', '#f0a44b', '#5794eb'];
const blankOverview: AdminOverview = {
  businesses: 0,
  propertySubscriptions: 0,
  active: 0,
  paidSubscribers: 0,
  activePaid: 0,
  trials: 0,
  expired: 0,
  pastDue: 0,
  suspended: 0,
  cancelled: 0,
  pendingInvoices: 0,
  pendingAmount: 0,
  collected: 0,
  mrr: 0,
  arr: 0,
  trialsExpiring: 0,
  requests: 0,
  newBusinesses: 0,
};
const detailTabs = ['Overview', 'Billing', 'Activity', 'Manage'];

function Status({ status }: { status: string }) {
  return <Badge color={statusColor(status)}>{statusLabel(status)}</Badge>;
}
function PaymentBadge({
  business,
  invoices,
}: {
  business: AdminBusiness;
  invoices: SubscriptionInvoice[];
}) {
  const paid = business.paid ?? subscriberPaid(business, invoices);
  return (
    <span className={cn('sa-payment', paid ? 'paid' : 'unpaid')}>
      {business.billingMode === 'COMP' ? (
        <Sparkles size={12} />
      ) : paid ? (
        <Check size={12} />
      ) : (
        <Clock3 size={12} />
      )}{' '}
      {business.billingMode === 'COMP'
        ? paid
          ? 'Paid customer · complimentary'
          : 'Complimentary access'
        : paid
          ? 'Paid customer'
          : 'No payment recorded'}
    </span>
  );
}
function Metric({
  label,
  value,
  detail,
  icon: Icon,
  color,
  onClick,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Building2;
  color: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div>
        <span>{label}</span>
        <span className={cn('sa-metric-icon', color)}>
          <Icon size={19} />
        </span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </>
  );
  return onClick ? (
    <button
      type="button"
      className="card sa-metric clickable"
      onClick={onClick}
    >
      {content}
    </button>
  ) : (
    <div
      className="card sa-metric"
      title={
        label === 'Monthly recurring revenue'
          ? 'Includes paid ACTIVE and PAST_DUE subscriptions; annual plans are normalized over 12 months. Complimentary access is excluded.'
          : undefined
      }
    >
      {content}
    </div>
  );
}

export default function Admin() {
  const { user, setUser, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const preview = demoEnabled && getMode() === 'demo' && user?.role === 'OWNER';
  const demo = demoEnabled && getMode() === 'demo';
  const tab = tabs.find((t) => key(t) === params.get('tab')) || 'Overview';
  const [overview, setOverview] = useState<AdminOverview>(blankOverview);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [requests, setRequests] = useState<PlanRequest[]>([]);
  const [invoices, setInvoices] = useState<SubscriptionInvoice[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(params.get('search') || '');
  const [status, setStatus] = useState(params.get('status') || 'ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [cycleFilter, setCycleFilter] = useState('ALL');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [requestFilter, setRequestFilter] = useState('ALL');
  const [invoiceFilter, setInvoiceFilter] = useState('ALL');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [requestSearch, setRequestSearch] = useState('');
  const [selected, setSelected] = useState<AdminBusiness>();
  const [detail, setDetail] = useState<AdminSubscriber>();
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState('Overview');
  const [detailError, setDetailError] = useState('');
  const [formPlan, setFormPlan] = useState('Growth');
  const [formCycle, setFormCycle] = useState('MONTHLY');
  const [days, setDays] = useState(30);
  const [reason, setReason] = useState('');
  const [trialDays, setTrialDays] = useState(14);
  const [trialReason, setTrialReason] = useState('');
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [invoice, setInvoice] = useState<SubscriptionInvoice>();
  const [invoiceMode, setInvoiceMode] = useState<'view' | 'paid'>('view');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [plan, setPlan] = useState<Plan>();
  const [planForm, setPlanForm] = useState<Partial<Plan>>({});
  const [create, setCreate] = useState(false);
  const [createBusiness, setCreateBusiness] = useState('');
  const [createPlan, setCreatePlan] = useState('Growth');
  const [createCycle, setCreateCycle] = useState('MONTHLY');
  const [createAdditional, setCreateAdditional] = useState(0);
  const [provision, setProvision] = useState(false);
  const createdBusinesses = useRef<Record<number, AdminBusiness>>({});
  const [createdCredentials, setCreatedCredentials] = useState<{ subscriber: ProvisionedSubscriber; password: string }>();
  const [showCredential, setShowCredential] = useState(false);
  const openProvision = async () => { if (preview) { try { setUser(await auth.demoAdmin()); } catch (e) { toast('Platform demo unavailable', errorMessage(e), 'error'); return; } } setProvision(true); };
  const provisioned = (subscriber: ProvisionedSubscriber, password: string) => {
    const business: AdminBusiness = { ...subscriber, id: subscriber.businessId || subscriber.id, createdAt: new Date().toISOString(), paid: false, usage: { properties: 0, beds: 0, staff: 0 } };
    createdBusinesses.current[business.id] = business;
    setBusinesses(current => [business, ...current.filter(b => b.id !== business.id)]);
    setOverview(current => ({ ...current, businesses: current.businesses + 1, propertySubscriptions: (current.propertySubscriptions ?? 0) + propertySlots(subscriber.propertySlots), trials: current.trials + 1, newBusinesses: current.newBusinesses + 1 }));
    setCreatedCredentials({ subscriber, password }); setShowCredential(false);
    toast('Subscriber created', 'Share the login email and password securely with the client.');
    refresh().catch(() => toast('Subscriber created, but the list could not refresh', 'Use Refresh to reload the platform list.', 'info'));
  };
  const [manageSlots, setManageSlots] = useState(1);
  const [ownerPassword, setOwnerPassword] = useState('');

  const refresh = async () => {
    const [o, b, r, i, p] = await Promise.all([
      adminApi.overview(),
      adminApi.businesses(),
      adminApi.requests(),
      adminApi.invoices(),
      adminApi.plans(),
    ]);
    const merged = [...b]; const missing: AdminBusiness[] = [];
    for (const [id, created] of Object.entries(createdBusinesses.current)) { if (!merged.some(item => String(item.id) === id)) { merged.unshift(created); missing.push(created); } else delete createdBusinesses.current[Number(id)]; }
    const stale = o.businesses < merged.length;
    setOverview(stale ? { ...o, businesses: merged.length, propertySubscriptions: (o.propertySubscriptions ?? 0) + missing.reduce((sum,b) => sum + propertySlots(b.propertySlots),0), trials: o.trials + missing.filter(b => b.status === 'TRIAL').length, newBusinesses: o.newBusinesses + missing.length } : o);
    setBusinesses(merged);
    setRequests(r);
    setInvoices(i);
    setPlans(p);
    return merged;
  };
  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN' && !preview) return;
    let active = true;
    setLoading(true);
    setError('');
    refresh()
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.role, preview]);
  useEffect(() => {
    setStatus(params.get('status') || 'ALL');
    setQuery(params.get('search') || '');
    setPage(1);
    setInvoiceFilter(params.get('invoiceStatus') || 'ALL');
  }, [params]);
  useEffect(() => {
    setPage(1);
  }, [query, status, planFilter, cycleFilter, sort]);

  const run = async (
    fn: () => Promise<unknown>,
    message: string,
    after?: () => void,
  ) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      if (selected) {
        try {
          const d = await adminApi.subscriber(selected.id);
          setDetail(d);
          setSelected(d.business);
        } catch {
          /* list still refreshed */
        }
      }
      toast(message);
      after?.();
      return true;
    } catch (e) {
      toast('Unable to complete action', errorMessage(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const changeTab = (
    value: string,
    nextStatus?: string,
    invoiceStatus?: string,
  ) => {
    const p = new URLSearchParams();
    if (value !== 'Overview') p.set('tab', key(value));
    if (nextStatus) p.set('status', nextStatus);
    if (invoiceStatus) p.set('invoiceStatus', invoiceStatus);
    setParams(p);
    setQuery('');
    setStatus(nextStatus || 'ALL');
    setPage(1);
  };
  const openBusiness = async (
    business: AdminBusiness,
    section = 'Overview',
  ) => {
    setSelected(business);
    setDetail(undefined);
    setDetailLoading(true);
    setDetailError('');
    setDetailTab(section);
    setFormPlan(business.plan);
    setFormCycle(business.cycle);
    setManageSlots(propertySlots(business.propertySlots));
    setOwnerPassword('');
    setDays(business.cycle === 'ANNUAL' ? 365 : 30);
    setReason('');
    setTrialReason('');
    setTrialDays(14);
    setConfirmSuspend(false);
    try {
      setDetail(await adminApi.subscriber(business.id));
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setDetailLoading(false);
    }
  };
  const openInvoice = (
    i: SubscriptionInvoice,
    mode: 'view' | 'paid' = 'view',
  ) => {
    setInvoice(i);
    setInvoiceMode(mode);
    setReference('');
    setNotes('');
  };
  const openCreate = (business?: AdminBusiness) => {
    setCreateBusiness(business ? String(business.id) : '');
    setCreatePlan(business?.plan || 'Growth');
    setCreateCycle(business?.cycle || 'MONTHLY');
    setCreateAdditional(0);
    setCreate(true);
  };
  const filtered = useMemo(
    () =>
      businesses
        .filter((b) =>
          matchesSubscriber(
            b,
            query,
            status,
            planFilter,
            cycleFilter,
            invoices,
          ),
        )
        .sort((a, b) =>
          sort === 'name'
            ? a.name.localeCompare(b.name)
            : sort === 'status'
              ? a.status.localeCompare(b.status)
              : (b.createdAt || '').localeCompare(a.createdAt || '') ||
                b.id - a.id,
        ),
    [businesses, query, status, planFilter, cycleFilter, sort, invoices],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const visibleInvoices = invoices.filter(
    (i) =>
      (invoiceFilter === 'ALL' || i.status === invoiceFilter) &&
      [
        i.id,
        'PG-' + i.id,
        i.business,
        i.businessEmail,
        i.reference,
        i.plan,
        i.paymentId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(invoiceSearch.trim().toLowerCase()),
  );
  const visibleRequests = requests.filter(
    (r) =>
      (requestFilter === 'ALL' || r.status === requestFilter) &&
      [r.business, r.plan, r.cycle]
        .join(' ')
        .toLowerCase()
        .includes(requestSearch.trim().toLowerCase()),
  );
  const planMix = plans.map((p) => ({
    ...p,
    count: businesses.filter((b) => b.plan === p.name).length,
  }));
  const exportData = () => {
    if (tab === 'Invoices')
      exportCsv(
        'kirayabook-platform-invoices',
        visibleInvoices.map((i) => ({
          Invoice: 'PG-' + i.id,
          Business:
            i.business || businesses.find((b) => b.id === i.businessId)?.name,
          Plan: i.plan,
          Cycle: i.cycle,
          Subscriptions: i.quantity || 1,
          Kind: i.kind || 'FULL',
          Amount: i.amount,
          Status: i.status,
          Provider: i.provider,
          Reference: i.reference,
          Payment: i.paymentId,
          Created: i.createdAt,
          Paid: i.paidAt,
        })),
      );
    else if (tab === 'Plan requests')
      exportCsv(
        'kirayabook-platform-requests',
        visibleRequests.map((r) => ({
          Business: r.business,
          Plan: r.plan,
          Cycle: r.cycle,
          Status: r.status,
          Requested: r.createdAt,
        })),
      );
    else if (tab === 'Plans') exportCsv('kirayabook-platform-plans', plans);
    else
      exportCsv(
        'kirayabook-subscribers',
        filtered.map((b) => ({
          Business: b.name,
          Email: b.email,
          Owner: b.ownerName,
          Plan: b.plan,
          Cycle: b.cycle,
          'Property subscriptions': propertySlots(b.propertySlots),
          Status: statusLabel(b.status),
          Paid: (b.paid ?? subscriberPaid(b, invoices)) ? 'Yes' : 'No',
          'Paid invoices': b.paidInvoices || 0,
          'Lifetime paid (INR)': b.lifetimePaid || 0,
          'Pending invoices': b.pendingInvoices || 0,
          'Trial ends': b.trialEnds,
          'Access ends': b.endsAt,
          Joined: b.createdAt,
        })),
      );
    if (tab === 'Invoices' && !visibleInvoices.length) { toast('Nothing to export', 'No invoices match your current view.', 'info'); return; }
    if (tab === 'Plan requests' && !visibleRequests.length) { toast('Nothing to export', 'No plan requests match your current view.', 'info'); return; }
    if (tab === 'Subscribers' && !filtered.length) { toast('Nothing to export', 'No subscribers match your current view.', 'info'); return; }
    toast('Export ready', 'Your current view has been downloaded.');
  };
  const businessRow = (b: AdminBusiness, compact = false) => (
    <tr key={b.id}>
      <td>
        <button className="sa-business" onClick={() => openBusiness(b)}>
          <Avatar
            name={b.name}
            color={
              b.status === 'ACTIVE'
                ? 'green'
                : b.status === 'TRIAL'
                  ? 'purple'
                  : 'blue'
            }
          />
          <span>
            <strong>{b.name}</strong>
            {b.ownerName && <small>{b.ownerName}</small>}
            <small>{b.email || b.ownerEmail || 'No email'}</small>
          </span>
        </button>
      </td>
      <td>
        <span className="sa-plan">{b.plan}</span>
        <small className="sa-subtext">{cycleLabel(b.cycle)} · {propertySlots(b.propertySlots)} property subscription{propertySlots(b.propertySlots)===1?'':'s'}</small>
      </td>
      <td>
        <Status status={b.status} />
        <small className="sa-subtext">
          {b.status === 'TRIAL'
            ? daysUntil(b.trialEnds) !== undefined
              ? `${Math.max(0, daysUntil(b.trialEnds)!)} days left`
              : 'Trial active'
            : b.status === 'PAST_DUE'
              ? 'Grace period'
              : b.endsAt
                ? `Until ${shortDate(b.endsAt)}`
                : '—'}
        </small>
        <span className="sa-mobile-payment">
          <PaymentBadge business={b} invoices={invoices} />
        </span>
      </td>
      {!compact && (
        <td className="sa-payment-cell">
          <PaymentBadge business={b} invoices={invoices} />
        </td>
      )}
      <td>
        <div className="sa-actions">
          <button
            className="sa-action"
            onClick={() => openBusiness(b)}
            aria-label={`View ${b.name}`}
            title="View subscriber"
          >
            <Eye size={15} />
            <span>View</span>
          </button>
          <button
            className="sa-action manage"
            onClick={() => openBusiness(b, 'Manage')}
          >
            Manage
          </button>
        </div>
      </td>
    </tr>
  );
  const invoiceRow = (i: SubscriptionInvoice) => (
    <tr key={i.id}>
      <td>
        <button className="sa-invoice-link" onClick={() => openInvoice(i)}>
          PG-{i.id}
        </button>
        <small className="sa-subtext">{shortDate(i.createdAt)}</small>
      </td>
      <td>
        <button
          className="sa-business-name"
          onClick={() => {
            const b = businesses.find((b) => b.id === i.businessId);
            if (b) openBusiness(b);
          }}
        >
          {i.business ||
            businesses.find((b) => b.id === i.businessId)?.name ||
            i.businessId}
        </button>
        <small className="sa-subtext">{i.businessEmail || '—'}</small>
      </td>
      <td>
        {i.plan}
        <small className="sa-subtext">{cycleLabel(i.cycle)} · {i.quantity||1} subscription{(i.quantity||1)===1?'':'s'}{i.kind==='ADDON'?' add-on':i.kind==='LEGACY'?' · legacy':''}</small>
      </td>
      <td className="amount">{money(i.amount)}</td>
      <td>
        <span className="sa-provider">
          {i.provider === 'DEMO'
            ? 'Demo'
            : i.provider === 'RAZORPAY'
              ? 'Razorpay'
              : 'Manual'}
        </span>
      </td>
      <td>
        <Badge
          color={
            i.status === 'PAID'
              ? 'green'
              : i.status === 'PENDING'
                ? 'amber'
                : 'gray'
          }
        >
          {i.status === 'PAID'
            ? 'Paid'
            : i.status === 'PENDING'
              ? 'Pending'
              : i.status}
        </Badge>
      </td>
      <td>
        <div className="sa-actions">
          <button
            className="sa-action"
            onClick={() => openInvoice(i)}
            aria-label={`View invoice PG-${i.id}`}
          >
            <Eye size={15} />
          </button>
          {i.status === 'PENDING' && (
            <button
              className="sa-action manage"
              onClick={() => openInvoice(i, 'paid')}
            >
              Mark paid
            </button>
          )}
        </div>
      </td>
    </tr>
  );
  const table = (rows: AdminBusiness[], compact = false) => (
    <div className="table-wrap">
      <table className="data-table sa-table sa-subscribers-table">
        <thead>
          <tr>
            <th>Business</th>
            <th>Plan</th>
            <th>Status</th>
            {!compact && <th className="sa-payment-cell">Payment</th>}
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>{rows.map((b) => businessRow(b, compact))}</tbody>
      </table>
    </div>
  );

  if (user?.role !== 'SUPER_ADMIN' && !preview)
    return (
      <div className="card">
        <Empty
          icon={<ShieldCheck size={28} />}
          title="Platform admin access required"
          description="This area is only available to SaaS super administrators."
        />
      </div>
    );

  return (
    <div className="sa-page page-enter">
      <div className="page-heading sa-heading">
        <div>
          <div className="eyebrow">
            <span className="live-dot" />
            PLATFORM / SUPER ADMIN
          </div>
          <h1>
            Super admin{' '}
            <span className="sa-heading-badge" aria-hidden="true">
              <ShieldCheck size={15} /> Platform console
            </span>
          </h1>
          <p>
            Know who subscribed, track payments and manage access across
            KirayaBook. Open Subscribers to see every registered business and owner.
          </p>
        </div>
        <div className="page-actions">
          <Button
            variant="secondary"
            loading={loading}
            onClick={() => {
              setLoading(true);
              setError('');
              refresh()
                .catch((e) => setError(errorMessage(e)))
                .finally(() => setLoading(false));
            }}
          >
            <RefreshCw size={16} />
            Refresh
          </Button>
          {tab !== 'Subscribers' && <Button variant="secondary" onClick={openProvision}><Plus size={16} />Add subscriber</Button>}
          <Button onClick={exportData}>
            <ArrowDownToLine size={16} />
            Export
          </Button>
        </div>
      </div>
      {createdCredentials && <section className="sa-credential-banner" aria-label="Subscriber credentials"><div><strong>Subscriber created · {createdCredentials.subscriber.name}</strong><p>Share these credentials securely. The password is shown only here and is not stored as plaintext.</p><div className="sa-credential-values"><span><small>Login email</small><b>{createdCredentials.subscriber.ownerEmail || createdCredentials.subscriber.email}</b></span><span><small>Temporary password</small><input aria-label="Created subscriber password" type={showCredential ? 'text' : 'password'} value={createdCredentials.password} readOnly /></span></div></div><div className="page-actions"><Button variant="secondary" onClick={() => setShowCredential(!showCredential)}>{showCredential ? 'Hide password' : 'Show password'}</Button><Button onClick={async () => { try { await navigator.clipboard.writeText(`Login email: ${createdCredentials.subscriber.ownerEmail || createdCredentials.subscriber.email}\nPassword: ${createdCredentials.password}`); toast('Credentials copied', 'Share them through a secure channel.'); } catch { setShowCredential(true); toast('Copy the credentials manually', undefined, 'info'); } }}><Copy size={15} />Copy credentials</Button><Button variant="ghost" onClick={() => setCreatedCredentials(undefined)}>Dismiss</Button></div></section>}
      {demo && (
        <div className="sa-demo">
          <span className="sa-demo-icon">
            <Sparkles size={17} />
          </span>
          <div>
            <strong>
              Demo admin preview · Changes are stored only in this browser.
              Production admin access requires the SUPER_ADMIN role.
            </strong>
            <small>
              Sample subscribers and payments only. No real money is collected;
              live access requires a configured super-admin account.
            </small>
          </div>
          <Badge color="purple">Demo only</Badge>
        </div>
      )}
      {error && (
        <div className="error-banner">
          {error}{' '}
          <button
            onClick={() => {
              setLoading(true);
              refresh()
                .then(() => setError(''))
                .catch((e) => setError(errorMessage(e)))
                .finally(() => setLoading(false));
            }}
          >
            Retry
          </button>
        </div>
      )}
      <div className="sa-metrics">
        {loading && !businesses.length ? (
          Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="sa-metric-skeleton" />
          ))
        ) : (
          <>
            <Metric
              label="Registered businesses"
              value={String(overview.businesses)}
              detail={`${overview.newBusinesses} joined in 30 days`}
              icon={Building2}
              color="purple"
              onClick={() => changeTab('Subscribers')}
            />
            <Metric
              label="Paid subscribers"
              value={String(overview.paidSubscribers)}
              detail={`${overview.activePaid} active with a paid invoice`}
              icon={Users}
              color="green"
              onClick={() => changeTab('Subscribers', 'PAID')}
            />
            <Metric
              label="Free trials"
              value={String(overview.trials)}
              detail={`${overview.trialsExpiring} ending in 7 days`}
              icon={Sparkles}
              color="blue"
              onClick={() => changeTab('Subscribers', 'TRIAL')}
            />
            <Metric
              label="Monthly recurring revenue"
              value={money(overview.mrr)}
              detail={`ARR ${money(overview.arr)} · paid active/grace only`}
              icon={TrendingUp}
              color="purple"
            />
            <Metric
              label="Pending invoices"
              value={String(overview.pendingInvoices)}
              detail={`${money(overview.pendingAmount)} awaiting confirmation`}
              icon={ReceiptText}
              color="amber"
              onClick={() => {
                changeTab('Invoices', undefined, 'PENDING');
              }}
            />
            <Metric
              label="Collected payments"
              value={money(overview.collected)}
              detail="Paid invoice totals · not pending"
              icon={Wallet}
              color="green"
              onClick={() => {
                changeTab('Invoices', undefined, 'PAID');
              }}
            />
          </>
        )}
      </div>
      <div className="sa-tabs" role="tablist" aria-label="Platform sections">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            aria-controls="sa-panel"
            id={`sa-tab-${key(t)}`}
            tabIndex={tab === t ? 0 : -1}
            className={tab === t ? 'selected' : ''}
            onKeyDown={(e) => {
              const index = tabs.indexOf(t);
              const next =
                e.key === 'ArrowRight'
                  ? (index + 1) % tabs.length
                  : e.key === 'ArrowLeft'
                    ? (index - 1 + tabs.length) % tabs.length
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? tabs.length - 1
                        : -1;
              if (next >= 0) {
                e.preventDefault();
                changeTab(tabs[next]);
                e.currentTarget.parentElement
                  ?.querySelectorAll<HTMLButtonElement>('button')
                  [next]?.focus();
              }
            }}
            onClick={() => changeTab(t)}
          >
            {t === 'Overview' ? (
              <Layers3 size={16} />
            ) : t === 'Subscribers' ? (
              <Users size={16} />
            ) : t === 'Plan requests' ? (
              <BellRing size={16} />
            ) : t === 'Invoices' ? (
              <ReceiptText size={16} />
            ) : (
              <Sparkles size={16} />
            )}
            <span>{t}</span>
            {t === 'Plan requests' && overview.requests > 0 && (
              <b>{overview.requests}</b>
            )}
            {t === 'Invoices' && overview.pendingInvoices > 0 && (
              <b>{overview.pendingInvoices}</b>
            )}
          </button>
        ))}
      </div>

      <div id="sa-panel" role="tabpanel" aria-labelledby={`sa-tab-${key(tab)}`}>
        {tab === 'Overview' && (
          <>
            <div className="sa-overview-grid">
              <section className="card sa-panel">
                <div className="sa-panel-heading">
                  <div>
                    <h2>Subscribers</h2>
                    <p>Registered PG owners and their subscription status.</p>
                  </div>
                  <button
                    className="text-link"
                    onClick={() => changeTab('Subscribers')}
                  >
                    View all <ArrowRight size={15} />
                  </button>
                </div>
                {loading && !businesses.length ? (
                  <Skeleton className="sa-table-skeleton" />
                ) : businesses.length ? (
                  table(
                    [...businesses]
                      .sort(
                        (a, b) =>
                          (b.createdAt || '').localeCompare(
                            a.createdAt || '',
                          ) || b.id - a.id,
                      )
                      .slice(0, 5),
                    true,
                  )
                ) : (
                  <Empty
                    icon={<Building2 size={27} />}
                    title="No subscribers yet"
                    description="Businesses will appear when they register."
                  />
                )}
              </section>
              <section className="card sa-panel sa-attention">
                <div className="sa-panel-heading">
                  <div>
                    <h2>Needs attention</h2>
                    <p>Prioritise what needs your review.</p>
                  </div>
                  <span className="sa-metric-icon amber">
                    <BellRing size={18} />
                  </span>
                </div>
                <button onClick={() => changeTab('Subscribers', 'EXPIRING')}>
                  <span className="sa-attention-icon purple">
                    <CalendarClock size={18} />
                  </span>
                  <span>
                    <strong>Trials ending soon</strong>
                    <small>Ending within the next 7 days</small>
                  </span>
                  <b>{overview.trialsExpiring}</b>
                  <ChevronRight size={17} />
                </button>
                <button onClick={() => changeTab('Subscribers', 'PAST_DUE')}>
                  <span className="sa-attention-icon amber">
                    <Clock3 size={18} />
                  </span>
                  <span>
                    <strong>Past due</strong>
                    <small>Within the access grace period</small>
                  </span>
                  <b>{overview.pastDue}</b>
                  <ChevronRight size={17} />
                </button>
                <button
                  onClick={() => {
                    changeTab('Invoices', undefined, 'PENDING');
                  }}
                >
                  <span className="sa-attention-icon blue">
                    <ReceiptText size={18} />
                  </span>
                  <span>
                    <strong>Pending invoices</strong>
                    <small>Payment not yet confirmed</small>
                  </span>
                  <b>{overview.pendingInvoices}</b>
                  <ChevronRight size={17} />
                </button>
                <button onClick={() => changeTab('Plan requests')}>
                  <span className="sa-attention-icon green">
                    <Sparkles size={18} />
                  </span>
                  <span>
                    <strong>Plan requests</strong>
                    <small>Owner requests waiting for review</small>
                  </span>
                  <b>{overview.requests}</b>
                  <ChevronRight size={17} />
                </button>
              </section>
            </div>
            <div className="sa-overview-bottom">
              <section className="card sa-panel">
                <div className="sa-panel-heading">
                  <div>
                    <h2>Plan distribution</h2>
                    <p>Current plans across all registered businesses.</p>
                  </div>
                  <span className="sa-metric-icon purple">
                    <Layers3 size={18} />
                  </span>
                </div>
                <div className="sa-plan-distribution">
                  {planMix.map((p, i) => (
                    <div key={p.name}>
                      <div>
                        <span>
                          <i
                            style={{ background: colors[i % colors.length] }}
                          />
                          {p.name}
                        </span>
                        <strong>{p.count}</strong>
                      </div>
                      <div className="sa-bar">
                        <span
                          style={{
                            width: `${businesses.length ? (p.count / businesses.length) * 100 : 0}%`,
                            background: colors[i % colors.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              <section className="card sa-panel sa-access">
                <div className="sa-panel-heading">
                  <div>
                    <h2>Access health</h2>
                    <p>Live subscription states; paid history is separate.</p>
                  </div>
                  <ShieldCheck size={21} />
                </div>
                <div>
                  {[
                    {
                      title: 'Active access',
                      value: overview.active,
                      color: 'green',
                    },
                    { title: 'Expired', value: overview.expired, color: 'red' },
                    {
                      title: 'Suspended',
                      value: overview.suspended,
                      color: 'amber',
                    },
                    {
                      title: 'Cancelled',
                      value: overview.cancelled,
                      color: 'gray',
                    },
                  ].map((x) => (
                    <div key={x.title}>
                      <span>
                        <i className={x.color} />
                        {x.title}
                      </span>
                      <strong>{x.value}</strong>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}

        {tab === 'Subscribers' && (
          <section className="card sa-panel">
            <div className="sa-panel-heading">
              <div>
                <h2>
                  Subscribers{' '}
                  <span className="sa-count">{businesses.length}</span>
                </h2>
                <p>
                  Search and inspect every business, owner and subscription. One subscription covers one property. {overview.propertySubscriptions ?? businesses.reduce((sum,b)=>sum+propertySlots(b.propertySlots),0)} property subscriptions across {businesses.length} businesses.
                </p>
              </div>
              <Button onClick={openProvision}><Plus size={15}/>Add subscriber</Button>
              <button
                className="text-link"
                onClick={() => {
                  setQuery('');
                  setStatus('ALL');
                  setPlanFilter('ALL');
                  setCycleFilter('ALL');
                }}
              >
                Reset filters <Filter size={15} />
              </button>
            </div>
            <div className="sa-filters">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search businesses, owners or email..."
              />
              <Select
                aria-label="Subscription status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="ALL">All statuses</option>
                <option value="PAID">Paid subscribers</option>
                <option value="UNPAID">No payment recorded</option>
                <option value="EXPIRING">Trials ending soon</option>
                {subscriberStatuses.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Plan filter"
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
              >
                <option value="ALL">All plans</option>
                {plans.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </Select>
              <Select
                aria-label="Billing cycle filter"
                value={cycleFilter}
                onChange={(e) => setCycleFilter(e.target.value)}
              >
                <option value="ALL">All cycles</option>
                <option value="MONTHLY">Monthly</option>
                <option value="ANNUAL">Annual</option>
              </Select>
              <Select
                aria-label="Sort subscribers"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="recent">Recently added</option>
                <option value="name">Name A–Z</option>
                <option value="status">Status</option>
              </Select>
            </div>
            {loading && !businesses.length ? (
              <Skeleton className="sa-table-skeleton" />
            ) : filtered.length ? (
              <>
                {table(visible)}
                <div className="sa-pagination">
                  <span>
                    Showing {(currentPage - 1) * pageSize + 1}–
                    {Math.min(currentPage * pageSize, filtered.length)} of{' '}
                    {filtered.length} subscribers
                  </span>
                  <div>
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setPage(currentPage - 1)}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <strong>
                      {currentPage} / {pages}
                    </strong>
                    <button
                      disabled={currentPage === pages}
                      onClick={() => setPage(currentPage + 1)}
                      aria-label="Next page"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <Empty
                icon={<Search size={28} />}
                title="No matching subscribers"
                description="Try another name, email, plan or subscription status."
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setQuery('');
                      setStatus('ALL');
                      setPlanFilter('ALL');
                      setCycleFilter('ALL');
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            )}
          </section>
        )}

        {tab === 'Plan requests' && (
          <section className="card sa-panel">
            <div className="sa-panel-heading">
              <div>
                <h2>
                  Plan requests{' '}
                  <span className="sa-count">{requests.length}</span>
                </h2>
                <p>Review owner requests before coordinating a plan change.</p>
              </div>
            </div>
            <div className="sa-inline-note">
              <Info size={17} />
              <span>
                Approval is a review only. It does not activate access or
                confirm a payment.
              </span>
            </div>
            <div className="sa-filters">
              <SearchInput
                value={requestSearch}
                onChange={setRequestSearch}
                placeholder="Search requests..."
              />
              <Select
                aria-label="Request status"
                value={requestFilter}
                onChange={(e) => setRequestFilter(e.target.value)}
              >
                <option value="ALL">All requests</option>
                <option value="REQUESTED">Requested</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </Select>
            </div>
            {visibleRequests.length ? (
              <div className="table-wrap">
                <table className="data-table sa-table">
                  <thead>
                    <tr>
                      <th>Business</th>
                      <th>Requested plan</th>
                      <th>Cycle</th>
                      <th>Status</th>
                      <th>Requested</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRequests.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <button
                            className="sa-business-name"
                            onClick={() => {
                              const b = businesses.find(
                                (b) => b.id === r.businessId,
                              );
                              if (b) openBusiness(b);
                            }}
                          >
                            {r.business}
                          </button>
                        </td>
                        <td>
                          <strong>{r.plan}</strong>
                        </td>
                        <td>{cycleLabel(r.cycle)}</td>
                        <td>
                          <Badge
                            color={
                              r.status === 'APPROVED'
                                ? 'green'
                                : r.status === 'REJECTED'
                                  ? 'red'
                                  : 'amber'
                            }
                          >
                            {r.status === 'REQUESTED'
                              ? 'Requested'
                              : r.status === 'APPROVED'
                                ? 'Approved'
                                : 'Rejected'}
                          </Badge>
                        </td>
                        <td>{shortDate(r.createdAt)}</td>
                        <td>
                          <div className="sa-actions">
                            {r.status === 'REQUESTED' ? (
                              <>
                                <button
                                  className="sa-action manage"
                                  disabled={busy}
                                  onClick={() =>
                                    run(
                                      () =>
                                        adminApi.requestStatus(
                                          r.id,
                                          'APPROVED',
                                        ),
                                      'Request approved',
                                    )
                                  }
                                >
                                  Approve request
                                </button>
                                <button
                                  className="sa-action danger"
                                  disabled={busy}
                                  onClick={() =>
                                    run(
                                      () =>
                                        adminApi.requestStatus(
                                          r.id,
                                          'REJECTED',
                                        ),
                                      'Request rejected',
                                    )
                                  }
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <span className="muted">Reviewed</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                icon={<Sparkles size={28} />}
                title="No plan requests"
                description="Owner plan requests will appear here."
              />
            )}
          </section>
        )}

        {tab === 'Invoices' && (
          <section className="card sa-panel">
            <div className="sa-panel-heading">
              <div>
                <h2>
                  Subscription invoices{' '}
                  <span className="sa-count">{invoices.length}</span>
                </h2>
                <p>Separate pending invoices from verified payments.</p>
              </div>
              <Button variant="secondary" onClick={() => openCreate()}>
                <Plus size={16} />
                Create invoice
              </Button>
            </div>
            <div className="sa-filters">
              <SearchInput
                value={invoiceSearch}
                onChange={setInvoiceSearch}
                placeholder="Search invoice, business or reference..."
              />
              <Select
                aria-label="Invoice status"
                value={invoiceFilter}
                onChange={(e) => setInvoiceFilter(e.target.value)}
              >
                <option value="ALL">All invoices</option>
                <option value="PENDING">Pending</option>
                <option value="PAID">Paid</option>
              </Select>
            </div>
            {visibleInvoices.length ? (
              <div className="table-wrap">
                <table className="data-table sa-table">
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Business</th>
                      <th>Plan</th>
                      <th>Amount</th>
                      <th>Provider</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>{visibleInvoices.map(invoiceRow)}</tbody>
                </table>
              </div>
            ) : (
              <Empty
                icon={<CreditCard size={28} />}
                title="No invoices found"
                description="Invoices appear when a business checks out or you issue one manually."
              />
            )}
          </section>
        )}

        {tab === 'Plans' && (
          <section className="card sa-panel">
            <div className="sa-panel-heading">
              <div>
                <h2>Subscription plans</h2>
                <p>
                  Manage pricing and capacity. Existing paid invoices remain
                  unchanged.
                </p>
              </div>
              <Badge color="purple">INR</Badge>
            </div>
            <div className="table-wrap">
              <table className="data-table sa-table">
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th>Monthly</th>
                    <th>Annual</th>
                    <th>Properties / subscription</th>
                    <th>Beds / property</th>
                    <th>Staff</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((p) => (
                    <tr key={p.name}>
                      <td>
                        <div className="sa-plan-name">
                          <span className="sa-metric-icon purple">
                            <Sparkles size={16} />
                          </span>
                          <strong>{p.name}</strong>
                        </div>
                      </td>
                      <td className="amount">{money(p.monthlyPrice)}</td>
                      <td className="amount">{money(p.annualPrice)}</td>
                      <td>
                        {p.propertyLimit > 100000
                          ? 'Unlimited'
                          : p.propertyLimit}
                      </td>
                      <td>{p.bedLimit > 100000 ? 'Unlimited' : p.bedLimit}</td>
                      <td>
                        {p.staffLimit > 100000 ? 'Unlimited' : p.staffLimit}
                      </td>
                      <td>
                        <button
                          className="sa-action manage"
                          onClick={() => {
                            setPlan(p);
                            setPlanForm(p);
                          }}
                        >
                          <Edit3 size={14} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      {selected && !invoice && !create && !provision && (
        <Modal
          wide
          title={`Manage ${selected.name}`}
          description="Subscriber profile, payment history and platform access controls."
          onClose={() => {
            setSelected(undefined);
            setDetail(undefined);
          }}
        >
          <div className="sa-detail-top">
            <Avatar name={selected.name} size="lg" color="purple" />
            <div>
              <h3>{selected.name}</h3>
              <p>
                {selected.email || 'No business email'} ·{' '}
                {selected.city || 'Location not set'}
                {selected.state ? ', ' + selected.state : ''}
              </p>
            </div>
            <div>
              <Status status={selected.status} />
              <PaymentBadge
                business={detail?.business || selected}
                invoices={invoices}
              />
            </div>
          </div>
          <div className="sa-detail-tabs">
            {detailTabs.map((t) => (
              <button
                key={t}
                className={detailTab === t ? 'selected' : ''}
                aria-pressed={detailTab === t}
                onClick={() => setDetailTab(t)}
              >
                {t === 'Overview' ? (
                  <Building2 size={15} />
                ) : t === 'Billing' ? (
                  <ReceiptText size={15} />
                ) : t === 'Activity' ? (
                  <History size={15} />
                ) : (
                  <ShieldCheck size={15} />
                )}{' '}
                {t}
              </button>
            ))}
          </div>
          <div className="modal-body sa-detail-body">
            {detailError && (
              <div className="error-banner">
                {detailError}{' '}
                <button onClick={() => openBusiness(selected, detailTab)}>
                  Retry
                </button>
              </div>
            )}
            {detailTab === 'Overview' && (
              <>
                {detailLoading ? (
                  <Skeleton className="sa-table-skeleton" />
                ) : (
                  <>
                    <div className="sa-detail-grid">
                      <div>
                        <small>Current plan</small>
                        <strong>
                          {selected.plan}{' '}
                          <span>· {cycleLabel(selected.cycle)}</span>
                        </strong>
                      </div>
                      <div>
                        <small>Registered</small>
                        <strong>{shortDate(selected.createdAt)}</strong>
                      </div>
                      <div>
                        <small>Trial ends</small>
                        <strong>{shortDate(selected.trialEnds)}</strong>
                      </div>
                      <div>
                        <small>Access ends</small>
                        <strong>{shortDate(selected.endsAt)}</strong>
                      </div>
                      <div>
                        <small>Property subscriptions</small><strong>{propertySlots(selected.propertySlots)}</strong>
                      </div>
                      <div>
                        <small>Paid invoices</small>
                        <strong>{detail?.business.paidInvoices || 0}</strong>
                      </div>
                      <div>
                        <small>Lifetime paid</small>
                        <strong>
                          {money(detail?.business.lifetimePaid || 0)}
                        </strong>
                      </div>
                    </div>
                    <div className="sa-owner">
                      <div>
                        <span className="sa-metric-icon purple">
                          <Users size={18} />
                        </span>
                        <div>
                          <strong>
                            {selected.ownerName || 'Owner not available'}
                          </strong>
                          <small>
                            {selected.ownerEmail ||
                              selected.email ||
                              'No owner email'}
                          </small>
                        </div>
                      </div>
                      {selected.phone && (
                        <span>
                          <Phone size={15} />
                          {selected.phone}
                        </span>
                      )}
                    </div>
                    {detail?.business.usage && (
                      <div className="sa-usage">
                        <h4>Current usage</h4>
                        <div>
                          {[
                            {
                              label: 'Properties',
                              value: detail.business.usage.properties,
                              limit: propertySlots(selected.propertySlots),
                            },
                            {
                              label: 'Beds (total)',
                              value: detail.business.usage.beds,
                              limit: (plans.find((p) => p.name === selected.plan)?.bedLimit||0)*propertySlots(selected.propertySlots),
                            },
                            {
                              label: 'Staff',
                              value: detail.business.usage.staff,
                              limit: plans.find((p) => p.name === selected.plan)
                                ?.staffLimit,
                            },
                          ].map((x) => (
                            <div key={x.label}>
                              <span>{x.label}</span>
                              <strong>
                                {x.value} /{' '}
                                {x.limit && x.limit < 100000
                                  ? x.limit
                                  : 'Unlimited'}
                              </strong>
                              <div className="sa-bar">
                                <span
                                  style={{
                                    width: `${x.limit && x.limit < 100000 ? Math.min(100, (x.value / x.limit) * 100) : 10}%`,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="sa-inline-note">
                      <Info size={17} />
                      <span>
                        Paid customer means at least one positive invoice is
                        marked paid. A free trial or complimentary access is not
                        a paid subscription.
                      </span>
                    </div>
                  </>
                )}
              </>
            )}
            {detailTab === 'Billing' && (
              <>
                <div className="sa-panel-heading">
                  <div>
                    <h3>Billing history</h3>
                    <p>
                      Invoice status and payment references for this business.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => openCreate(selected)}
                  >
                    <Plus size={15} />
                    Create invoice
                  </Button>
                </div>
                {detailLoading ? (
                  <Skeleton className="sa-table-skeleton" />
                ) : detail?.invoices.length ? (
                  <div className="table-wrap">
                    <table className="data-table sa-table">
                      <thead>
                        <tr>
                          <th>Invoice</th>
                          <th>Plan</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.invoices.map((i) => (
                          <tr key={i.id}>
                            <td>
                              <button
                                className="sa-invoice-link"
                                onClick={() => openInvoice(i)}
                              >
                                PG-{i.id}
                              </button>
                              <small className="sa-subtext">
                                {shortDate(i.createdAt)}
                              </small>
                            </td>
                            <td>
                              {i.plan}
                              <small className="sa-subtext">
                                {cycleLabel(i.cycle)} · {i.quantity||1} subscription{(i.quantity||1)===1?'':'s'}{i.kind==='ADDON'?' add-on':i.kind==='LEGACY'?' · legacy':''}
                              </small>
                            </td>
                            <td className="amount">{money(i.amount)}</td>
                            <td>
                              <Badge
                                color={i.status === 'PAID' ? 'green' : 'amber'}
                              >
                                {i.status === 'PAID' ? 'Paid' : 'Pending'}
                              </Badge>
                            </td>
                            <td>
                              {i.status === 'PENDING' ? (
                                <button
                                  className="sa-action manage"
                                  onClick={() => openInvoice(i, 'paid')}
                                >
                                  Mark paid
                                </button>
                              ) : (
                                <button
                                  className="sa-action"
                                  onClick={() => openInvoice(i)}
                                >
                                  View
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    icon={<ReceiptText size={27} />}
                    title="No invoices for this business"
                    description="Create a manual invoice or wait for the owner to check out."
                  />
                )}
              </>
            )}
            {detailTab === 'Activity' && (
              <>
                <div className="sa-panel-heading">
                  <div>
                    <h3>Subscription activity</h3>
                    <p>
                      Account, payment and access changes in chronological
                      order.
                    </p>
                  </div>
                  <History size={20} />
                </div>
                {detailLoading ? (
                  <Skeleton className="sa-table-skeleton" />
                ) : detail?.activities.length ? (
                  <div className="sa-timeline">
                    {detail.activities.map((a, i) => (
                      <div key={a.id || i}>
                        <span>
                          <History size={15} />
                        </span>
                        <div>
                          <strong>
                            {a.type
                              .replaceAll('_', ' ')
                              .toLowerCase()
                              .replace(/^./, (c) => c.toUpperCase())}
                          </strong>
                          <small>
                            {a.actor || 'System'} · {dateTime(a.createdAt)}
                          </small>
                          <p>{a.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    icon={<History size={27} />}
                    title="No activity yet"
                    description="Subscription and platform actions will appear here."
                  />
                )}
              </>
            )}
            {detailTab === 'Manage' && (
              <>
                <form className="sa-manage-section" onSubmit={e=>{e.preventDefault();run(async()=>{if(preview)setUser(await auth.demoAdmin());return adminApi.resetOwnerPassword(selected.id,ownerPassword);},'Owner password reset',()=>setOwnerPassword(''));}}><h3 className="sa-form-title">Reset owner password</h3><Field label="New owner password" required hint="Share the new password securely. It is never displayed in activity or stored as plaintext."><Input type="password" minLength={8} maxLength={128} required value={ownerPassword} onChange={e=>setOwnerPassword(e.target.value)}/></Field><Button type="submit" variant="secondary" loading={busy}>Reset owner password</Button></form>
                <div className="sa-inline-note">
                  <Info size={17} />
                  <span>
                    Complimentary access is not a paid subscription and does not
                    create an invoice. For real payments, create an invoice and
                    mark it paid only after verification.
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(
                      () =>
                        adminApi.activate(
                          selected.id,
                          formPlan,
                          formCycle,
                          days,
                          reason,
                          manageSlots,
                        ),
                      'Access granted',
                    );
                  }}
                >
                  <h3 className="sa-form-title">Grant complimentary access</h3>
                  <div className="form-grid">
                    <Field label="Plan">
                      <Select
                        value={formPlan}
                        onChange={(e) => setFormPlan(e.target.value)}
                      >
                        {plans.map((p) => (
                          <option key={p.name}>{p.name}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Billing cycle">
                      <Select
                        value={formCycle}
                        onChange={(e) => {
                          setFormCycle(e.target.value);
                          setDays(e.target.value === 'ANNUAL' ? 365 : 30);
                        }}
                      >
                        <option value="MONTHLY">Monthly</option>
                        <option value="ANNUAL">Annual</option>
                      </Select>
                    </Field>
                    <Field label="Property subscriptions" hint="1 = 1 active property; changing this grants access explicitly."><Input type="number" min="1" required value={manageSlots} onChange={e=>setManageSlots(Number(e.target.value))}/></Field>
                    <Field label="Access days">
                      <Input
                        type="number"
                        min="1"
                        max="3660"
                        required
                        value={days}
                        onChange={(e) => setDays(Number(e.target.value))}
                      />
                    </Field>
                    <Field label="Reason (optional)">
                      <Input
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Agreed exception or support context"
                      />
                    </Field>
                  </div>
                  <Button type="submit" loading={busy}>
                    <ShieldCheck size={15} />
                    Activate plan
                  </Button>
                </form>
                {['TRIAL', 'EXPIRED'].includes(selected.status) &&
                  !selected.paid && (
                    <form
                      className="sa-manage-section"
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(
                          () =>
                            adminApi.extendTrial(
                              selected.id,
                              trialDays,
                              trialReason,
                            ),
                          'Trial extended',
                        );
                      }}
                    >
                      <h3 className="sa-form-title">Extend free trial</h3>
                      <div className="form-grid">
                        <Field label="Trial extension days">
                          <Input
                            type="number"
                            min="1"
                            max="90"
                            required
                            value={trialDays}
                            onChange={(e) =>
                              setTrialDays(Number(e.target.value))
                            }
                          />
                        </Field>
                        <Field label="Trial extension reason" required>
                          <Input
                            required
                            value={trialReason}
                            onChange={(e) => setTrialReason(e.target.value)}
                            placeholder="Reason for extension"
                          />
                        </Field>
                      </div>
                      <Button type="submit" variant="secondary" loading={busy}>
                        <CalendarClock size={15} />
                        Extend trial
                      </Button>
                    </form>
                  )}
                <div className="sa-manage-section sa-danger-zone">
                  <div>
                    <h3>
                      {selected.status === 'SUSPENDED'
                        ? 'Resume access'
                        : 'Suspend access'}
                    </h3>
                    <p>
                      {selected.status === 'SUSPENDED'
                        ? 'Restore the prior access state without adding paid days.'
                        : 'Immediately block workspace access for this business.'}
                    </p>
                  </div>
                  {selected.status === 'SUSPENDED' ? (
                    <Button
                      variant="secondary"
                      loading={busy}
                      onClick={() =>
                        run(
                          () => adminApi.suspend(selected.id, false),
                          'Business resumed',
                        )
                      }
                    >
                      Resume access
                    </Button>
                  ) : (
                    <Button
                      variant="danger"
                      onClick={() => setConfirmSuspend(!confirmSuspend)}
                    >
                      Suspend access
                    </Button>
                  )}
                </div>
                {confirmSuspend && (
                  <div className="sa-confirm">
                    <p>
                      Are you sure? This blocks access immediately. You can
                      resume it later.
                    </p>
                    <div>
                      <Button
                        variant="secondary"
                        onClick={() => setConfirmSuspend(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="danger"
                        loading={busy}
                        onClick={() =>
                          run(
                            () => adminApi.suspend(selected.id, true, reason),
                            'Business suspended',
                            () => setConfirmSuspend(false),
                          )
                        }
                      >
                        Confirm suspension
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="modal-footer">
            <Button
              variant="secondary"
              onClick={() => {
                setSelected(undefined);
                setDetail(undefined);
              }}
            >
              Close
            </Button>
          </div>
        </Modal>
      )}

      {invoice && (
        <Modal
          title={
            invoiceMode === 'paid'
              ? `Mark PG-${invoice.id} paid`
              : `Invoice PG-${invoice.id}`
          }
          description={
            invoiceMode === 'paid'
              ? 'Only confirm after verifying the payment reference with your bank or provider.'
              : 'Invoice and payment verification details.'
          }
          onClose={() => setInvoice(undefined)}
        >
          <div className="modal-body">
            <div className="sa-detail-grid">
              <div>
                <small>Business</small>
                <strong>
                  {invoice.business ||
                    businesses.find((b) => b.id === invoice.businessId)?.name ||
                    '—'}
                </strong>
              </div>
              <div>
                <small>Amount</small>
                <strong>{money(invoice.amount)}</strong>
              </div>
              <div>
                <small>Plan</small>
                <strong>
                  {invoice.plan} · {cycleLabel(invoice.cycle)}
                </strong>
              </div>
              <div><small>Property subscriptions</small><strong>{invoice.quantity||1}{invoice.kind==='ADDON'?' add-on':invoice.kind==='LEGACY'?' · legacy':''}</strong></div>
              <div>
                <small>Provider</small>
                <strong>{invoice.provider}</strong>
              </div>
              <div>
                <small>Status</small>
                <strong>
                  {invoice.status === 'PAID' ? 'Paid' : 'Pending'}
                </strong>
              </div>
              <div>
                <small>Paid at</small>
                <strong>{shortDate(invoice.paidAt)}</strong>
              </div>
            </div>
            {invoice.kind==='LEGACY'&&<div className="sa-inline-note"><Info size={17}/><span>Historical invoice from before per-property billing. Pending legacy invoices for multi-property businesses must be replaced with a new quantity-based invoice.</span></div>}
            {invoiceMode === 'view' ? (
              <>
                <div className="sa-invoice-data">
                  <span>
                    Payment reference<strong>{invoice.reference || '—'}</strong>
                  </span>
                  <span>
                    Provider payment ID
                    <strong>{invoice.paymentId || '—'}</strong>
                  </span>
                  <span>
                    Provider order ID<strong>{invoice.orderId || '—'}</strong>
                  </span>
                  <span>
                    Notes<strong>{invoice.notes || '—'}</strong>
                  </span>
                </div>
                {demo && (
                  <div className="sa-inline-note">
                    <Info size={17} />
                    <span>
                      Sample invoice data only. No real money was collected.
                    </span>
                  </div>
                )}
              </>
            ) : (
              <form
                id="sa-mark-paid"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    () => adminApi.markPaid(invoice.id, reference, notes),
                    'Payment confirmed',
                    () => setInvoice(undefined),
                  );
                }}
              >
                <Field label="Payment reference" required>
                  <Input
                    required
                    maxLength={120}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Bank UTR / provider payment ID"
                  />
                </Field>
                <Field label="Notes (optional)">
                  <textarea
                    className="input"
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Verification details for the platform team"
                  />
                </Field>
              </form>
            )}
          </div>
          <div className="modal-footer">
            <Button variant="secondary" onClick={() => setInvoice(undefined)}>
              Close
            </Button>
            {invoiceMode === 'paid' && (
              <Button type="submit" form="sa-mark-paid" loading={busy}>
                <Check size={15} />
                Confirm payment
              </Button>
            )}
          </div>
        </Modal>
      )}

      {create && (
        <Modal
          title="Create manual invoice"
          description="Issue a pending invoice. It does not collect money, activate access or send an email."
          onClose={() => setCreate(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () =>
                  adminApi.createInvoice(
                    Number(createBusiness),
                    createPlan,
                    createCycle,
                    createAdditional,
                  ),
                'Invoice created',
                () => setCreate(false),
              );
            }}
          >
            <div className="modal-body">
              <Field label="Business" required>
                <Select
                  aria-label="Business"
                  required
                  value={createBusiness}
                  onChange={(e) => setCreateBusiness(e.target.value)}
                >
                  <option value="">Select a business</option>
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Invoice plan">
                <Select
                  aria-label="Invoice plan"
                  value={createPlan}
                  onChange={(e) => setCreatePlan(e.target.value)}
                >
                  {plans.map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Invoice cycle">
                <Select
                  aria-label="Invoice cycle"
                  value={createCycle}
                  onChange={(e) => setCreateCycle(e.target.value)}
                >
                  <option value="MONTHLY">Monthly</option>
                  <option value="ANNUAL">Annual</option>
                </Select>
              </Field>
              <Field label="Additional property subscriptions" hint="0 = full invoice for current subscriptions; positive = add-on. Paid active add-ons are prorated."><Input type="number" min="0" max="2147483647" value={createAdditional} onChange={e=>setCreateAdditional(Number(e.target.value))}/></Field>
              <div className="sa-inline-note">
                <IndianRupee size={17} />
                <span>
                  Amount:{' '}
                  {money(
                    (()=>{const b=businesses.find(x=>String(x.id)===createBusiness);const p=plans.find(x=>x.name===createPlan);if(!b||!p)return 0;return propertyQuote({plan:b.plan,cycle:b.cycle,status:b.status,billingMode:b.billingMode,endsAt:b.endsAt,propertySlots:b.propertySlots},createCycle==='ANNUAL'?p.annualPrice:p.monthlyPrice,createPlan,createCycle,Number.isInteger(createAdditional)&&createAdditional>=0&&createAdditional<=2147483647-propertySlots(b.propertySlots)?createAdditional:0).amount;})(),
                  )}
                </span>
              </div>
            </div>
            <div className="modal-footer">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCreate(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Create invoice
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {provision&&<SubscriberForm plans={plans} onClose={()=>setProvision(false)} onSaved={provisioned}/>}
      {plan && (
        <Modal
          title={`Edit ${plan.name} plan`}
          description="Prices and limits apply to new subscriptions and usage checks."
          onClose={() => setPlan(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => adminApi.updatePlan(plan.name, planForm),
                'Plan updated',
                () => setPlan(undefined),
              );
            }}
          >
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Monthly price (INR)">
                  <Input
                    type="number"
                    min="0"
                    required
                    value={planForm.monthlyPrice ?? 0}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        monthlyPrice: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="Annual price (INR)">
                  <Input
                    type="number"
                    min="0"
                    required
                    value={planForm.annualPrice ?? 0}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        annualPrice: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="Property limit" hint="Fixed: each subscription covers exactly one property."><Input type="number" value={1} readOnly disabled/></Field>
                <Field label="Bed limit">
                  <Input
                    type="number"
                    min="1"
                    required
                    value={planForm.bedLimit ?? 1}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        bedLimit: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="Staff limit">
                  <Input
                    type="number"
                    min="1"
                    required
                    value={planForm.staffLimit ?? 1}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        staffLimit: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="Storage (MB)">
                  <Input
                    type="number"
                    min="1"
                    required
                    value={planForm.storageMb ?? 1024}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        storageMb: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <label className="sa-plan-checkbox">
                  <input
                    type="checkbox"
                    checked={!!planForm.reporting}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, reporting: e.target.checked })
                    }
                  />
                  Reporting included
                </label>
                <label className="sa-plan-checkbox">
                  <input
                    type="checkbox"
                    checked={!!planForm.integrations}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        integrations: e.target.checked,
                      })
                    }
                  />
                  Integrations included
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPlan(undefined)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Save plan
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

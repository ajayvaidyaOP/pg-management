import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  Clock3,
  Columns3,
  Download,
  Filter,
  List,
  MessageSquareText,
  Plus,
  Sparkles,
  Target,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { crmApi, roomApi } from '../lib/api';
import { useApp } from '../lib/context';
import type { Booking, CrmAssignee, CrmOverview, Followup, Lead, LeadStage } from '../lib/crmTypes';
import { leadStages } from '../lib/crmTypes';
import { crmOverview, followupBucket } from '../lib/crmAnalytics';
import type { Room } from '../lib/types';
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Field,
  IconButton,
  Input,
  Modal,
  SearchInput,
  Select,
  Skeleton,
} from '../components/ui';
import { dateTime, errorMessage, exportCsv, money, shortDate, today, whatsappUrl } from '../lib/utils';

const pipeline: LeadStage[] = [
  'New Enquiry',
  'Contacted',
  'Visit Scheduled',
  'Visited',
  'Interested',
  'Booking Confirmed',
];
const sources = [
  'Manual',
  'Walk-in',
  'Website',
  'Google',
  'Facebook',
  'Instagram',
  'Referral',
  'WhatsApp',
  'Justdial',
  'Other',
];
const emptyLead: Partial<Lead> = { status: 'New Enquiry', priority: 'Medium', source: 'Manual' };
const dateInput = (value: string) => {
  const d = new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const part = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
};
const toIso = (value: string) =>
  new Date(`${value.length === 16 ? value + ':00' : value}+05:30`).toISOString();
const sortLeads = (leads: Lead[]) => [...leads].sort((a, b) => (b.id || 0) - (a.id || 0));
const eligible = (assignees: CrmAssignee[], propertyId?: number) =>
  assignees.filter(
    (a) => !propertyId || ['OWNER', 'BUSINESS_ADMIN'].includes(a.role) || a.propertyIds?.includes(propertyId)
  );

export function Enquiries() {
  const { property, properties, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [overview, setOverview] = useState<CrmOverview>();
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'pipeline' | 'list' | 'followups' | 'overview'>('pipeline');
  const [filter, setFilter] = useState('All');
  const [owner, setOwner] = useState('All');
  const [source, setSource] = useState('All');
  const [priority, setPriority] = useState('All');
  const [followFilter, setFollowFilter] = useState('All');
  const [showClosed, setShowClosed] = useState(false);
  const [form, setForm] = useState(false);
  const [editing, setEditing] = useState<Lead>();
  const [data, setData] = useState<Partial<Lead>>(emptyLead);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<Lead>();
  const [detailTab, setDetailTab] = useState('Activity');
  const [booking, setBooking] = useState<Lead>();
  const [conversion, setConversion] = useState<{ lead: Lead; booking: Booking }>();
  const [lostLead, setLostLead] = useState<Lead>();
  const [lostReason, setLostReason] = useState('');
  const [editFollowup, setEditFollowup] = useState<{ followup: Followup; returnLead?: number }>();
  const [cancelTarget, setCancelTarget] = useState<{ booking: Booking; returnLead?: number }>();
  const [error, setError] = useState('');
  const [assignees, setAssignees] = useState<CrmAssignee[]>([]);
  const [dragged, setDragged] = useState<number>();
  const [dragTarget, setDragTarget] = useState<LeadStage>();
  const refresh = async () => {
    const [l, f, o] = await Promise.all([
      crmApi.leads(),
      crmApi.followups(),
      crmApi.overview(property || undefined),
    ]);
    setLeads(l);
    setFollowups(f);
    setOverview(o);
  };
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setOverview(undefined);
    Promise.all([crmApi.leads(), crmApi.followups(), crmApi.overview(property || undefined)])
      .then(([l, f, o]) => {
        if (active) {
          setLeads(l);
          setFollowups(f);
          setOverview(o);
        }
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [property]);
  useEffect(() => {
    crmApi
      .assignees()
      .then(setAssignees)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (params.get('view') === 'followups') {
      setView('followups');
      setFollowFilter('All');
    }
  }, [params]);
  useEffect(() => {
    const target = params.get('lead');
    if (target && leads.length) {
      const lead = leads.find((l) => l.id === Number(target));
      if (lead && selected?.id !== lead.id) {
        crmApi
          .lead(lead.id)
          .then(setSelected)
          .catch((e) => toast('Unable to open enquiry', errorMessage(e), 'error'));
      }
    }
  }, [params, leads]);
  const scoped = useMemo(
    () => leads.filter((l) => !property || String(l.propertyId) === property),
    [leads, property]
  );
  const scopedFollowups = useMemo(
    () => followups.filter((f) => !property || String(f.propertyId) === property),
    [followups, property]
  );
  const filtered = useMemo(
    () =>
      sortLeads(
        scoped.filter(
          (l) =>
            (filter === 'All' ||
              (filter === 'Active' ? !['Converted', 'Lost'].includes(l.status) : l.status === filter)) &&
            (owner === 'All' ||
              (owner === 'Unassigned' ? !l.assignedUserId : String(l.assignedUserId) === owner)) &&
            (source === 'All' || (l.source || 'Manual') === source) &&
            (priority === 'All' || (l.priority || 'Medium') === priority) &&
            `${l.name} ${l.phone} ${l.email || ''} ${l.property || ''} ${l.assignee || ''} ${l.source || ''}`
              .toLowerCase()
              .includes(query.trim().toLowerCase())
        )
      ),
    [scoped, filter, owner, source, priority, query]
  );
  const visibleFollowups = scopedFollowups.filter(
    (f) =>
      (followFilter === 'All' || followupBucket(f.dueAt) === followFilter.toLowerCase()) &&
      (owner === 'All' ||
        (owner === 'Unassigned' ? !f.assignedUserId : String(f.assignedUserId) === owner)) &&
      `${f.leadName || ''} ${f.property || ''} ${f.note || ''} ${f.assignee || ''}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const stats = overview || crmOverview(scoped, scopedFollowups, [], []);
  const visibleStages = showClosed
    ? ([...pipeline, 'Converted', 'Lost'] as LeadStage[])
    : filter === 'Converted' || filter === 'Lost'
      ? ([filter] as LeadStage[])
      : pipeline;
  const open = (lead?: Lead) => {
    setEditing(lead);
    setData(
      lead
        ? { ...lead, budget: lead.budget ?? lead.amount }
        : { ...emptyLead, propertyId: property ? Number(property) : undefined }
    );
    setForm(true);
  };
  const closeDetail = () => {
    setSelected(undefined);
    if (params.get('lead')) {
      const next = new URLSearchParams(params);
      next.delete('lead');
      setParams(next, { replace: true });
    }
  };
  const changeView = (v: 'pipeline' | 'list' | 'followups' | 'overview') => {
    setView(v);
    if (params.get('view')) {
      const next = new URLSearchParams(params);
      next.delete('view');
      setParams(next, { replace: true });
    }
  };
  const select = async (lead: Lead, tab = 'Activity') => {
    try {
      setDetailTab(tab);
      setSelected(await crmApi.lead(lead.id));
    } catch (e) {
      toast('Unable to open enquiry', errorMessage(e), 'error');
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) await crmApi.update(editing.id, data);
      else await crmApi.create(data);
      await refresh();
      setForm(false);
      toast(editing ? 'Enquiry updated' : 'Enquiry added', 'The lead is now in your CRM pipeline.');
    } catch (e) {
      toast('Unable to save enquiry', errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };
  const complete = async (id: number) => {
    try {
      await crmApi.complete(id);
      await refresh();
      if (selected) setSelected(await crmApi.lead(selected.id));
      toast('Follow-up completed');
    } catch (e) {
      toast('Unable to complete follow-up', errorMessage(e), 'error');
    }
  };
  const cancelFollowup = async (id: number) => {
    try {
      await crmApi.cancelFollowup(id);
      await refresh();
      if (selected) setSelected(await crmApi.lead(selected.id));
      toast('Follow-up cancelled');
    } catch (e) {
      toast('Unable to cancel follow-up', errorMessage(e), 'error');
    }
  };
  const stage = async (lead: Lead, status: LeadStage, reason?: string) => {
    if (status === lead.status && !(status === 'Lost' && reason !== lead.lostReason)) return;
    if (status === 'Booking Confirmed') {
      setBooking(lead);
      return;
    }
    if (status === 'Lost' && !reason) {
      setLostLead(lead);
      setLostReason('');
      return;
    }
    try {
      await crmApi.stage(lead.id, status, reason);
      await refresh();
      if (selected?.id === lead.id) setSelected(await crmApi.lead(lead.id));
      toast('Stage updated');
      if (reason) setLostLead(undefined);
    } catch (e) {
      toast('Unable to update stage', errorMessage(e), 'error');
    }
  };
  const reopenFollowup = async (id: number) => {
    setDetailTab('Follow-ups');
    try {
      setSelected(await crmApi.lead(id));
    } catch (e) {
      toast('Unable to open enquiry', errorMessage(e), 'error');
    }
  };
  const reopenBooking = async (id: number) => {
    setDetailTab('Bookings');
    try {
      setSelected(await crmApi.lead(id));
    } catch (e) {
      toast('Unable to open enquiry', errorMessage(e), 'error');
    }
  };
  const exportLeads = () => {
    if (!filtered.length) return;
    exportCsv(
      'kirayabook-enquiries',
      filtered.map((l) => ({
        Name: l.name,
        Mobile: l.phone,
        Email: l.email || '',
        Property: l.property || '',
        Stage: l.status,
        Source: l.source || 'Manual',
        Priority: l.priority || 'Medium',
        Owner: l.assignee || 'Unassigned',
        Budget: l.budget ?? l.amount ?? 0,
        'Next follow-up': l.nextFollowUp?.dueAt || '',
        'Lost reason': l.lostReason || '',
      }))
    );
    toast('Enquiries exported');
  };
  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PROPERTY OPERATIONS · CRM</div>
          <h1>Enquiries</h1>
          <p>Turn interested visitors into happy residents.</p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" onClick={exportLeads} disabled={!filtered.length}>
            <Download size={16} />
            Export
          </Button>
          <Button onClick={() => open()}>
            <Plus size={17} />
            Add enquiry
          </Button>
        </div>
      </div>
      <div className="crm-stats">
        <div className="card">
          <span className="kpi-icon purple">
            <Users size={18} />
          </span>
          <div>
            <small>Total enquiries</small>
            <strong>{stats.total}</strong>
          </div>
        </div>
        <div className="card">
          <span className="kpi-icon blue">
            <Target size={18} />
          </span>
          <div>
            <small>Active leads</small>
            <strong>{stats.active}</strong>
          </div>
        </div>
        <div className="card">
          <span className="kpi-icon green">
            <CheckCircle2 size={18} />
          </span>
          <div>
            <small>Converted · {stats.conversionRate}%</small>
            <strong>{stats.converted}</strong>
          </div>
        </div>
        <button
          className="card crm-stat-action"
          onClick={() => {
            changeView('followups');
            setFollowFilter('Overdue');
          }}
        >
          <span className="kpi-icon orange">
            <Clock3 size={18} />
          </span>
          <div>
            <small>Overdue follow-ups</small>
            <strong>{stats.overdue}</strong>
          </div>
          <ArrowRight size={17} />
        </button>
      </div>
      <div className="crm-toolbar">
        <div className="filter-tabs">
          <button className={view === 'pipeline' ? 'selected' : ''} aria-pressed={view === 'pipeline'} onClick={() => changeView('pipeline')}>
            <Columns3 size={15} />
            Pipeline
          </button>
          <button className={view === 'list' ? 'selected' : ''} aria-pressed={view === 'list'} onClick={() => changeView('list')}>
            <List size={15} />
            List
          </button>
          <button className={view === 'followups' ? 'selected' : ''} aria-pressed={view === 'followups'} onClick={() => changeView('followups')}>
            <CalendarClock size={15} />
            Follow-ups {scopedFollowups.length > 0 && <span>{scopedFollowups.length}</span>}
          </button>
          <button className={view === 'overview' ? 'selected' : ''} aria-pressed={view === 'overview'} onClick={() => changeView('overview')}>
            <ChartNoAxesCombined size={15} />
            Overview
          </button>
        </div>
        <div className="toolbar-right">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder={view === 'followups' ? 'Search follow-ups...' : 'Search enquiries...'}
          />
          {view !== 'overview' && (
            <div className="select-wrap">
              <select
                className="input"
                aria-label="Filter by owner"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
              >
                <option value="All">All owners</option>
                <option value="Unassigned">Unassigned</option>
                {eligible(assignees, property ? Number(property) : undefined).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <Filter size={15} />
            </div>
          )}
        </div>
      </div>
      {view !== 'overview' && view !== 'followups' && (
        <div className="crm-filters">
          <div className="select-wrap">
            <select
              className="input"
              aria-label="Filter by stage"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="All">All stages</option>
              <option value="Active">Active leads</option>
              {leadStages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Filter size={15} />
          </div>
          <div className="select-wrap">
            <select
              className="input"
              aria-label="Filter by source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="All">All sources</option>
              {Array.from(new Set([...sources, ...scoped.map((l) => l.source || 'Manual')])).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Filter size={15} />
          </div>
          <div className="select-wrap">
            <select
              className="input"
              aria-label="Filter by priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="All">All priorities</option>
              {['High', 'Medium', 'Low'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Filter size={15} />
          </div>
          <button
            className={`crm-closed-toggle ${showClosed ? 'selected' : ''}`}
            aria-pressed={showClosed}
            onClick={() => {
              setShowClosed(!showClosed);
              if (filter === 'Converted' || filter === 'Lost') setFilter('All');
            }}
          >
            {showClosed ? 'Hide closed stages' : 'Show closed stages'}
          </button>
        </div>
      )}
      {error && (
        <div className="error-banner">
          {error}{' '}
          <button
            onClick={() => {
              setError('');
              setLoading(true);
              refresh()
                .catch((e) => setError(errorMessage(e)))
                .finally(() => setLoading(false));
            }}
          >
            Retry
          </button>
        </div>
      )}
      {loading ? (
        <div className="crm-board">
          {pipeline.map((s) => (
            <div className="card" key={s}>
              <Skeleton className="h-40" />
            </div>
          ))}
        </div>
      ) : view === 'overview' ? (
        <CrmOverviewPanel
          data={stats}
          leads={scoped}
          onLead={select}
          onFollowups={() => {
            changeView('followups');
            setFollowFilter('All');
          }}
        />
      ) : view === 'pipeline' ? (
        <>
          <div
            className="crm-board"
            style={
              visibleStages.length !== 6
                ? { gridTemplateColumns: `repeat(${visibleStages.length},minmax(160px,1fr))` }
                : undefined
            }
          >
            {visibleStages.map((stageName) => (
              <section
                key={stageName}
                className={`crm-column ${dragTarget === stageName ? 'crm-drop-target' : ''}`}
                onDragOver={(e) => {
                  if (dragged) {
                    e.preventDefault();
                    setDragTarget(stageName);
                  }
                }}
                onDragLeave={(e) => {
                  if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
                    setDragTarget(undefined);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragTarget(undefined);
                  setDragged(undefined);
                  const id = Number(e.dataTransfer.getData('text/plain'));
                  const lead = leads.find((l) => l.id === id);
                  if (lead && lead.status !== stageName) void stage(lead, stageName);
                }}
              >
                <div className="crm-column-heading">
                  <span>
                    <i className={`stage-dot stage-${pipeline.indexOf(stageName)}`} />
                    {stageName}
                  </span>
                  <b>{filtered.filter((l) => l.status === stageName).length}</b>
                </div>
                {filtered
                  .filter((l) => l.status === stageName)
                  .map((l) => (
                    <LeadCard key={l.id} lead={l} onClick={() => select(l)} onDrag={setDragged} />
                  ))}
                {!filtered.some((l) => l.status === stageName) && (
                  <div className="crm-column-empty">
                    {stageName === 'Booking Confirmed' ? 'Reserve a bed to move a lead here' : 'No enquiries'}
                  </div>
                )}
              </section>
            ))}
          </div>
          <div className="crm-board-hint">
            <Sparkles size={14} />
            <span className="crm-desktop-hint">
              Drag a lead to change stage, or open it to manage the full history.
            </span>
            <span className="crm-mobile-hint">Swipe to see all stages; open a lead to change its stage.</span>
          </div>
        </>
      ) : view === 'list' ? (
        <div className="card module-table">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Property</th>
                  <th>Stage</th>
                  <th>Source / priority</th>
                  <th>Owner</th>
                  <th>Next follow-up</th>
                  <th>Budget</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <button className="table-person crm-table-link" onClick={() => select(l)}>
                        <Avatar name={l.name} />
                        <span>
                          <strong>{l.name}</strong>
                          <small>{l.phone}</small>
                        </span>
                      </button>
                    </td>
                    <td>{l.property || 'All properties'}</td>
                    <td>
                      <Badge>{l.status}</Badge>
                    </td>
                    <td>
                      {l.source || 'Manual'}
                      <small className="table-sub">{l.priority || 'Medium'} priority</small>
                    </td>
                    <td>{l.assignee || 'Unassigned'}</td>
                    <td>
                      {l.nextFollowUp ? (
                        <>
                          <span
                            className={
                              followupBucket(l.nextFollowUp.dueAt) === 'overdue' ? 'crm-overdue' : ''
                            }
                          >
                            {dateTime(l.nextFollowUp.dueAt)}
                          </span>
                          <small className="table-sub">{l.nextFollowUp.note || 'Follow up'}</small>
                        </>
                      ) : (
                        <span className="muted">Not scheduled</span>
                      )}
                    </td>
                    <td className="amount">{money(l.budget ?? l.amount ?? 0)}</td>
                    <td>
                      <Button variant="ghost" onClick={() => select(l)}>
                        Open
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filtered.length && (
            <Empty
              icon={<Users size={28} />}
              title="No enquiries found"
              description="Try a different filter or add a new enquiry."
            />
          )}
        </div>
      ) : (
        <>
          <div className="crm-followup-filters">
            <div className="filter-tabs">
              {['All', 'Overdue', 'Today', 'Upcoming'].map((s) => (
                <button
                  key={s}
                  className={followFilter === s ? 'selected' : ''}
                  aria-pressed={followFilter === s}
                  onClick={() => setFollowFilter(s)}
                >
                  {s}
                  {s === 'Overdue' && stats.overdue > 0 && <span>{stats.overdue}</span>}
                  {s === 'Today' && stats.today > 0 && <span>{stats.today}</span>}
                </button>
              ))}
            </div>
            <span className="muted">Times shown in India (IST)</span>
          </div>
          <div className="card crm-followup-queue">
            {visibleFollowups.map((f) => (
              <FollowupRow
                key={f.id}
                followup={f}
                onLead={() => {
                  const l = leads.find((x) => x.id === f.leadId);
                  if (l) void select(l, 'Follow-ups');
                }}
                onComplete={() => complete(f.id)}
                onEdit={() => setEditFollowup({ followup: f })}
                onCancel={() => cancelFollowup(f.id)}
              />
            ))}
            {!visibleFollowups.length && (
              <Empty
                icon={<CalendarClock size={28} />}
                title="No follow-ups here"
                description="Schedule a reminder from an enquiry to keep your pipeline moving."
              />
            )}
          </div>
        </>
      )}
      {form && (
        <Modal
          title={editing ? 'Edit enquiry' : 'Add enquiry'}
          description="Capture the lead once, then track every follow-up and booking."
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
                    placeholder="Lead's full name"
                  />
                </Field>
                <Field label="Mobile number" required>
                  <Input
                    required
                    type="tel"
                    value={data.phone || ''}
                    onChange={(e) => setData({ ...data, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                  />
                </Field>
                <Field label="Email">
                  <Input
                    type="email"
                    value={data.email || ''}
                    onChange={(e) => setData({ ...data, email: e.target.value })}
                    placeholder="lead@example.com"
                  />
                </Field>
                <Field label="Property" required>
                  <Select
                    required
                    value={data.propertyId || ''}
                    onChange={(e) => {
                      const id = e.target.value ? Number(e.target.value) : undefined;
                      const current = assignees.find((a) => a.id === data.assignedUserId);
                      setData({
                        ...data,
                        propertyId: id,
                        ...(current && !eligible(assignees, id).some((a) => a.id === current.id)
                          ? { assignedUserId: undefined, assignee: undefined }
                          : {}),
                      });
                    }}
                  >
                    <option value="">Select property</option>
                    {properties
                      .filter((p) => p.status !== 'Archived')
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field label="Budget (INR)">
                  <Input
                    type="number"
                    min="0"
                    value={data.budget ?? ''}
                    onChange={(e) =>
                      setData({ ...data, budget: e.target.value ? Number(e.target.value) : undefined })
                    }
                  />
                </Field>
                <Field label="Source">
                  <Select
                    value={data.source || 'Manual'}
                    onChange={(e) => setData({ ...data, source: e.target.value })}
                  >
                    {Array.from(new Set([...sources, ...(data.source ? [data.source] : [])])).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Priority">
                  <Select
                    value={data.priority || 'Medium'}
                    onChange={(e) => setData({ ...data, priority: e.target.value })}
                  >
                    {['Low', 'Medium', 'High'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Assigned to">
                  <Select
                    value={data.assignedUserId || ''}
                    onChange={(e) =>
                      setData({
                        ...data,
                        assignedUserId: e.target.value ? Number(e.target.value) : undefined,
                        assignee: assignees.find((a) => a.id === Number(e.target.value))?.name,
                      })
                    }
                  >
                    <option value="">Unassigned</option>
                    {eligible(assignees, data.propertyId).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Notes">
                  <textarea
                    className="input"
                    rows={3}
                    value={data.description || ''}
                    onChange={(e) => setData({ ...data, description: e.target.value })}
                    placeholder="Requirements, preferred room, move-in date..."
                  />
                </Field>
              </div>
            </div>
            <div className="modal-footer">
              <Button type="button" variant="secondary" onClick={() => setForm(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing ? 'Save enquiry' : 'Add enquiry'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {selected && (
        <LeadDetail
          lead={selected}
          initialTab={detailTab}
          assignees={assignees}
          onClose={closeDetail}
          onUpdate={async (l) => {
            await refresh();
            setSelected(await crmApi.lead(l.id));
          }}
          onStage={stage}
          onBook={(l) => {
            closeDetail();
            setBooking(l);
          }}
          onConvert={(l, b) => {
            closeDetail();
            setConversion({ lead: l, booking: b });
          }}
          onComplete={complete}
          onCancelFollowup={cancelFollowup}
          onEditFollowup={(f) => {
            closeDetail();
            setEditFollowup({ followup: f, returnLead: selected.id });
          }}
          onCancelBooking={(b) => {
            closeDetail();
            setCancelTarget({ booking: b, returnLead: selected.id });
          }}
          onEdit={() => {
            open(selected);
            closeDetail();
          }}
          onTenant={(id) => navigate(`/tenants?tenant=${id}`)}
        />
      )}
      {booking && (
        <BookingDialog
          lead={booking}
          onClose={() => setBooking(undefined)}
          onSaved={async () => {
            await refresh();
            setBooking(undefined);
            toast('Bed reserved', 'The enquiry is now Booking Confirmed.');
          }}
        />
      )}
      {conversion && (
        <ConversionDialog
          lead={conversion.lead}
          booking={conversion.booking}
          onClose={() => setConversion(undefined)}
          onSaved={async () => {
            await refresh();
            setConversion(undefined);
            toast('Tenant checked in', 'The bed is now occupied and the enquiry is converted.');
          }}
        />
      )}
      {lostLead && (
        <Modal
          title={`Mark ${lostLead.name} as lost`}
          description="Record why this enquiry did not convert."
          onClose={() => setLostLead(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void stage(lostLead, 'Lost', lostReason);
            }}
          >
            <div className="modal-body">
              <Field label="Lost reason" required>
                <textarea
                  className="input"
                  rows={3}
                  required
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="Budget mismatch, chose another property, no longer interested..."
                />
              </Field>
            </div>
            <div className="modal-footer">
              <Button type="button" variant="secondary" onClick={() => setLostLead(undefined)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!lostReason.trim()}>
                Mark as lost
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {editFollowup && (
        <FollowupEditor
          followup={editFollowup.followup}
          assignees={assignees}
          onClose={() => {
            const target = editFollowup.returnLead;
            setEditFollowup(undefined);
            if (target) void reopenFollowup(target);
          }}
          onSaved={async () => {
            const target = editFollowup.returnLead;
            await refresh();
            setEditFollowup(undefined);
            toast('Follow-up rescheduled');
            if (target) await reopenFollowup(target);
          }}
        />
      )}
      {cancelTarget && (
        <CancelBookingDialog
          booking={cancelTarget.booking}
          onClose={() => {
            const target = cancelTarget.returnLead;
            setCancelTarget(undefined);
            if (target) void reopenBooking(target);
          }}
          onSaved={async () => {
            const target = cancelTarget.returnLead;
            await refresh();
            setCancelTarget(undefined);
            toast('Booking cancelled');
            if (target) await reopenBooking(target);
          }}
        />
      )}
    </div>
  );
}

function LeadCard({
  lead,
  onClick,
  onDrag,
}: {
  lead: Lead;
  onClick: () => void;
  onDrag: (id?: number) => void;
}) {
  const next = lead.nextFollowUp;
  const bucket = next ? followupBucket(next.dueAt) : undefined;
  return (
    <button
      className="card lead-card"
      onClick={onClick}
      draggable={!['Booking Confirmed', 'Converted', 'Lost'].includes(lead.status)}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(lead.id));
        onDrag(lead.id);
      }}
      onDragEnd={() => onDrag(undefined)}
    >
      <div>
        <Avatar name={lead.name} size="sm" />
        <strong>{lead.name}</strong>
        <ArrowRight size={13} />
      </div>
      <p>{lead.property || 'All properties'}</p>
      <div className="lead-card-meta">
        <span>{money(lead.budget ?? lead.amount ?? 0)}</span>
        <span>{lead.source || 'Manual'}</span>
      </div>
      <div className="lead-card-owner">
        <UserRound size={12} />
        <span>{lead.assignee || 'Unassigned'}</span>
        {lead.priority === 'High' && <span className="lead-priority">High</span>}
      </div>
      {next && (
        <small className={bucket === 'overdue' ? 'crm-overdue' : ''}>
          <CalendarClock size={12} />
          {bucket === 'overdue' ? 'Overdue · ' : bucket === 'today' ? 'Today · ' : ''}
          {dateTime(next.dueAt)}
        </small>
      )}
    </button>
  );
}

function FollowupRow({
  followup: f,
  onLead,
  onComplete,
  onEdit,
  onCancel,
}: {
  followup: Followup;
  onLead: () => void;
  onComplete: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const bucket = followupBucket(f.dueAt);
  return (
    <div className="crm-reminder">
      <span
        className={`kpi-icon ${bucket === 'overdue' ? 'orange' : bucket === 'today' ? 'purple' : 'blue'}`}
      >
        <CalendarClock size={18} />
      </span>
      <div>
        <button className="crm-link" onClick={onLead}>
          {f.leadName || 'Enquiry'}
        </button>
        <p>{f.note || 'Follow up with this enquiry'}</p>
        <small>
          {f.property || 'All properties'} · {f.assignee || 'Unassigned'} · {dateTime(f.dueAt)}
        </small>
      </div>
      <Badge color={bucket === 'overdue' ? 'red' : bucket === 'today' ? 'purple' : 'gray'}>
        {bucket === 'overdue' ? 'Overdue' : bucket === 'today' ? 'Today' : 'Upcoming'}
      </Badge>
      <div className="crm-reminder-actions">
        <Button variant="secondary" onClick={onComplete}>
          <Check size={14} />
          Done
        </Button>
        <Button variant="ghost" onClick={onEdit}>
          Reschedule
        </Button>
        <IconButton aria-label={`Cancel follow-up for ${f.leadName || 'enquiry'}`} onClick={onCancel}>
          <X size={16} />
        </IconButton>
      </div>
    </div>
  );
}

function CrmOverviewPanel({
  data,
  leads,
  onLead,
  onFollowups,
}: {
  data: CrmOverview;
  leads: Lead[];
  onLead: (lead: Lead, tab?: string) => void;
  onFollowups: () => void;
}) {
  const max = Math.max(1, ...data.stages.map((s) => s.count));
  const open = (id?: number) => {
    const lead = leads.find((l) => l.id === id);
    if (lead) void onLead(lead);
  };
  return (
    <div className="crm-overview">
      <div className="crm-overview-metrics">
        <div className="card">
          <small>Pipeline value</small>
          <strong>{money(data.pipelineValue)}</strong>
          <p>Estimated budget of active enquiries</p>
        </div>
        <div className="card">
          <small>Confirmed bookings</small>
          <strong>{data.confirmedBookings}</strong>
          <p>Reserved beds awaiting check-in</p>
        </div>
        <div className="card">
          <small>Due today</small>
          <strong>{data.today}</strong>
          <p>Open reminders scheduled for today</p>
        </div>
        <div className="card">
          <small>Lost enquiries</small>
          <strong>{data.lost}</strong>
          <p>Closed without conversion</p>
        </div>
      </div>
      <div className="crm-overview-grid">
        <section className="card crm-panel">
          <div className="section-heading">
            <div>
              <h2>Pipeline funnel</h2>
              <p>Where enquiries are in your sales process.</p>
            </div>
            <Target size={20} />
          </div>
          <div className="crm-bars">
            {data.stages.map((s, i) => (
              <div key={s.name}>
                <div>
                  <span>
                    <i className={`stage-dot stage-${i}`} />
                    {s.name}
                  </span>
                  <strong>{s.count}</strong>
                </div>
                <div className="crm-bar-track">
                  <span style={{ width: `${(s.count / max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="card crm-panel">
          <div className="section-heading">
            <div>
              <h2>Lead sources</h2>
              <p>Understand which channels bring enquiries.</p>
            </div>
            <Sparkles size={20} />
          </div>
          <div className="crm-breakdown">
            {data.sources.map((s, i) => (
              <div key={s.name}>
                <span>
                  <i className={`stage-dot stage-${i % 6}`} />
                  {s.name}
                </span>
                <strong>{s.count}</strong>
              </div>
            ))}
            {!data.sources.length && <p className="muted">No enquiry sources yet.</p>}
          </div>
        </section>
        <section className="card crm-panel">
          <div className="section-heading">
            <div>
              <h2>Team workload</h2>
              <p>Active enquiries assigned to each teammate.</p>
            </div>
            <Users size={20} />
          </div>
          <div className="crm-breakdown">
            {data.assignees.map((a) => (
              <div key={a.id}>
                <span>
                  <UserRound size={15} />
                  {a.name}
                </span>
                <strong>{a.count}</strong>
              </div>
            ))}
            {!data.assignees.length && <p className="muted">No active enquiries to assign.</p>}
          </div>
        </section>
        <section className="card crm-panel">
          <div className="section-heading">
            <div>
              <h2>Recent activity</h2>
              <p>Latest interactions across the CRM.</p>
            </div>
            <MessageSquareText size={20} />
          </div>
          <div className="crm-overview-activity">
            {data.activities.map((a) => (
              <button key={a.id} onClick={() => open(a.leadId)}>
                <span className="kpi-icon purple">
                  <MessageSquareText size={15} />
                </span>
                <span>
                  <strong>
                    {a.leadName || 'Enquiry'} <small>· {a.type}</small>
                  </strong>
                  <p>{a.note}</p>
                  <small>
                    {dateTime(a.createdAt)} · {a.actor || 'Team'}
                  </small>
                </span>
              </button>
            ))}
            {!data.activities.length && <p className="muted">No CRM activity yet.</p>}
          </div>
        </section>
      </div>
      <section className="card crm-panel">
        <div className="section-heading">
          <div>
            <h2>Next reminders</h2>
            <p>Stay ahead of overdue and upcoming follow-ups.</p>
          </div>
          <Button variant="secondary" onClick={onFollowups}>
            View all follow-ups <ArrowRight size={15} />
          </Button>
        </div>
        <div className="crm-overview-reminders">
          {data.followups.map((f) => (
            <button key={f.id} onClick={() => open(f.leadId)}>
              <span>
                <strong>{f.leadName || 'Enquiry'}</strong>
                <small>{f.note || 'Follow up'}</small>
              </span>
              <span className={followupBucket(f.dueAt) === 'overdue' ? 'crm-overdue' : ''}>
                {dateTime(f.dueAt)}
              </span>
            </button>
          ))}
          {!data.followups.length && <p className="muted">No reminders scheduled.</p>}
        </div>
      </section>
    </div>
  );
}

function LeadDetail({
  lead,
  initialTab,
  assignees,
  onClose,
  onUpdate,
  onStage,
  onBook,
  onConvert,
  onComplete,
  onCancelFollowup,
  onEditFollowup,
  onCancelBooking,
  onEdit,
  onTenant,
}: {
  lead: Lead;
  initialTab: string;
  assignees: CrmAssignee[];
  onClose: () => void;
  onUpdate: (l: Lead) => Promise<void>;
  onStage: (l: Lead, s: LeadStage, reason?: string) => Promise<void>;
  onBook: (l: Lead) => void;
  onConvert: (l: Lead, b: Booking) => void;
  onComplete: (id: number) => Promise<void>;
  onCancelFollowup: (id: number) => Promise<void>;
  onEditFollowup: (f: Followup) => void;
  onCancelBooking: (b: Booking) => void;
  onEdit: () => void;
  onTenant: (id: number) => void;
}) {
  const { toast } = useApp();
  const [tab, setTab] = useState(initialTab);
  const [type, setType] = useState('Call');
  const [note, setNote] = useState('');
  const [due, setDue] = useState('');
  const [followNote, setFollowNote] = useState('');
  const [owner, setOwner] = useState(String(lead.assignedUserId || ''));
  const [stage, setStage] = useState(lead.status);
  const [lost, setLost] = useState(lead.lostReason || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setStage(lead.status);
    setLost(lead.lostReason || '');
    setOwner(String(lead.assignedUserId || ''));
  }, [lead.status, lead.assignedUserId, lead.lostReason]);
  const action = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await fn();
      await onUpdate(lead);
      toast(message);
    } catch (e) {
      toast('Unable to save', errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const confirmed = lead.bookings?.find((b) => b.status === 'Confirmed');
  const tenantId = lead.tenantId || lead.bookings?.find((b) => b.tenantId)?.tenantId;
  const next =
    lead.nextFollowUp ||
    lead.followups
      ?.filter((f) => f.status === 'OPEN')
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())[0];
  return (
    <Modal
      title={lead.name}
      description={`${lead.property || 'All properties'} · ${lead.phone}`}
      wide
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="lead-detail-top">
          <Avatar name={lead.name} size="lg" />
          <div>
            <h3>{lead.name}</h3>
            <p>
              {lead.email || 'No email provided'} · {lead.source || 'Manual'}
            </p>
          </div>
          <Badge>{lead.status}</Badge>
          {whatsappUrl(lead.phone) && <a className="btn btn-secondary" href={whatsappUrl(lead.phone)} target="_blank" rel="noopener noreferrer" title="Opens WhatsApp; send manually. No automated message is sent."><MessageSquareText size={15} />Open WhatsApp</a>}
        </div>
        <div className="detail-grid">
          <div>
            <small>Budget</small>
            <strong>{money(lead.budget ?? lead.amount ?? 0)}</strong>
          </div>
          <div>
            <small>Priority</small>
            <strong>{lead.priority || 'Medium'}</strong>
          </div>
          <div>
            <small>Assigned to</small>
            <strong>{lead.assignee || 'Unassigned'}</strong>
          </div>
          <div>
            <small>Next follow-up</small>
            <strong className={next && followupBucket(next.dueAt) === 'overdue' ? 'crm-overdue' : ''}>
              {next ? dateTime(next.dueAt) : 'Not scheduled'}
            </strong>
          </div>
        </div>
        {lead.description && <p className="lead-description">{lead.description}</p>}
        {lead.status === 'Lost' && lead.lostReason && (
          <div className="crm-lost-note">
            <strong>Lost reason:</strong> {lead.lostReason}
          </div>
        )}
        <div className="lead-stage">
          <Field label="Pipeline stage">
            <Select
              value={stage}
              onChange={(e) => setStage(e.target.value as LeadStage)}
              disabled={['Booking Confirmed', 'Converted'].includes(lead.status)}
            >
              {leadStages
                .filter((s) => !['Booking Confirmed', 'Converted'].includes(s) || s === lead.status)
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </Select>
          </Field>
          {stage === 'Lost' && (
            <Field label="Lost reason" required>
              <Input
                value={lost}
                onChange={(e) => setLost(e.target.value)}
                placeholder="Why did this lead not convert?"
              />
            </Field>
          )}
          <Button
            variant="secondary"
            disabled={
              (stage === lead.status && (stage !== 'Lost' || lost === lead.lostReason)) ||
              busy ||
              (stage === 'Lost' && !lost.trim())
            }
            onClick={() => onStage(lead, stage, stage === 'Lost' ? lost : undefined)}
          >
            Update stage
          </Button>
          <Button variant="ghost" onClick={onEdit}>
            Edit details
          </Button>
          {tenantId && (
            <Button variant="ghost" onClick={() => onTenant(tenantId)}>
              <UserRound size={15} />
              View tenant
            </Button>
          )}
        </div>
        {lead.status === 'Booking Confirmed' && (
          <p className="crm-workflow-note">
            This lead has a confirmed reservation. Use the booking workflow to check in or cancel before
            changing stage.
          </p>
        )}
        <div className="profile-tabs">
          {['Activity', 'Follow-ups', 'Bookings'].map((t) => (
            <button key={t} className={tab === t ? 'selected' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Activity' ? (
          <>
            <div className="form-grid">
              <Field label="Activity type">
                <Select value={type} onChange={(e) => setType(e.target.value)}>
                  {['Call', 'WhatsApp', 'Email', 'Visit', 'Note'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Activity note">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" />
              </Field>
            </div>
            <div className="inline-actions">
              <small className="muted">Logging an activity does not send a message.</small>
              <Button
                disabled={!note.trim() || busy}
                onClick={() =>
                  action(async () => {
                    await crmApi.activity(lead.id, type, note);
                    setNote('');
                  }, 'Activity logged')
                }
              >
                Log activity
              </Button>
            </div>
            <div className="crm-timeline">
              {lead.activities?.map((a) => (
                <div key={a.id}>
                  <span className="kpi-icon purple">
                    <MessageSquareText size={15} />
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
              {!lead.activities?.length && <p className="muted">No activity yet.</p>}
            </div>
          </>
        ) : tab === 'Follow-ups' ? (
          <>
            {!['Converted', 'Lost'].includes(lead.status) ? (
              <>
                <div className="form-grid">
                  <Field label="Next follow-up" required>
                    <Input
                      type="datetime-local"
                      min={dateInput(new Date().toISOString())}
                      value={due}
                      onChange={(e) => setDue(e.target.value)}
                    />
                  </Field>
                  <Field label="Reminder note">
                    <Input
                      value={followNote}
                      onChange={(e) => setFollowNote(e.target.value)}
                      placeholder="Call back about room availability"
                    />
                  </Field>
                  <Field label="Reminder owner">
                    <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
                      <option value="">Unassigned</option>
                      {eligible(assignees, lead.propertyId).map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Button
                  disabled={!due || busy}
                  onClick={() =>
                    action(async () => {
                      await crmApi.followup(lead.id, toIso(due), followNote, owner ? Number(owner) : 0);
                      setDue('');
                      setFollowNote('');
                    }, 'Follow-up scheduled')
                  }
                >
                  Schedule follow-up
                </Button>
              </>
            ) : (
              <p className="crm-workflow-note">This enquiry is closed. Existing reminders are shown below.</p>
            )}
            <div className="followup-list">
              {lead.followups?.map((f) => (
                <div key={f.id}>
                  <CalendarClock size={18} />
                  <div>
                    <strong
                      className={
                        f.status === 'OPEN' && followupBucket(f.dueAt) === 'overdue' ? 'crm-overdue' : ''
                      }
                    >
                      {dateTime(f.dueAt)}
                    </strong>
                    <small>
                      {f.note || 'Follow up'} · {f.assignee || 'Unassigned'}
                    </small>
                  </div>
                  <Badge>{f.status}</Badge>
                  {f.status === 'OPEN' && (
                    <>
                      <Button variant="secondary" onClick={() => onComplete(f.id)}>
                        Done
                      </Button>
                      <Button variant="ghost" onClick={() => onEditFollowup(f)}>
                        Reschedule
                      </Button>
                      <IconButton
                        aria-label={`Cancel follow-up for ${lead.name}`}
                        onClick={() => onCancelFollowup(f.id)}
                      >
                        <X size={16} />
                      </IconButton>
                    </>
                  )}
                </div>
              ))}
            </div>
            {!lead.followups?.length && <p className="muted">No follow-ups yet.</p>}
          </>
        ) : (
          <>
            <div className="followup-list">
              {lead.bookings?.map((b) => (
                <div key={b.id}>
                  <CalendarDays size={18} />
                  <div>
                    <strong>{b.property}</strong>
                    <small>
                      {shortDate(b.date)} · {b.room ? `Room ${b.room}, Bed ${b.bed}` : 'Bed not assigned'}
                    </small>
                  </div>
                  <Badge>{b.status}</Badge>
                  {b.status === 'Confirmed' && (
                    <>
                      <Button onClick={() => onConvert(lead, b)}>Convert & check in</Button>
                      <Button variant="ghost" onClick={() => onCancelBooking(b)}>
                        Cancel
                      </Button>
                    </>
                  )}
                  {b.tenantId && (
                    <Button variant="ghost" onClick={() => onTenant(b.tenantId!)}>
                      View tenant
                    </Button>
                  )}
                </div>
              ))}
              {!lead.bookings?.length && (
                <Empty
                  icon={<CalendarDays size={26} />}
                  title="No booking yet"
                  description="Reserve an available bed for this lead."
                />
              )}
            </div>
          </>
        )}
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        {confirmed ? (
          <Button onClick={() => onConvert(lead, confirmed)}>
            <CheckCircle2 size={16} />
            Convert & check in
          </Button>
        ) : (
          !['Booking Confirmed', 'Converted', 'Lost'].includes(lead.status) && (
            <Button onClick={() => onBook(lead)}>
              <CalendarDays size={16} />
              Book a bed
            </Button>
          )
        )}
      </div>
    </Modal>
  );
}

function FollowupEditor({
  followup,
  assignees,
  onClose,
  onSaved,
}: {
  followup: Followup;
  assignees: CrmAssignee[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useApp();
  const [due, setDue] = useState(dateInput(followup.dueAt));
  const [note, setNote] = useState(followup.note || '');
  const [owner, setOwner] = useState(String(followup.assignedUserId || ''));
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Reschedule follow-up"
      description={followup.leadName || 'Update this reminder.'}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await crmApi.reschedule(followup.id, toIso(due), note, owner ? Number(owner) : 0);
            await onSaved();
          } catch (e) {
            toast('Unable to reschedule follow-up', errorMessage(e), 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="modal-body">
          <Field label="Next follow-up" required>
            <Input
              type="datetime-local"
              min={dateInput(new Date().toISOString())}
              required
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </Field>
          <Field label="Reminder note">
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Field label="Reminder owner">
            <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">Unassigned</option>
              {eligible(assignees, followup.propertyId).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save reminder
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CancelBookingDialog({
  booking,
  onClose,
  onSaved,
}: {
  booking: Booking;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Cancel booking?"
      description={`This releases the reserved bed for ${booking.name}.`}
      onClose={onClose}
    >
      <div className="modal-body">
        <p className="muted">
          The enquiry will return to Interested. Any booking amount already collected must be handled
          separately in payments.
        </p>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose}>
          Keep booking
        </Button>
        <Button
          variant="danger"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await crmApi.cancel(booking.id);
              await onSaved();
            } catch (e) {
              toast('Unable to cancel booking', errorMessage(e), 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          Cancel booking
        </Button>
      </div>
    </Modal>
  );
}

export function BookingDialog({
  lead,
  onClose,
  onSaved,
}: {
  lead: Lead;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { properties, toast } = useApp();
  const [propertyId, setPropertyId] = useState(String(lead.propertyId || ''));
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [bedId, setBedId] = useState('');
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setBedId('');
    if (propertyId) {
      setRoomsLoading(true);
      roomApi
        .list(propertyId)
        .then((r) => {
          if (active) setRooms(r);
        })
        .catch(() => {
          if (active) setRooms([]);
        })
        .finally(() => {
          if (active) setRoomsLoading(false);
        });
    } else {
      setRooms([]);
      setRoomsLoading(false);
    }
    return () => {
      active = false;
    };
  }, [propertyId]);
  const available = rooms.flatMap((r) =>
    r.beds
      .filter((b) => b.status === 'Available')
      .map((b) => ({ id: b.id, label: `Room ${r.number} · Bed ${b.number} · ${money(r.rent)}` }))
  );
  return (
    <Modal
      title={`Book a bed for ${lead.name}`}
      description="Only available beds can be reserved. The booking amount is optional and is not treated as collected revenue."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await crmApi.book({
              leadId: lead.id,
              propertyId: Number(propertyId),
              bedId: Number(bedId),
              date,
              amount: amount ? Number(amount) : undefined,
              notes,
            });
            await onSaved();
          } catch (e) {
            toast('Unable to reserve bed', errorMessage(e), 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="modal-body">
          <Field label="Property" required>
            <Select
              required
              disabled={!!lead.propertyId}
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
            >
              <option value="">Select property</option>
              {properties
                .filter((p) => p.status !== 'Archived' && (!lead.propertyId || p.id === lead.propertyId))
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Available bed" required>
            <Select required value={bedId} onChange={(e) => setBedId(e.target.value)}>
              <option value="">
                {roomsLoading
                  ? 'Loading beds...'
                  : available.length
                    ? 'Select an available bed'
                    : 'No available beds'}
              </option>
              {available.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Expected check-in">
            <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Booking amount (INR)">
            <Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Notes">
            <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <div className="modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!bedId}>
            Reserve bed
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ConversionDialog({
  lead,
  booking,
  onClose,
  onSaved,
}: {
  lead: { id: number; name: string };
  booking: Booking;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useApp();
  const [joined, setJoined] = useState(today());
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={`Check in ${lead.name}`}
      description="Convert the enquiry to a tenant and mark the reserved bed occupied. Existing tenant amounts are preserved when left blank."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await crmApi.convert(
              lead.id,
              booking.id,
              joined,
              rent ? Number(rent) : undefined,
              deposit ? Number(deposit) : undefined
            );
            await onSaved();
          } catch (e) {
            toast('Unable to check in', errorMessage(e), 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="modal-body">
          <div className="crm-booking-summary">
            <div>
              <small>Property</small>
              <strong>{booking.property || 'All properties'}</strong>
            </div>
            <div>
              <small>Room / bed</small>
              <strong>{booking.room ? `${booking.room} / ${booking.bed}` : 'Not assigned'}</strong>
            </div>
            <div>
              <small>Expected check-in</small>
              <strong>{shortDate(booking.date)}</strong>
            </div>
            <div>
              <small>Booking amount</small>
              <strong>{money(booking.amount || 0)}</strong>
            </div>
          </div>
          <Field label="Joining date" required>
            <Input type="date" required value={joined} onChange={(e) => setJoined(e.target.value)} />
          </Field>
          <Field label="Monthly rent (INR)">
            <Input
              type="number"
              min="0"
              value={rent}
              onChange={(e) => setRent(e.target.value)}
              placeholder="Defaults to room rent"
            />
          </Field>
          <Field label="Security deposit (INR)">
            <Input type="number" min="0" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
          </Field>
        </div>
        <div className="modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Convert & check in
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function Bookings() {
  const { property, toast } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('All');
  const [query, setQuery] = useState(params.get('search') || '');
  const [conversion, setConversion] = useState<Booking>();
  const [cancelTarget, setCancelTarget] = useState<Booking>();
  const [error, setError] = useState('');
  const refresh = () => crmApi.bookings().then(setBookings);
  useEffect(() => {
    refresh()
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => setQuery(params.get('search') || ''), [params]);
  const filtered = bookings.filter(
    (b) =>
      (!property || String(b.propertyId) === property) &&
      (status === 'All' || b.status === status) &&
      `${b.name} ${b.property || ''} ${b.room || ''} ${b.bed || ''}`
        .toLowerCase()
        .includes(query.toLowerCase())
  );
  return (
    <div className="page-enter">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PROPERTY OPERATIONS · CRM</div>
          <h1>Bookings</h1>
          <p>Reserve beds, manage admissions and prevent double allocation.</p>
        </div>
        <Button onClick={() => navigate('/enquiries')}>
          <Plus size={16} />
          Book from enquiry
        </Button>
      </div>
      <div className="module-toolbar">
        <div className="filter-tabs">
          {['All', 'Confirmed', 'Converted', 'Cancelled', 'Pending'].map((s) => (
            <button key={s} className={status === s ? 'selected' : ''} aria-pressed={status === s} onClick={() => setStatus(s)}>
              {s}
            </button>
          ))}
        </div>
        <SearchInput value={query} onChange={setQuery} placeholder="Search bookings..." />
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
                <th>Lead</th>
                <th>Property</th>
                <th>Room / bed</th>
                <th>Check-in</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => (
                <tr key={b.id}>
                  <td>
                    <div className="table-person">
                      <Avatar name={b.name} />
                      <div>
                        {b.leadId ? (
                          <button
                            className="crm-link"
                            onClick={() => navigate(`/enquiries?lead=${b.leadId}`)}
                          >
                            {b.name}
                          </button>
                        ) : (
                          <strong>{b.name}</strong>
                        )}
                        <small className="table-sub">
                          {b.leadId ? `Enquiry #${b.leadId}` : 'Booking record'}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>{b.property || 'All properties'}</td>
                  <td>{b.room ? `${b.room} / ${b.bed}` : '—'}</td>
                  <td>{shortDate(b.date)}</td>
                  <td className="amount">{money(b.amount || 0)}</td>
                  <td>
                    <Badge>{b.status}</Badge>
                  </td>
                  <td>
                    <div className="inline-actions">
                      {b.status === 'Confirmed' && (
                        <>
                          {b.leadId && <Button onClick={() => setConversion(b)}>Convert & check in</Button>}
                          <Button variant="ghost" onClick={() => setCancelTarget(b)}>
                            Cancel
                          </Button>
                        </>
                      )}
                      {b.tenantId && (
                        <Button variant="ghost" onClick={() => navigate(`/tenants?tenant=${b.tenantId}`)}>
                          View tenant
                        </Button>
                      )}
                    </div>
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
        {!loading && !filtered.length && (
          <Empty
            icon={<CalendarDays size={28} />}
            title="No bookings found"
            description="Create a booking from an enquiry to reserve a bed."
          />
        )}
      </div>
      {conversion && conversion.leadId && (
        <ConversionDialog
          lead={{ id: conversion.leadId, name: conversion.name }}
          booking={conversion}
          onClose={() => setConversion(undefined)}
          onSaved={async () => {
            await refresh();
            setConversion(undefined);
            toast('Tenant checked in');
          }}
        />
      )}
      {cancelTarget && (
        <CancelBookingDialog
          booking={cancelTarget}
          onClose={() => setCancelTarget(undefined)}
          onSaved={async () => {
            await refresh();
            setCancelTarget(undefined);
            toast('Booking cancelled');
          }}
        />
      )}
    </div>
  );
}

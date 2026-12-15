import axios from 'axios';
import {
  demoDashboard,
  demoNotifications,
  demoProperties,
  demoRecords,
  demoRooms,
  demoTenants,
  demoUser,
} from './demo';
import type {
  Bed,
  Dashboard,
  Notification,
  Property,
  Room,
  Tenant,
  User,
  WorkspaceRecord,
} from './types';
import { crmOverview } from './crmAnalytics';
import { leadStages } from './crmTypes';
import {
  adminMetrics,
  effectiveStatus,
  subscriberPaid,
} from './adminAnalytics';
import {
  demoAdminActivities,
  demoAdminBusinesses,
  demoAdminInvoices,
  demoAdminRequests,
} from './adminDemo';
import type {
  AdminActivity,
  AdminBusiness,
  AdminOverview,
  AdminSubscriber,
  Booking,
  CrmActivity,
  CrmAssignee,
  CrmOverview,
  Followup,
  Lead,
  LeadStage,
  LedgerItem,
  Plan,
  PlanRequest,
  SubscriptionData,
  SubscriptionInvoice,
  SubscriptionState,
  TenantProfile,
  TeamMember,
} from './crmTypes';
export const demoEnabled = import.meta.env.VITE_DEMO_MODE === 'true';
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 5000,
});
api.interceptors.request.use(async (config) => {
  if (
    backendAvailable !== false &&
    config.method &&
    !['get', 'head', 'options'].includes(config.method) &&
    !config.url?.includes('/auth/csrf')
  ) {
    const cookie = document.cookie
      .split('; ')
      .find((c) => c.startsWith('XSRF-TOKEN='));
    if (!cookie) {
      try {
        await axios.get(
          (import.meta.env.VITE_API_URL || '/api') + '/auth/csrf',
          { withCredentials: true },
        );
      } catch {
        /* demo fallback handles an unavailable backend */
      }
    }
    const token = document.cookie
      .split('; ')
      .find((c) => c.startsWith('XSRF-TOKEN='))
      ?.split('=')[1];
    if (token) config.headers['X-XSRF-TOKEN'] = decodeURIComponent(token);
  }
  return config;
});
let backendAvailable: boolean | null = null;
let properties = demoEnabled ? structuredClone(demoProperties) : [];
let tenants = demoEnabled ? structuredClone(demoTenants) : [];
let records = demoEnabled ? structuredClone(demoRecords) : {};
let rooms = demoEnabled ? structuredClone(demoRooms) : [];
let notifications = demoEnabled ? structuredClone(demoNotifications) : [];
let user: User = demoEnabled ? { ...demoUser } : ({} as User);
const read = <T>(key: string, fallback: T): T => {
  if (!demoEnabled) return fallback;
  try {
    const v = localStorage.getItem('staywise-demo-' + key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, value: unknown) => {
  if (demoEnabled) {
    try {
      localStorage.setItem('staywise-demo-' + key, JSON.stringify(value));
    } catch {
      /* Keep the in-memory demo usable when browser storage is unavailable. */
    }
  }
};
let workspaceBusinessId = demoEnabled
  ? read('workspace-business', demoUser.businessId)
  : 0;
if (demoEnabled) {
  user = read('user', user);
  properties = read('properties', properties);
  tenants = read('tenants', tenants);
  records = read('records', records);
  rooms = read('rooms', rooms);
  notifications = read('notifications', notifications);
  if (user.businessId === demoUser.businessId) {
    const seedTenants = demoTenants.filter(
      (t) => !tenants.some((x) => x.id === t.id && x.bedId),
    );
    if (seedTenants.length) {
      tenants = tenants.map((t) => {
        const seed = seedTenants.find((x) => x.id === t.id);
        return seed ? { ...t, roomId: seed.roomId, bedId: seed.bedId } : t;
      });
      for (const seed of seedTenants) {
        const t = tenants.find((x) => x.id === seed.id) || seed;
        if (t.room !== seed.room || t.bed !== seed.bed) continue;
        if (!rooms.some((r) => r.id === t.roomId)) {
          const room = demoRooms.find((r) => r.id === t.roomId);
          if (room) rooms = [...rooms, structuredClone(room)];
        }
        rooms = rooms.map((r) => ({
          ...r,
          beds: r.beds.map((b) =>
            b.id === t.bedId
              ? {
                  ...b,
                  status:
                    t.status === 'Checked Out'
                      ? 'Available'
                      : t.status === 'Reserved'
                        ? 'Reserved'
                        : 'Occupied',
                  tenant: t.status === 'Checked Out' ? undefined : t.name,
                  tenantId: t.status === 'Checked Out' ? undefined : t.id,
                  ...(t.status === 'Reserved' ? { reservationId: 1 } : {}),
                }
              : b,
          ),
        }));
      }
      save('tenants', tenants);
      save('rooms', rooms);
    }
    if (!records.audit)
      records = { ...records, audit: structuredClone(demoRecords.audit) };
    for (const module of ['payments', 'deposits', 'invoices']) {
      records = {
        ...records,
        [module]: (records[module] || []).map((r) => {
          const seed = (demoRecords[module] || []).find((x) => x.id === r.id);
          return seed
            ? {
                ...seed,
                ...r,
                tenantId: r.tenantId ?? seed.tenantId,
                category: r.category ?? seed.category,
                reference: r.reference ?? seed.reference,
                method: r.method ?? seed.method,
              }
            : r;
        }),
      };
    }
    if (
      !(records.enquiries || []).some((r) => r.id === 5) &&
      (records.bookings || []).some(
        (r) => r.id === 1 && r.name === 'Sneha Kulkarni',
      )
    ) {
      records = {
        ...records,
        enquiries: [
          ...(records.enquiries || []),
          structuredClone(demoRecords.enquiries[4]),
        ],
        bookings: (records.bookings || []).map((r) =>
          r.id === 1 && r.name === 'Sneha Kulkarni'
            ? { ...r, leadId: 5, tenantId: 6, bedId: 221 }
            : r,
        ),
      };
    }
  }
}
const delay = () => new Promise((r) => setTimeout(r, 180));
let demoPlans: Plan[] = read('plans', [
  {
    name: 'Starter',
    monthlyPrice: 999,
    annualPrice: 9590,
    propertyLimit: 1,
    bedLimit: 50,
    staffLimit: 2,
  },
  {
    name: 'Growth',
    monthlyPrice: 2499,
    annualPrice: 23990,
    propertyLimit: 5,
    bedLimit: 250,
    staffLimit: 10,
  },
  {
    name: 'Business',
    monthlyPrice: 4999,
    annualPrice: 47990,
    propertyLimit: 15,
    bedLimit: 1000,
    staffLimit: 30,
  },
  {
    name: 'Enterprise',
    monthlyPrice: 9999,
    annualPrice: 95990,
    propertyLimit: 2147483647,
    bedLimit: 2147483647,
    staffLimit: 2147483647,
  },
]);
const relativeDate = (days: number, hour: number) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const d = new Date(
    Date.UTC(part('year'), part('month') - 1, part('day') + days),
  );
  return new Date(
    `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00+05:30`,
  ).toISOString();
};
const demoCrmFollowups = (): Followup[] => [
  {
    id: 1,
    leadId: 1,
    dueAt: relativeDate(-1, 10),
    status: 'OPEN',
    note: 'Call back about a single room',
    assignedUserId: 102,
  },
  {
    id: 2,
    leadId: 2,
    dueAt: relativeDate(0, 16),
    status: 'OPEN',
    note: 'Confirm the property visit',
    assignedUserId: 1,
  },
  {
    id: 3,
    leadId: 4,
    dueAt: relativeDate(1, 11),
    status: 'OPEN',
    note: 'Share room availability and pricing',
    assignedUserId: 1,
  },
];
const demoCrmActivities = (): Record<string, CrmActivity[]> => ({
  'lead-1': [
    {
      id: 1,
      leadId: 1,
      leadName: 'Kunal Verma',
      propertyId: 2,
      type: 'Call',
      note: 'Interested in a single room; requested a callback.',
      actor: 'Rahul Patil',
      createdAt: relativeDate(-1, 9),
    },
  ],
  'lead-2': [
    {
      id: 2,
      leadId: 2,
      leadName: 'Isha Kapoor',
      propertyId: 3,
      type: 'WhatsApp',
      note: 'Visit requested at 4 PM; send directions before the visit.',
      actor: 'Ajay Kumar',
      createdAt: relativeDate(0, 9),
    },
  ],
  'lead-5': [
    {
      id: 3,
      leadId: 5,
      leadName: 'Sneha Kulkarni',
      propertyId: 3,
      type: 'System',
      note: 'Bed 103 / A reserved for upcoming admission.',
      actor: 'Team',
      createdAt: relativeDate(-1, 15),
    },
  ],
});
const trialEnd = () => new Date(Date.now() + 14 * 86400000).toISOString();
let subscription: SubscriptionState = read('subscription', {
  plan: 'Growth',
  cycle: 'MONTHLY',
  status: 'TRIAL',
  trialEnds: trialEnd(),
});
let invoices: SubscriptionInvoice[] = read(
  'invoices',
  demoEnabled ? demoAdminInvoices() : [],
);
let planRequests: PlanRequest[] = read(
  'plan-requests',
  demoEnabled ? demoAdminRequests() : [],
);
let adminActivities: AdminActivity[] = read(
  'admin-activities',
  demoEnabled ? demoAdminActivities() : [],
);
let crmActivities: Record<string, CrmActivity[]> = read(
  'crm-activities',
  demoEnabled ? demoCrmActivities() : {},
);
let crmFollowups: Followup[] = read(
  'crm-followups',
  demoEnabled ? demoCrmFollowups() : [],
);
let ledger: LedgerItem[] = read('ledger', []);
let teamMembers: TeamMember[] = read(
  'team',
  demoEnabled
    ? [
        {
          id: 1,
          name: 'Ajay Kumar',
          email: 'ajay@urbannest.in',
          role: 'OWNER',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [],
        },
        {
          id: 101,
          name: 'Priya Sharma',
          email: 'priya@urbannest.in',
          role: 'PROPERTY_MANAGER',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [1],
        },
        {
          id: 102,
          name: 'Rahul Patil',
          email: 'rahul@urbannest.in',
          role: 'WARDEN',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [2],
        },
      ]
    : [],
);
let rolePermissions: Record<string, Record<string, string[]>> = read(
  'permissions',
  {},
);
let adminBusinesses: AdminBusiness[] = read(
  'admin-businesses',
  demoEnabled ? demoAdminBusinesses() : [],
);
if (demoEnabled && read('platform-version', 0) < 2) {
  const oldBusinesses = adminBusinesses;
  const oldInvoices = invoices;
  const oldRequests = planRequests;
  const oldActivities = adminActivities;
  adminBusinesses = [
    ...demoAdminBusinesses().map((b) => {
      const old = oldBusinesses.find((x) => x.id === b.id);
      return old ? { ...b, ...old } : b;
    }),
    ...oldBusinesses.filter(
      (b) => !demoAdminBusinesses().some((x) => x.id === b.id),
    ),
  ];
  invoices = [
    ...oldInvoices,
    ...demoAdminInvoices().filter(
      (i) => !oldInvoices.some((x) => x.id === i.id),
    ),
  ];
  planRequests = [
    ...oldRequests,
    ...demoAdminRequests().filter(
      (r) => !oldRequests.some((x) => x.id === r.id),
    ),
  ];
  adminActivities = [
    ...oldActivities,
    ...demoAdminActivities().filter(
      (a) => !oldActivities.some((x) => x.id === a.id),
    ),
  ];
  save('platform-version', 2);
  save('admin-businesses', adminBusinesses);
  save('invoices', invoices);
  save('plan-requests', planRequests);
  save('admin-activities', adminActivities);
}
let nextId = Date.now();
const id = () => ++nextId;
const persistCrm = () => {
  save('records', records);
  save('tenants', tenants);
  save('rooms', rooms);
  save('properties', properties);
  save('crm-activities', crmActivities);
  save('crm-followups', crmFollowups);
  save('ledger', ledger);
};
const event = (
  leadId: number | undefined,
  tenantId: number | undefined,
  type: string,
  note: string,
) => {
  const lead = leadId
    ? (records.enquiries || []).find((r) => r.id === leadId)
    : undefined;
  const a: CrmActivity = {
    id: id(),
    leadId,
    tenantId,
    leadName: lead?.name,
    propertyId: lead?.propertyId,
    type,
    note,
    actor: user.name || 'Team member',
    createdAt: new Date().toISOString(),
  };
  const keys = [
    leadId ? 'lead-' + leadId : '',
    tenantId ? 'tenant-' + tenantId : '',
  ].filter(Boolean);
  keys.forEach((key) => {
    crmActivities = {
      ...crmActivities,
      [key]: [a, ...(crmActivities[key] || [])],
    };
  });
  return a;
};
const leadDto = (r: WorkspaceRecord): Lead => ({
  ...r,
  phone: r.phone || '',
  status: r.status as Lead['status'],
  budget: r.amount,
  source: String(r.source || 'Manual'),
  priority: String(r.priority || 'Medium'),
  assignedUserId: r.assignedUserId as number | undefined,
  assignee:
    r.assignee || teamMembers.find((m) => m.id === r.assignedUserId)?.name,
  tenantId: r.tenantId as number | undefined,
  description: r.description,
  activities: crmActivities['lead-' + r.id] || [],
  followups: crmFollowups
    .filter((f) => f.leadId === r.id)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .map(followupDto),
  bookings: (records.bookings || [])
    .filter((b) => b.leadId === r.id)
    .map(bookingDto),
  nextFollowUp: crmFollowups
    .filter((f) => f.leadId === r.id && f.status === 'OPEN')
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .map(followupDto)[0],
});
const bookingDto = (r: WorkspaceRecord): Booking => {
  const room = rooms.find((x) => x.beds.some((b) => b.id === r.bedId));
  const bed = room?.beds.find((b) => b.id === r.bedId);
  return {
    ...r,
    date: r.date || new Date().toISOString().slice(0, 10),
    leadId: r.leadId as number | undefined,
    bedId: r.bedId as number | undefined,
    tenantId: r.tenantId as number | undefined,
    room: room?.number,
    bed: bed?.number,
  };
};
const followupDto = (f: Followup): Followup => {
  const lead = (records.enquiries || []).find((r) => r.id === f.leadId);
  return {
    ...f,
    leadName: lead?.name,
    propertyId: lead?.propertyId,
    property: lead?.property,
    assignee: teamMembers.find((m) => m.id === f.assignedUserId)?.name,
  };
};
const demoCrmProperty = (id?: number) => {
  if (id && properties.find((p) => p.id === id)?.status === 'Archived')
    throw new Error('This property is archived.');
};
const demoAssignee = (id: number | undefined, propertyId?: number) => {
  if (!id) return undefined;
  const member = teamMembers.find((m) => m.id === id && m.enabled);
  if (!member) throw new Error('Assignee is not in your business.');
  if (
    propertyId &&
    !['OWNER', 'BUSINESS_ADMIN'].includes(member.role) &&
    !member.propertyIds?.includes(propertyId)
  )
    throw new Error('Assignee is not assigned to this property.');
  return member;
};
const demoFollowup = (id: number) => {
  const f = crmFollowups.find((x) => x.id === id);
  if (!f) throw new Error('Follow-up not found.');
  return f;
};
const closeFollowups = (leadId: number) => {
  crmFollowups = crmFollowups.map((f) =>
    f.leadId === leadId && f.status === 'OPEN'
      ? { ...f, status: 'CANCELLED' }
      : f,
  );
};
const changeDemoStage = (
  r: WorkspaceRecord,
  status: LeadStage,
  lostReason?: string,
) => {
  if (!leadStages.includes(status)) throw new Error('Invalid enquiry stage.');
  if (status === r.status) {
    if (
      status === 'Lost' &&
      lostReason?.trim() &&
      lostReason !== r.lostReason
    ) {
      event(r.id, undefined, 'System', `Lost reason updated: ${lostReason}`);
      return { ...r, lostReason };
    }
    return r;
  }
  if (['Booking Confirmed', 'Converted'].includes(status))
    throw new Error('Use the booking and conversion workflow for this stage.');
  if (r.status === 'Converted')
    throw new Error('Converted enquiries cannot be reopened.');
  if (r.status === 'Booking Confirmed' && status !== 'Booking Confirmed')
    throw new Error(
      'Cancel the confirmed booking before changing this enquiry stage.',
    );
  if (status === 'Lost' && !lostReason?.trim())
    throw new Error('A lost reason is required.');
  if (status === 'Lost') closeFollowups(r.id);
  event(
    r.id,
    undefined,
    'System',
    `Stage changed from ${r.status} to ${status}${status === 'Lost' ? ': ' + lostReason : ''}`,
  );
  return {
    ...r,
    status,
    lostReason: status === 'Lost' ? lostReason : undefined,
  };
};
const demoCrmOverview = (property?: string): CrmOverview => {
  const scoped = (id?: number) => !property || String(id) === property;
  const leads = (records.enquiries || [])
    .filter((r) => scoped(r.propertyId))
    .map(leadDto);
  const fs = crmFollowups
    .filter((f) => {
      const l = (records.enquiries || []).find((r) => r.id === f.leadId);
      return l && scoped(l.propertyId);
    })
    .map(followupDto);
  const bookings = (records.bookings || [])
    .filter((r) => scoped(r.propertyId))
    .map(bookingDto);
  const activities = Object.values(crmActivities)
    .flat()
    .filter((a) => a.leadId && scoped(a.propertyId))
    .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i);
  return crmOverview(leads, fs, bookings, activities);
};
const normalizePhone = (phone: string) => {
  const n = phone.replace(/[^0-9]/g, '');
  return n.length === 12 && n.startsWith('91')
    ? n.slice(2)
    : n.length === 11 && n.startsWith('0')
      ? n.slice(1)
      : n;
};
const demoLead = (leadId: number) => {
  const r = (records.enquiries || []).find((x) => x.id === leadId);
  if (!r) throw new Error('Enquiry not found.');
  return r;
};
const demoTenant = (tenantId: number) => {
  const t = tenants.find((x) => x.id === tenantId);
  if (!t) throw new Error('Tenant not found.');
  return t;
};
const saveTeam = () => {
  save('team', teamMembers);
  save('permissions', rolePermissions);
};
const auditLog = (
  module: string,
  action: string,
  recordId: number,
  details: string,
) => {
  const entry: WorkspaceRecord = {
    id: id(),
    name: `${action} ${module}`,
    module: 'audit',
    status: action,
    property: 'All properties',
    date: new Date().toISOString().slice(0, 10),
    description: details,
    recordId,
  };
  records = { ...records, audit: [entry, ...(records.audit || [])] };
  save('records', records);
};
const financialModules = ['payments', 'invoices', 'deposits'];
const referenceKey = (value?: string) => value?.trim().toLowerCase() || '';
const referenceExists = (reference: string, existing?: WorkspaceRecord) => {
  const key = referenceKey(reference);
  if (!key) return false;
  return (
    financialModules.some((module) =>
      (records[module] || []).some(
        (r) =>
          !(existing?.module === module && existing.id === r.id) &&
          referenceKey(r.reference) === key &&
          !(existing?.ledgerId && existing.ledgerId === r.ledgerId),
      ),
    ) ||
    ledger.some(
      (e) =>
        referenceKey(e.reference) === key &&
        e.id !== existing?.ledgerId &&
        !(existing && e.id === existing.id),
    )
  );
};
const syncDemoLedger = (r: WorkspaceRecord, existing?: WorkspaceRecord) => {
  const old = ledger.find((e) => e.id === (existing?.ledgerId || r.id));
  const ledgerId = old?.id || existing?.ledgerId || r.id;
  const category =
    r.module === 'deposits'
      ? 'Security Deposit'
      : r.category || old?.category || 'Monthly Rent';
  const entry: LedgerItem = {
    ...old,
    id: ledgerId,
    tenantId: r.tenantId,
    propertyId: r.propertyId,
    category,
    status: r.status,
    amount: r.amount || 0,
    date: r.date || new Date().toISOString().slice(0, 10),
    method:
      r.method !== undefined ? r.method?.trim() || undefined : old?.method,
    reference:
      r.reference !== undefined
        ? r.reference?.trim() || undefined
        : old?.reference,
    notes: r.description,
  };
  ledger = [entry, ...ledger.filter((e) => e.id !== ledgerId)];
  return {
    ...r,
    ledgerId,
    category,
    method: entry.method,
    reference: entry.reference,
  };
};
const demoRevenue = (r?: WorkspaceRecord) =>
  r &&
  r.module === 'payments' &&
  r.status === 'Paid' &&
  r.category !== 'Security Deposit' &&
  r.category !== 'Booking Amount'
    ? r.amount || 0
    : 0;
const adjustRevenue = (old?: WorkspaceRecord, next?: WorkspaceRecord) => {
  const oldAmount = demoRevenue(old),
    newAmount = demoRevenue(next);
  if (old?.propertyId === next?.propertyId) {
    if (oldAmount !== newAmount && next?.propertyId)
      properties = properties.map((p) =>
        p.id === next.propertyId
          ? { ...p, revenue: Math.max(0, p.revenue + newAmount - oldAmount) }
          : p,
      );
    return;
  }
  if (oldAmount && old?.propertyId)
    properties = properties.map((p) =>
      p.id === old.propertyId
        ? { ...p, revenue: Math.max(0, p.revenue - oldAmount) }
        : p,
    );
  if (newAmount && next?.propertyId)
    properties = properties.map((p) =>
      p.id === next.propertyId ? { ...p, revenue: p.revenue + newAmount } : p,
    );
};
const saveSubscription = () => {
  save('subscription', subscription);
  save('invoices', invoices);
  save('plan-requests', planRequests);
  save('admin-businesses', adminBusinesses);
  save('plans', demoPlans);
  save('admin-activities', adminActivities);
};
const crmChanged = (method: string, path: string) => {
  if (
    path.startsWith('/crm') &&
    !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) &&
    typeof window !== 'undefined'
  )
    window.dispatchEvent(new Event('staywise-crm'));
};
async function request<T>(
  method: string,
  path: string,
  data?: unknown,
  fallback?: () => T | Promise<T>,
): Promise<T> {
  if (backendAvailable === false && demoEnabled && fallback) {
    await delay();
    const result = await fallback();
    crmChanged(method, path);
    return result;
  }
  try {
    const res = await api.request<T>({ method, url: path, data });
    backendAvailable = true;
    crmChanged(method, path);
    return res.data;
  } catch (e) {
    if (
      axios.isAxiosError(e) &&
      (!e.response || e.response.status === 503) &&
      demoEnabled &&
      fallback
    ) {
      backendAvailable = false;
      await delay();
      const result = await fallback();
      crmChanged(method, path);
      return result;
    }
    throw e;
  }
}
export const getMode = () => (backendAvailable === false ? 'demo' : 'live');
export const auth = {
  me: () => request<User>('GET', '/auth/me', undefined, () => user),
  demo: () =>
    request<User>('POST', '/auth/demo', {}, () => {
      user = { ...demoUser };
      workspaceBusinessId = demoUser.businessId;
      save('workspace-business', workspaceBusinessId);
      properties = structuredClone(demoProperties);
      tenants = structuredClone(demoTenants);
      records = structuredClone(demoRecords);
      rooms = structuredClone(demoRooms);
      notifications = structuredClone(demoNotifications);
      teamMembers = [
        {
          id: 1,
          name: 'Ajay Kumar',
          email: 'ajay@urbannest.in',
          role: 'OWNER',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [],
        },
        {
          id: 101,
          name: 'Priya Sharma',
          email: 'priya@urbannest.in',
          role: 'PROPERTY_MANAGER',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [1],
        },
        {
          id: 102,
          name: 'Rahul Patil',
          email: 'rahul@urbannest.in',
          role: 'WARDEN',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [2],
        },
      ];
      rolePermissions = {};
      saveTeam();
      subscription = {
        plan: 'Growth',
        cycle: 'MONTHLY',
        status: 'TRIAL',
        trialEnds: trialEnd(),
      };
      invoices = demoAdminInvoices();
      planRequests = demoAdminRequests();
      adminBusinesses = demoAdminBusinesses();
      adminActivities = demoAdminActivities();
      crmActivities = demoCrmActivities();
      crmFollowups = demoCrmFollowups();
      ledger = [];
      saveSubscription();
      persistCrm();
      save('user', user);
      save('properties', properties);
      save('tenants', tenants);
      save('records', records);
      save('rooms', rooms);
      save('notifications', notifications);
      return user;
    }),
  demoAdmin: async () => {
    if (!demoEnabled) throw new Error('Demo platform access is disabled.');
    if (getMode() !== 'demo') await auth.demo();
    if (getMode() !== 'demo')
      throw new Error(
        'Sign in with your configured super-admin account when connected to a backend.',
      );
    user = {
      id: 900001,
      name: 'Platform Demo',
      email: 'admin@staywise.example',
      role: 'SUPER_ADMIN',
      businessId: 0,
      businessName: 'Staywise Platform',
      verified: true,
    };
    save('user', user);
    return user;
  },
  login: async (email: string, password: string) =>
    request<User>('POST', '/auth/login', { email, password }, () => {
      if (
        email.toLowerCase() === 'ajay@urbannest.in' &&
        password === 'Demo@12345'
      ) {
        user = { ...demoUser };
        workspaceBusinessId = demoUser.businessId;
        save('workspace-business', workspaceBusinessId);
        save('user', user);
        return user;
      }
      throw new Error('Invalid email or password. Try the demo account.');
    }),
  register: (data: Record<string, unknown>) =>
    request<User>('POST', '/auth/register', data, () => {
      user = {
        ...user,
        id: Date.now(),
        businessId: Date.now(),
        name: String(data.name),
        email: String(data.email),
        businessName: String(data.businessName),
        verified: false,
      };
      workspaceBusinessId = user.businessId;
      save('workspace-business', workspaceBusinessId);
      properties = [];
      tenants = [];
      records = {};
      rooms = [];
      notifications = [];
      teamMembers = [
        {
          id: user.id,
          name: user.name,
          email: user.email,
          role: 'OWNER',
          enabled: true,
          verified: true,
          status: 'Active',
          propertyIds: [],
        },
      ];
      rolePermissions = {};
      saveTeam();
      subscription = {
        plan: 'Growth',
        cycle: 'MONTHLY',
        status: 'TRIAL',
        trialEnds: new Date(Date.now() + 14 * 86400000).toISOString(),
      };
      invoices = [];
      planRequests = [];
      adminBusinesses = [
        ...adminBusinesses.filter((b) => b.id !== user.businessId),
        {
          id: user.businessId,
          name: user.businessName,
          email: String(data.email),
          plan: 'Growth',
          cycle: 'MONTHLY',
          status: 'TRIAL',
          trialEnds: trialEnd(),
          createdAt: new Date().toISOString(),
        },
      ];
      crmActivities = {};
      crmFollowups = [];
      ledger = [];
      saveSubscription();
      persistCrm();
      save('user', user);
      save('properties', properties);
      save('tenants', tenants);
      save('records', records);
      save('rooms', rooms);
      save('notifications', notifications);
      return user;
    }),
  logout: () =>
    request('POST', '/auth/logout', {}, () => {
      user = { ...demoUser };
      workspaceBusinessId = demoUser.businessId;
      save('workspace-business', workspaceBusinessId);
      save('user', user);
    }),
  forgot: (email: string) =>
    request('POST', '/auth/forgot-password', { email }, () => ({
      message: 'If an account exists, a reset link has been requested.',
    })),
  reset: (token: string, password: string) =>
    request('POST', '/auth/reset-password', { token, password }, () => ({
      message: 'Password reset successfully.',
    })),
  verify: (token: string) =>
    request('POST', '/auth/verify-email', { token }, () => ({
      message: 'Email verified.',
    })),
  acceptInvite: (token: string, password: string) =>
    request<User>('POST', '/auth/accept-invite', { token, password }, () => {
      const member = teamMembers.find((m) =>
        m.inviteToken ? m.inviteToken === token : token === 'demo-' + m.id,
      );
      if (
        !member ||
        member.status === 'Inactive' ||
        member.status === 'Active' ||
        !member.inviteExpires ||
        new Date(member.inviteExpires).getTime() < Date.now()
      )
        throw new Error('Invalid or expired invitation.');
      teamMembers = teamMembers.map((m) =>
        m.id === member.id
          ? {
              ...m,
              enabled: true,
              verified: true,
              status: 'Active',
              inviteToken: undefined,
              inviteExpires: undefined,
            }
          : m,
      );
      saveTeam();
      user = {
        ...user,
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role as User['role'],
        verified: true,
      };
      save('user', user);
      return user;
    }),
};
export const dashboardApi = {
  get: (
    propertyId?: string,
    range = 'This month',
    start?: string,
    end?: string,
  ) =>
    request<Dashboard>(
      'GET',
      `/dashboard?propertyId=${propertyId || ''}&range=${encodeURIComponent(range)}${start ? '&start=' + start : ''}${end ? '&end=' + end : ''}`,
      undefined,
      () => {
        const p = properties.find((p) => String(p.id) === propertyId);
        if (!p) {
          if (user.businessId !== demoUser.businessId)
            return {
              ...demoDashboard,
              properties: properties.length,
              rooms: properties.reduce((s, p) => s + p.rooms, 0),
              beds: properties.reduce((s, p) => s + p.beds, 0),
              occupied: 0,
              available: properties.reduce((s, p) => s + p.beds, 0),
              occupancy: 0,
              revenue: 0,
              pending: 0,
              expenses: 0,
              income: 0,
              collected: 0,
              expected: 0,
              revenueTrend: demoDashboard.revenueTrend.map((x) => ({
                ...x,
                revenue: 0,
                expenses: 0,
              })),
              occupancyTrend: demoDashboard.occupancyTrend.map((x) => ({
                ...x,
                occupancy: 0,
              })),
              collection: [],
              expenseCategories: [],
              recentTenants: tenants,
              transactions: [],
              activities: [],
              complaints: 0,
              renewals: 0,
              checkIns: 0,
              checkOuts: 0,
            };
          const factor =
            range === 'Today'
              ? 0.07
              : range === 'This week'
                ? 0.28
                : range === 'This quarter'
                  ? 2.7
                  : range === 'This year'
                    ? 8.5
                    : range.includes(' – ')
                      ? Math.max(
                          1,
                          (new Date(end || '2026-12-31').getTime() -
                            new Date(start || '2026-12-01').getTime()) /
                            86400000 +
                            1,
                        ) / 30
                      : 1;
          const active = properties.filter((p) => p.status !== 'Archived');
          const beds = active.reduce((s, p) => s + p.beds, 0);
          const occupied = active.reduce((s, p) => s + p.occupied, 0);
          return {
            ...demoDashboard,
            properties: active.length,
            rooms: active.reduce((s, p) => s + p.rooms, 0),
            beds,
            occupied,
            available: beds - occupied,
            occupancy: beds ? Math.round((occupied / beds) * 1000) / 10 : 0,
            revenue: Math.round(
              active.reduce((s, p) => s + p.revenue, 0) * factor,
            ),
            pending: Math.round(demoDashboard.pending * factor),
            expenses: Math.round(demoDashboard.expenses * factor),
            income: Math.round(
              (active.reduce((s, p) => s + p.revenue, 0) -
                demoDashboard.expenses) *
                factor,
            ),
            recentTenants: tenants.slice(0, 4),
            transactions: (records.payments || []).slice(0, 4).map((r) => ({
              id: r.id,
              name: r.name,
              initials: r.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2),
              property: r.property.replace('Urban Nest – ', ''),
              amount: r.amount || 0,
              type: 'Monthly rent',
              status: r.status,
              date: r.date || '',
              method: r.description?.includes('UPI')
                ? 'UPI'
                : r.description?.includes('Bank')
                  ? 'Bank transfer'
                  : 'Cash',
            })),
          };
        }
        const factor = p.beds / 240;
        return {
          ...demoDashboard,
          properties: 1,
          rooms: p.rooms,
          beds: p.beds,
          occupied: p.occupied,
          available: p.beds - p.occupied,
          occupancy: Math.round((p.occupied / p.beds) * 1000) / 10,
          revenue: p.revenue,
          pending: Math.round(demoDashboard.pending * factor),
          expenses: Math.round(demoDashboard.expenses * factor),
          income: p.revenue - Math.round(demoDashboard.expenses * factor),
          revenueTrend: demoDashboard.revenueTrend.map((x) => ({
            ...x,
            revenue: Math.round(x.revenue * factor),
            expenses: Math.round(x.expenses * factor),
          })),
          recentTenants: tenants.filter((t) => t.propertyId === p.id),
        };
      },
    ),
};
export const propertyApi = {
  list: () =>
    request<Property[]>('GET', '/properties', undefined, () => properties),
  create: (data: Partial<Property>) =>
    request<Property>('POST', '/properties', data, () => {
      if (
        properties.some(
          (p) => p.code.toLowerCase() === data.code?.toLowerCase(),
        )
      )
        throw new Error('This property code is already in use.');
      if (
        properties.filter((p) => p.status !== 'Archived').length >=
        (demoPlans.find((p) => p.name === subscription.plan) || demoPlans[1])
          .propertyLimit
      )
        throw new Error(
          'Your plan property limit has been reached. Upgrade to add more.',
        );
      const p = {
        ...data,
        id: id(),
        beds: 0,
        rooms: 0,
        occupied: 0,
        revenue: 0,
        status: 'Active',
        amenities: data.amenities || [],
        image: '/property-1.jpg',
      } as Property;
      properties = [...properties, p];
      auditLog('properties', 'CREATE', p.id, `Created property ${p.name}`);
      save('properties', properties);
      return p;
    }),
  update: (id: number, data: Partial<Property>) =>
    request<Property>('PUT', `/properties/${id}`, data, () => {
      properties = properties.map((p) => (p.id === id ? { ...p, ...data } : p));
      auditLog('properties', 'EDIT', id, `Updated property ${data.name || id}`);
      save('properties', properties);
      return properties.find((p) => p.id === id)!;
    }),
  archive: (id: number) =>
    request('DELETE', `/properties/${id}`, undefined, () => {
      properties = properties.map((p) =>
        p.id === id ? { ...p, status: 'Archived' } : p,
      );
      save('properties', properties);
    }),
};
const staffCount = () => {
  const emails = new Set<string>();
  teamMembers
    .filter(
      (m) =>
        m.role !== 'OWNER' &&
        m.role !== 'SUPER_ADMIN' &&
        m.status !== 'Inactive',
    )
    .forEach((m) => emails.add(m.email.toLowerCase()));
  (records.staff || [])
    .filter((r) => r.status !== 'Inactive')
    .forEach((r) =>
      emails.add(r.email ? r.email.toLowerCase() : 'staff:' + r.id),
    );
  return emails.size;
};
const ensureDemoCapacity = (plan: string, businessId: number) => {
  const p = demoPlans.find((p) => p.name === plan);
  if (!p) throw new Error('Invalid plan.');
  if (
    (businessId === user.businessId || businessId === workspaceBusinessId) &&
    (properties.filter((x) => x.status !== 'Archived').length >
      p.propertyLimit ||
      properties.reduce((s, x) => s + x.beds, 0) > p.bedLimit ||
      staffCount() > p.staffLimit)
  )
    throw new Error(
      'Your current usage exceeds this plan. Reduce usage or choose a higher plan.',
    );
};
const demoBed = (bedId: number) => {
  const room = rooms.find((r) => r.beds.some((b) => b.id === bedId));
  const bed = room?.beds.find((b) => b.id === bedId);
  return { room, bed };
};
export const tenantApi = {
  list: () => request<Tenant[]>('GET', '/tenants', undefined, () => tenants),
  create: (data: Partial<Tenant>) =>
    request<Tenant>('POST', '/tenants', data, () => {
      if (!data.propertyId)
        throw new Error('Select a property for this tenant.');
      if (!data.bedId)
        throw new Error('Select an available bed to check in this tenant.');
      const { room, bed } = demoBed(data.bedId);
      if (
        !room ||
        !bed ||
        room.propertyId !== data.propertyId ||
        bed.status !== 'Available'
      )
        throw new Error('This bed is not available for this property.');
      const t = {
        ...data,
        id: id(),
        status: 'Active',
        joined: data.joined || new Date().toISOString().slice(0, 10),
        room: room.number,
        bed: bed.number,
        roomId: room.id,
      } as Tenant;
      tenants = [t, ...tenants];
      rooms = rooms.map((r) => ({
        ...r,
        beds: r.beds.map((b) =>
          b.id === bed.id
            ? { ...b, status: 'Occupied', tenant: t.name, tenantId: t.id }
            : b,
        ),
      }));
      properties = properties.map((p) =>
        p.id === t.propertyId ? { ...p, occupied: p.occupied + 1 } : p,
      );
      auditLog('tenants', 'CREATE', t.id, `Added tenant ${t.name}`);
      persistCrm();
      return t;
    }),
  update: (id: number, data: Partial<Tenant>) =>
    request<Tenant>('PUT', `/tenants/${id}`, data, () => {
      const old = demoTenant(id);
      if (data.propertyId && data.propertyId !== old.propertyId)
        throw new Error(
          'Tenant property cannot be changed. Check out and create a new stay instead.',
        );
      if (data.status === 'Checked Out' && old.status !== 'Checked Out')
        throw new Error('Use the checkout workflow to check out a tenant.');
      if (
        old.status === 'Checked Out' &&
        data.status &&
        data.status !== 'Checked Out'
      )
        throw new Error('Checked-out tenants cannot be reopened.');
      if (
        old.status === 'Cancelled' &&
        data.status &&
        data.status !== 'Cancelled'
      )
        throw new Error('Cancelled reservations cannot be reopened.');
      if (data.bedId && data.bedId !== old.bedId && old.bedId)
        throw new Error(
          'Release the current stay before moving to another bed.',
        );
      if (data.bedId && data.bedId !== old.bedId) {
        const { room, bed } = demoBed(data.bedId);
        if (
          !room ||
          !bed ||
          room.propertyId !== old.propertyId ||
          bed.status !== 'Available'
        )
          throw new Error('This bed is not available.');
        rooms = rooms.map((r) => ({
          ...r,
          beds: r.beds.map((b) =>
            b.id === bed.id
              ? {
                  ...b,
                  status: 'Occupied',
                  tenant: data.name || old.name,
                  tenantId: id,
                }
              : b,
          ),
        }));
        properties = properties.map((p) =>
          p.id === old.propertyId ? { ...p, occupied: p.occupied + 1 } : p,
        );
        data = { ...data, room: room.number, bed: bed.number, roomId: room.id };
      }
      const t = { ...old, ...data };
      tenants = tenants.map((x) => (x.id === id ? t : x));
      rooms = rooms.map((r) => ({
        ...r,
        beds: r.beds.map((b) =>
          b.tenantId === id ? { ...b, tenant: t.name } : b,
        ),
      }));
      auditLog('tenants', 'EDIT', id, `Updated tenant ${t.name}`);
      persistCrm();
      return t;
    }),
};
export const roomApi = {
  list: (propertyId?: string) =>
    request<Room[]>(
      'GET',
      `/rooms?propertyId=${propertyId || ''}`,
      undefined,
      () =>
        rooms.filter((r) => !propertyId || String(r.propertyId) === propertyId),
    ),
  create: (data: Partial<Room>) =>
    request<Room>('POST', '/rooms', data, () => {
      const plan =
        demoPlans.find((p) => p.name === subscription.plan) || demoPlans[1];
      if (
        properties.reduce((s, p) => s + p.beds, 0) + (data.capacity || 0) >
        plan.bedLimit
      )
        throw new Error(
          'Your plan bed limit has been reached. Upgrade to add more beds.',
        );
      const roomId = id();
      const r = {
        ...data,
        id: roomId,
        beds: Array.from({ length: data.capacity || 1 }, (_, i) => ({
          id: id(),
          number: String.fromCharCode(65 + i),
          status: 'Available',
          roomId,
        })),
      } as Room;
      rooms = [...rooms, r];
      properties = properties.map((p) =>
        p.id === r.propertyId
          ? { ...p, rooms: p.rooms + 1, beds: p.beds + (r.capacity || 0) }
          : p,
      );
      auditLog('rooms', 'CREATE', roomId, `Created room ${r.number}`);
      save('rooms', rooms);
      save('properties', properties);
      return r;
    }),
  updateBed: (id: number, status: string, tenant?: string) =>
    request<Bed>('PATCH', `/beds/${id}`, { status, tenant }, () => {
      if (!['Available', 'Blocked', 'Under Maintenance'].includes(status))
        throw new Error(
          'Use Bookings to reserve and Tenants to check in or out.',
        );
      const { bed } = demoBed(id);
      if (!bed) throw new Error('Bed not found.');
      if (
        bed.tenantId ||
        bed.reservationId ||
        ['Occupied', 'Reserved'].includes(bed.status)
      )
        throw new Error(
          'This bed is linked to a booking or tenant. Use the linked workflow.',
        );
      rooms = rooms.map((r) => ({
        ...r,
        beds: r.beds.map((b) =>
          b.id === id
            ? {
                ...b,
                status,
                tenant: status === 'Available' ? undefined : b.tenant,
              }
            : b,
        ),
      }));
      save('rooms', rooms);
      return {
        ...bed,
        status,
        tenant: status === 'Available' ? undefined : bed.tenant,
      };
    }),
};
const financialRecord = (
  module: string,
  data: Partial<WorkspaceRecord>,
  existing?: WorkspaceRecord,
) => {
  if (
    ['enquiries', 'bookings', 'check-in-out', 'users', 'audit'].includes(module)
  )
    throw new Error('Use the dedicated workflow for this module.');
  if (financialModules.includes(module)) {
    if (!data.amount || data.amount <= 0)
      throw new Error('Enter an amount greater than zero.');
    if (data.reference && referenceExists(data.reference, existing))
      throw new Error('This payment reference already exists.');
    if (
      module === 'invoices' &&
      (records.invoices || []).some(
        (r) =>
          r.id !== existing?.id &&
          referenceKey(r.name) === referenceKey(data.name),
      )
    )
      throw new Error('This invoice number already exists.');
    if (
      data.category &&
      !['Monthly Rent', 'Security Deposit', 'Booking Amount', 'Other'].includes(
        data.category,
      )
    )
      throw new Error('Invalid payment category.');
    if (
      module === 'deposits' &&
      data.category &&
      data.category !== 'Security Deposit'
    )
      throw new Error(
        'Deposit records must use the Security Deposit category.',
      );
  }
  if (data.tenantId) {
    const t = demoTenant(data.tenantId);
    if (data.propertyId && data.propertyId !== t.propertyId)
      throw new Error('Tenant belongs to another property.');
    data = { ...data, propertyId: t.propertyId, property: t.property };
  }
  return data;
};
export const recordApi = {
  list: (module: string) =>
    request<WorkspaceRecord[]>(
      'GET',
      `/records/${module}`,
      undefined,
      () => records[module] || [],
    ),
  create: (module: string, data: Partial<WorkspaceRecord>) =>
    request<WorkspaceRecord>('POST', `/records/${module}`, data, () => {
      data = financialRecord(module, data);
      if (
        module === 'staff' &&
        staffCount() >=
          (demoPlans.find((p) => p.name === subscription.plan) || demoPlans[1])
            .staffLimit
      )
        throw new Error('Your plan staff limit has been reached.');
      let r = {
        ...data,
        id: id(),
        module,
        status:
          data.status ||
          (module === 'deposits'
            ? 'Held'
            : financialModules.includes(module)
              ? 'Pending'
              : 'New'),
        property: data.property || 'All properties',
        date: data.date || new Date().toISOString().slice(0, 10),
      } as WorkspaceRecord;
      if (financialModules.includes(module)) r = syncDemoLedger(r);
      records = { ...records, [module]: [r, ...(records[module] || [])] };
      adjustRevenue(undefined, r);
      auditLog(module, 'CREATE', r.id, `Created ${r.name}`);
      save('records', records);
      save('properties', properties);
      save('ledger', ledger);
      return r;
    }),
  update: (module: string, id: number, data: Partial<WorkspaceRecord>) =>
    request<WorkspaceRecord>('PUT', `/records/${module}/${id}`, data, () => {
      const old = (records[module] || []).find((r) => r.id === id);
      if (!old) throw new Error('Record not found.');
      data = financialRecord(module, data, old);
      let r = { ...old, ...data };
      if (financialModules.includes(module)) r = syncDemoLedger(r, old);
      adjustRevenue(old, r);
      records = {
        ...records,
        [module]: (records[module] || []).map((x) => (x.id === id ? r : x)),
      };
      auditLog(module, 'EDIT', id, `Updated ${r.name}`);
      save('records', records);
      save('properties', properties);
      save('ledger', ledger);
      return r;
    }),
  remove: (module: string, id: number) =>
    request('DELETE', `/records/${module}/${id}`, undefined, () => {
      if (
        ['enquiries', 'bookings', 'check-in-out', 'users', 'audit'].includes(
          module,
        )
      )
        throw new Error('Use the dedicated workflow for this module.');
      const old = (records[module] || []).find((r) => r.id === id);
      if (!old) throw new Error('Record not found.');
      if (financialModules.includes(module)) {
        const entry = ledger.find((e) => e.id === (old.ledgerId || old.id));
        if (entry)
          ledger = ledger.map((e) =>
            e.id === entry.id ? { ...e, status: 'Cancelled' } : e,
          );
        adjustRevenue(old, undefined);
      }
      records = {
        ...records,
        [module]: (records[module] || []).filter((r) => r.id !== id),
      };
      auditLog(module, 'DELETE', id, `Soft-deleted ${old.name}`);
      save('records', records);
      save('properties', properties);
      save('ledger', ledger);
    }),
};

export const notificationApi = {
  list: () =>
    request<Notification[]>(
      'GET',
      '/notifications',
      undefined,
      () => notifications,
    ),
  read: (id: number) =>
    request('PATCH', `/notifications/${id}/read`, {}, () => {
      notifications = notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n,
      );
      save('notifications', notifications);
    }),
  readAll: () =>
    request('POST', '/notifications/read-all', {}, () => {
      notifications = notifications.map((n) => ({ ...n, read: true }));
      save('notifications', notifications);
    }),
};
export const subscriptionApi = {
  request: (plan: string, cycle: string) =>
    request('POST', '/subscription/request', { plan, cycle }, () => {
      if (
        planRequests.some(
          (r) =>
            r.businessId === user.businessId &&
            r.plan === plan &&
            r.cycle === cycle &&
            r.status === 'REQUESTED',
        )
      )
        throw new Error(
          'A request for this plan and cycle is already pending.',
        );
      planRequests = [
        {
          id: id(),
          businessId: user.businessId,
          business: user.businessName,
          plan,
          cycle,
          status: 'REQUESTED',
          createdAt: new Date().toISOString(),
        },
        ...planRequests,
      ];
      demoAdminLog(
        user.businessId,
        'REQUESTED',
        `Plan request for ${plan} · ${cycle}.`,
      );
      saveSubscription();
      return { message: 'Plan change request recorded.' };
    }),
  get: () =>
    request<SubscriptionData>('GET', '/subscription', undefined, () => ({
      current:
        demoPlans.find((p) => p.name === subscription.plan) || demoPlans[1],
      plans: demoPlans,
      subscription: {
        ...subscription,
        daysRemaining:
          subscription.status === 'TRIAL' && subscription.trialEnds
            ? Math.max(
                0,
                Math.ceil(
                  (new Date(subscription.trialEnds).getTime() - Date.now()) /
                    86400000,
                ),
              )
            : undefined,
      },
      usage: {
        properties: properties.filter((p) => p.status !== 'Archived').length,
        beds: properties.reduce((s, p) => s + p.beds, 0),
        staff: staffCount(),
      },
      invoices: invoices.filter((i) => i.businessId === user.businessId),
      provider: 'DEMO',
    })),
  checkout: (plan: string, cycle: string) =>
    request<SubscriptionInvoice>(
      'POST',
      '/subscription/checkout',
      { plan, cycle },
      () => {
        ensureDemoCapacity(plan, user.businessId);
        const p = demoPlans.find((p) => p.name === plan)!;
        const existing = invoices.find(
          (i) =>
            i.businessId === user.businessId &&
            i.plan === plan &&
            i.cycle === cycle &&
            i.status === 'PENDING' &&
            i.provider === 'DEMO',
        );
        if (existing) return existing;
        const i: SubscriptionInvoice = {
          id: id(),
          businessId: user.businessId,
          plan,
          cycle,
          amount: cycle === 'ANNUAL' ? p.annualPrice : p.monthlyPrice,
          currency: 'INR',
          status: 'PENDING',
          provider: 'DEMO',
          createdAt: new Date().toISOString(),
          mode: 'DEMO',
        };
        invoices = [i, ...invoices];
        demoAdminLog(
          user.businessId,
          'INVOICE_CREATED',
          `Invoice SW-${i.id} created for ${plan} · ${cycle}.`,
        );
        saveSubscription();
        return i;
      },
    ),
  verify: (
    invoiceId: number,
    orderId?: string,
    paymentId?: string,
    signature?: string,
  ) =>
    request<SubscriptionInvoice>(
      'POST',
      '/subscription/verify',
      { invoiceId, orderId, paymentId, signature },
      () => {
        const i = invoices.find(
          (i) => i.id === invoiceId && i.businessId === user.businessId,
        );
        if (!i) throw new Error('Invoice not found.');
        if (i.status === 'PAID') return i;
        const paid = {
          ...i,
          status: 'PAID',
          paidAt: new Date().toISOString(),
          reference: 'DEMO-' + i.id,
          notes: 'Local demo payment; no money was charged.',
        };
        invoices = invoices.map((x) => (x.id === i.id ? paid : x));
        subscription = {
          ...subscription,
          plan: i.plan,
          cycle: i.cycle,
          status: 'ACTIVE',
          startsAt: new Date().toISOString(),
          endsAt: new Date(
            Date.now() + (i.cycle === 'ANNUAL' ? 365 : 30) * 86400000,
          ).toISOString(),
          amount: i.amount,
          billingMode: 'PAID',
        };
        adminBusinesses = adminBusinesses.map((b) =>
          b.id === user.businessId
            ? {
                ...b,
                plan: i.plan,
                cycle: i.cycle,
                status: 'ACTIVE',
                billingMode: 'PAID',
                startsAt: subscription.startsAt,
                endsAt: subscription.endsAt,
                amount: i.amount,
              }
            : b,
        );
        demoAdminLog(
          user.businessId,
          'INVOICE_PAID',
          `Invoice SW-${i.id} marked paid in demo; ${i.plan} · ${i.cycle}. No money was charged.`,
        );
        saveSubscription();
        return paid;
      },
    ),
};
const demoAdminLog = (businessId: number, type: string, note: string) => {
  adminActivities = [
    {
      id: id(),
      businessId,
      type,
      note,
      actor: user?.name || 'Platform demo',
      createdAt: new Date().toISOString(),
    },
    ...adminActivities,
  ];
};
const demoBusinessDto = (
  b: AdminBusiness,
  includeUsage = false,
): AdminBusiness => {
  const paid = invoices.filter(
    (i) => i.businessId === b.id && i.status === 'PAID' && i.amount > 0,
  );
  const last = paid
    .map((i) => i.paidAt)
    .filter(Boolean)
    .sort()
    .reverse()[0];
  return {
    ...b,
    status: effectiveStatus(b),
    paid: paid.length > 0,
    paidInvoices: paid.length,
    lifetimePaid: paid.reduce((sum, i) => sum + i.amount, 0),
    pendingInvoices: invoices.filter(
      (i) => i.businessId === b.id && i.status === 'PENDING',
    ).length,
    lastPaidAt: last,
    ...(includeUsage && b.id === workspaceBusinessId
      ? {
          usage: {
            properties: properties.filter((p) => p.status !== 'Archived')
              .length,
            beds: properties.reduce((n, p) => n + p.beds, 0),
            staff: staffCount(),
          },
        }
      : {}),
  };
};
const demoInvoiceDto = (i: SubscriptionInvoice): SubscriptionInvoice => ({
  ...i,
  business:
    adminBusinesses.find((b) => b.id === i.businessId)?.name || i.business,
  businessEmail: adminBusinesses.find((b) => b.id === i.businessId)?.email,
});
const demoBusiness = (businessId: number) => {
  const b = adminBusinesses.find((x) => x.id === businessId);
  if (!b) throw new Error('Business not found.');
  return b;
};
const syncDemoBusiness = (
  businessId: number,
  values: Partial<AdminBusiness>,
) => {
  adminBusinesses = adminBusinesses.map((b) =>
    b.id === businessId ? { ...b, ...values } : b,
  );
  if (businessId === workspaceBusinessId)
    subscription = {
      ...subscription,
      ...values,
      plan: values.plan || subscription.plan,
      cycle: values.cycle || subscription.cycle,
      status: values.status || subscription.status,
    };
};
const demoSubscriber = (businessId: number): AdminSubscriber => {
  const b = demoBusinessDto(demoBusiness(businessId), true);
  const list = invoices
    .filter((i) => i.businessId === businessId)
    .map(demoInvoiceDto);
  const rs = planRequests.filter((r) => r.businessId === businessId);
  const history: AdminActivity[] = adminActivities.filter(
    (a) => a.businessId === businessId,
  );
  if (b.createdAt)
    history.push({
      type: 'REGISTERED',
      note: 'Business registered on Staywise.',
      actor: 'System',
      createdAt: b.createdAt,
    });
  for (const i of list) {
    const number = 'SW-' + i.id;
    if (
      !history.some(
        (a) => a.type === 'INVOICE_CREATED' && a.note.includes(number),
      ) &&
      i.createdAt
    )
      history.push({
        type: 'INVOICE_CREATED',
        note: `Invoice ${number} created for ${i.plan} · ${i.cycle}.`,
        actor: 'System',
        createdAt: i.createdAt,
      });
    if (
      !history.some(
        (a) => a.type === 'INVOICE_PAID' && a.note.includes(number),
      ) &&
      i.status === 'PAID' &&
      i.paidAt
    )
      history.push({
        type: 'INVOICE_PAID',
        note: `Invoice ${number} paid.`,
        actor: 'System',
        createdAt: i.paidAt,
      });
  }
  for (const r of rs) {
    const note = `Plan request for ${r.plan} · ${r.cycle}`;
    if (!history.some((a) => a.type === 'REQUESTED' && a.note.includes(note)))
      history.push({
        type: 'REQUESTED',
        note: note + '.',
        actor: 'System',
        createdAt: r.createdAt,
      });
  }
  return {
    business: b,
    subscription: {
      plan: b.plan,
      cycle: b.cycle,
      status: b.status,
      trialEnds: b.trialEnds,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      graceEnds: b.graceEnds,
      amount: b.amount,
    },
    invoices: list,
    requests: rs,
    activities: history
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100),
  };
};
export const adminApi = {
  overview: () =>
    request<AdminOverview>('GET', '/admin/overview', undefined, () =>
      adminMetrics(adminBusinesses, invoices, planRequests, demoPlans),
    ),
  businesses: () =>
    request<AdminBusiness[]>('GET', '/admin/businesses', undefined, () =>
      adminBusinesses.map((b) => demoBusinessDto(b)),
    ),
  subscriber: (id: number) =>
    request<AdminSubscriber>('GET', `/admin/businesses/${id}`, undefined, () =>
      demoSubscriber(id),
    ),
  requests: () =>
    request<PlanRequest[]>(
      'GET',
      '/admin/requests',
      undefined,
      () => planRequests,
    ),
  invoices: () =>
    request<SubscriptionInvoice[]>('GET', '/admin/invoices', undefined, () =>
      invoices.map(demoInvoiceDto),
    ),
  plans: () =>
    request<Plan[]>('GET', '/admin/plans', undefined, () => demoPlans),
  updatePlan: (name: string, data: Partial<Plan>) =>
    request<Plan>('PUT', `/admin/plans/${name}`, data, () => {
      const p = demoPlans.find((p) => p.name === name);
      if (!p) throw new Error('Invalid plan.');
      if (
        [data.monthlyPrice, data.annualPrice].some(
          (v) => v !== undefined && (!Number.isFinite(v) || v < 0),
        )
      )
        throw new Error('Price cannot be negative.');
      if (
        [data.propertyLimit, data.bedLimit, data.staffLimit].some(
          (v) => v !== undefined && (!Number.isInteger(v) || v < 1),
        )
      )
        throw new Error('Limit must be positive.');
      Object.assign(p, data);
      saveSubscription();
      return p;
    }),
  requestStatus: (id: number, status: string) =>
    request('PATCH', `/admin/requests/${id}`, { status }, () => {
      const r = planRequests.find((r) => r.id === id);
      if (!r) throw new Error('Request not found.');
      if (!['APPROVED', 'REJECTED'].includes(status))
        throw new Error('Invalid request status.');
      if (r.status !== 'REQUESTED') {
        if (r.status === status)
          return { message: 'Plan request already updated.' };
        throw new Error('This request has already been reviewed.');
      }
      planRequests = planRequests.map((x) =>
        x.id === id ? { ...x, status } : x,
      );
      demoAdminLog(
        r.businessId,
        'REQUEST_' + status,
        `Plan request for ${r.plan} · ${r.cycle} ${status.toLowerCase()}. Approval does not activate access or confirm payment.`,
      );
      saveSubscription();
      return { message: 'Plan request updated.' };
    }),
  suspend: (id: number, suspend: boolean, reason = '') =>
    request(
      'PATCH',
      `/admin/businesses/${id}/${suspend ? 'suspend' : 'resume'}`,
      { reason },
      () => {
        const b = demoBusiness(id);
        if (suspend ? b.status === 'SUSPENDED' : b.status !== 'SUSPENDED')
          return {};
        const current = effectiveStatus(b);
        const previous =
          b.previousStatus ||
          (b.trialEnds && !subscriberPaid(b, invoices)
            ? 'TRIAL'
            : subscriberPaid(b, invoices)
              ? 'ACTIVE'
              : 'EXPIRED');
        syncDemoBusiness(
          id,
          suspend
            ? { status: 'SUSPENDED', previousStatus: current }
            : { status: previous, previousStatus: undefined },
        );
        demoAdminLog(
          id,
          suspend ? 'SUSPENDED' : 'RESUMED',
          `${suspend ? 'Business access suspended.' : 'Business access resumed to ' + effectiveStatus(demoBusiness(id)) + '.'}${reason ? ' ' + reason : ''}`,
        );
        saveSubscription();
        return {};
      },
    ),
  activate: (
    id: number,
    plan: string,
    cycle: string,
    days: number,
    reason = '',
  ) =>
    request(
      'POST',
      `/admin/businesses/${id}/subscription`,
      { plan, cycle, days, reason },
      () => {
        const b = demoBusiness(id);
        if (b.status === 'SUSPENDED')
          throw new Error('Resume the business before granting access.');
        if (!Number.isInteger(days) || days < 1 || days > 3660)
          throw new Error('Activation days must be between 1 and 3660.');
        ensureDemoCapacity(plan, id);
        const now = new Date();
        const ends = new Date(now.getTime() + days * 86400000).toISOString();
        syncDemoBusiness(id, {
          plan,
          cycle,
          status: 'ACTIVE',
          billingMode: 'COMP',
          startsAt: now.toISOString(),
          endsAt: ends,
          graceEnds: new Date(
            new Date(ends).getTime() + 3 * 86400000,
          ).toISOString(),
          amount: 0,
          previousStatus: undefined,
        });
        demoAdminLog(
          id,
          'ACCESS_GRANTED',
          `Complimentary access granted: ${plan} · ${cycle} for ${days} days. No payment recorded.${reason ? ' ' + reason : ''}`,
        );
        saveSubscription();
        return {};
      },
    ),
  extendTrial: (id: number, days: number, reason: string) =>
    request('POST', `/admin/businesses/${id}/trial`, { days, reason }, () => {
      const b = demoBusiness(id);
      if (b.status === 'SUSPENDED')
        throw new Error('Resume the business before extending a trial.');
      if (subscriberPaid(b, invoices))
        throw new Error(
          'This business has paid invoices; grant access or confirm a new payment instead of extending a trial.',
        );
      if (!['TRIAL', 'EXPIRED'].includes(effectiveStatus(b)))
        throw new Error(
          'Only trial or expired businesses can receive a trial extension.',
        );
      if (!Number.isInteger(days) || days < 1 || days > 90)
        throw new Error('Trial extension must be between 1 and 90 days.');
      if (!reason.trim())
        throw new Error('A reason is required to extend a trial.');
      const base =
        b.trialEnds && new Date(b.trialEnds).getTime() > Date.now()
          ? new Date(b.trialEnds).getTime()
          : Date.now();
      syncDemoBusiness(id, {
        status: 'TRIAL',
        billingMode: 'TRIAL',
        trialEnds: new Date(base + days * 86400000).toISOString(),
        endsAt: undefined,
        graceEnds: undefined,
        amount: 0,
        previousStatus: undefined,
      });
      demoAdminLog(
        id,
        'TRIAL_EXTENDED',
        `Free trial extended by ${days} days. ${reason.trim()}`,
      );
      saveSubscription();
      return {};
    }),
  createInvoice: (id: number, plan: string, cycle: string) =>
    request('POST', `/admin/businesses/${id}/invoices`, { plan, cycle }, () => {
      const b = demoBusiness(id);
      ensureDemoCapacity(plan, id);
      const p = demoPlans.find((p) => p.name === plan);
      if (!p) throw new Error('Invalid plan.');
      const i: SubscriptionInvoice = {
        id: nextId++,
        businessId: id,
        business: b.name,
        plan,
        cycle,
        amount: cycle === 'ANNUAL' ? p.annualPrice : p.monthlyPrice,
        currency: 'INR',
        status: 'PENDING',
        provider: 'MANUAL',
        createdAt: new Date().toISOString(),
      };
      invoices = [i, ...invoices];
      demoAdminLog(
        id,
        'INVOICE_CREATED',
        `Invoice SW-${i.id} created by platform admin for ${plan} · ${cycle}.`,
      );
      saveSubscription();
      return demoInvoiceDto(i);
    }),
  markPaid: (invoiceId: number, reference: string, notes = '') =>
    request(
      'POST',
      `/admin/invoices/${invoiceId}/paid`,
      { reference, notes },
      () => {
        const target = invoices.find((i) => i.id === invoiceId);
        if (!target) throw new Error('Invoice not found.');
        if (target.status === 'PAID') return demoInvoiceDto(target);
        if (target.status !== 'PENDING')
          throw new Error('Only pending invoices can be paid.');
        if (!reference.trim())
          throw new Error('A payment reference is required.');
        if (
          invoices.some(
            (i) =>
              i.id !== invoiceId &&
              i.reference?.toUpperCase() === reference.trim().toUpperCase(),
          )
        )
          throw new Error(
            'This payment reference is already linked to another invoice.',
          );
        if (target.businessId)
          ensureDemoCapacity(target.plan, target.businessId);
        const paid = {
          ...target,
          status: 'PAID',
          reference: reference.trim().toUpperCase(),
          notes: notes || 'Manually verified by platform admin',
          paidAt: new Date().toISOString(),
        };
        invoices = invoices.map((i) => (i.id === invoiceId ? paid : i));
        if (target.businessId) {
          const b = demoBusiness(target.businessId);
          const now = Date.now();
          let start = now;
          if (
            b.endsAt &&
            new Date(b.endsAt).getTime() > now &&
            b.plan === target.plan &&
            b.cycle === target.cycle &&
            ['ACTIVE', 'PAST_DUE', 'CANCELLED'].includes(effectiveStatus(b))
          )
            start = new Date(b.endsAt).getTime();
          const ends = new Date(
            start + (target.cycle === 'ANNUAL' ? 365 : 30) * 86400000,
          ).toISOString();
          syncDemoBusiness(target.businessId, {
            plan: target.plan,
            cycle: target.cycle,
            status: b.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
            billingMode: 'PAID',
            previousStatus: b.status === 'SUSPENDED' ? 'ACTIVE' : undefined,
            startsAt: new Date(start).toISOString(),
            endsAt: ends,
            graceEnds: new Date(
              new Date(ends).getTime() + 3 * 86400000,
            ).toISOString(),
            amount: target.amount,
          });
          demoAdminLog(
            target.businessId,
            'INVOICE_PAID',
            `Invoice SW-${target.id} marked paid; ${target.plan} · ${target.cycle}. Reference: ${reference.trim().toUpperCase()}.${b.status === 'SUSPENDED' ? ' Access remains suspended until resumed.' : ''}`,
          );
        }
        saveSubscription();
        return demoInvoiceDto(paid);
      },
    ),
};
export const crmApi = {
  leads: () =>
    request<Lead[]>('GET', '/crm/leads', undefined, () =>
      (records.enquiries || []).map(leadDto),
    ),
  overview: (property?: string) =>
    request<CrmOverview>(
      'GET',
      `/crm/overview${property ? '?propertyId=' + encodeURIComponent(property) : ''}`,
      undefined,
      () => demoCrmOverview(property),
    ),
  lead: (id: number) =>
    request<Lead>('GET', `/crm/leads/${id}`, undefined, () =>
      leadDto(demoLead(id)),
    ),
  assignees: () =>
    request<CrmAssignee[]>('GET', '/crm/assignees', undefined, () =>
      teamMembers
        .filter((m) => m.enabled)
        .map((m) => ({
          id: m.id,
          name: m.name,
          role: m.role,
          propertyIds: m.propertyIds,
        })),
    ),
  create: (data: Partial<Lead>) =>
    request<Lead>(
      'POST',
      '/crm/leads',
      { ...data, notes: data.description },
      () => {
        const phone = normalizePhone(data.phone || '');
        if (phone.length < 10 || phone.length > 12)
          throw new Error('Enter a valid mobile number.');
        const duplicate = (records.enquiries || []).find(
          (r) => normalizePhone(r.phone || '') === phone,
        );
        if (duplicate)
          throw new Error(
            `An enquiry already exists for this mobile number (ID ${duplicate.id}).`,
          );
        if (data.priority && !['Low', 'Medium', 'High'].includes(data.priority))
          throw new Error('Invalid enquiry priority.');
        demoCrmProperty(data.propertyId);
        demoAssignee(data.assignedUserId, data.propertyId);
        const r: WorkspaceRecord = {
          id: id(),
          module: 'enquiries',
          name: data.name || '',
          phone: data.phone,
          email: data.email,
          propertyId: data.propertyId,
          property:
            properties.find((p) => p.id === data.propertyId)?.name ||
            'All properties',
          status: 'New Enquiry',
          amount: data.budget,
          date: new Date().toISOString().slice(0, 10),
          description: data.description,
          source: data.source || 'Manual',
          priority: data.priority || 'Medium',
          assignedUserId: data.assignedUserId,
          assignee:
            teamMembers.find((m) => m.id === data.assignedUserId)?.name ||
            data.assignee,
        };
        records = { ...records, enquiries: [r, ...(records.enquiries || [])] };
        event(r.id, undefined, 'System', 'Enquiry created');
        auditLog('enquiries', 'CREATE', r.id, `Created enquiry ${r.name}`);
        persistCrm();
        return leadDto(r);
      },
    ),
  update: (id: number, data: Partial<Lead>) =>
    request<Lead>(
      'PUT',
      `/crm/leads/${id}`,
      { ...data, notes: data.description },
      () => {
        const old = demoLead(id);
        const phone = normalizePhone(data.phone || old.phone || '');
        if (phone.length < 10 || phone.length > 12)
          throw new Error('Enter a valid mobile number.');
        if (
          (records.enquiries || []).some(
            (r) => r.id !== id && normalizePhone(r.phone || '') === phone,
          )
        )
          throw new Error(
            'This mobile number already belongs to another enquiry.',
          );
        if (
          old.status === 'Booking Confirmed' &&
          data.propertyId &&
          old.propertyId !== data.propertyId
        )
          throw new Error(
            'Cancel the confirmed booking before changing the enquiry property.',
          );
        if (data.priority && !['Low', 'Medium', 'High'].includes(data.priority))
          throw new Error('Invalid enquiry priority.');
        demoCrmProperty(data.propertyId ?? old.propertyId);
        demoAssignee(data.assignedUserId, data.propertyId ?? old.propertyId);
        let r = {
          ...old,
          ...data,
          amount: data.budget ?? old.amount,
          phone: data.phone ?? old.phone,
          property:
            properties.find((p) => p.id === data.propertyId)?.name ||
            old.property,
          assignee: data.assignedUserId
            ? teamMembers.find((m) => m.id === data.assignedUserId)?.name
            : undefined,
        };
        if (data.status)
          r = {
            ...r,
            ...changeDemoStage(
              old,
              data.status as LeadStage,
              data.lostReason ?? old.lostReason,
            ),
          };
        records = {
          ...records,
          enquiries: records.enquiries.map((x) => (x.id === id ? r : x)),
        };
        auditLog('enquiries', 'EDIT', id, `Updated enquiry ${r.name}`);
        persistCrm();
        return leadDto(r);
      },
    ),
  stage: (id: number, status: LeadStage, lostReason?: string) =>
    request<Lead>(
      'PATCH',
      `/crm/leads/${id}/stage`,
      { status, lostReason },
      () => {
        const old = demoLead(id);
        const r = changeDemoStage(old, status, lostReason ?? old.lostReason);
        records = {
          ...records,
          enquiries: records.enquiries.map((x) => (x.id === id ? r : x)),
        };
        auditLog('enquiries', 'EDIT', id, `Updated enquiry ${r.name}`);
        persistCrm();
        return leadDto(r);
      },
    ),
  activity: (leadId: number, type: string, note: string) =>
    request<CrmActivity>(
      'POST',
      `/crm/leads/${leadId}/activities`,
      { type, note },
      () => {
        demoLead(leadId);
        if (
          !['Call', 'WhatsApp', 'Email', 'Visit', 'Note', 'System'].includes(
            type,
          )
        )
          throw new Error('Invalid activity type.');
        if (!note.trim()) throw new Error('Activity note is required.');
        const a = event(leadId, undefined, type, note.trim());
        persistCrm();
        return a;
      },
    ),
  followup: (
    leadId: number,
    dueAt: string,
    note: string,
    assignedUserId?: number,
  ) =>
    request<Followup>(
      'POST',
      `/crm/leads/${leadId}/followups`,
      { dueAt, note, assignedUserId },
      () => {
        const lead = demoLead(leadId);
        if (['Converted', 'Lost'].includes(lead.status))
          throw new Error(
            'Follow-ups cannot be scheduled for a closed enquiry.',
          );
        if (
          !Number.isFinite(new Date(dueAt).getTime()) ||
          new Date(dueAt).getTime() < Date.now() - 60000
        )
          throw new Error('Follow-up date must be in the future.');
        const owner =
          assignedUserId === 0
            ? undefined
            : (assignedUserId ?? lead.assignedUserId);
        demoAssignee(owner, lead.propertyId);
        const f = {
          id: id(),
          leadId,
          dueAt,
          note,
          assignedUserId: owner,
          status: 'OPEN',
        };
        crmFollowups = [...crmFollowups, f];
        event(leadId, undefined, 'System', `Follow-up scheduled for ${dueAt}`);
        persistCrm();
        return followupDto(f);
      },
    ),
  followups: () =>
    request<Followup[]>('GET', '/crm/followups', undefined, () =>
      crmFollowups
        .filter((f) => f.status === 'OPEN')
        .sort(
          (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
        )
        .map(followupDto),
    ),
  complete: (followupId: number) =>
    request<Followup>(
      'POST',
      `/crm/followups/${followupId}/complete`,
      {},
      () => {
        const f = demoFollowup(followupId);
        if (f.status !== 'OPEN') return followupDto(f);
        const done = {
          ...f,
          status: 'DONE',
          completedAt: new Date().toISOString(),
        };
        crmFollowups = crmFollowups.map((x) =>
          x.id === followupId ? done : x,
        );
        event(f.leadId, undefined, 'System', 'Follow-up completed');
        persistCrm();
        return followupDto(done);
      },
    ),
  reschedule: (
    followupId: number,
    dueAt: string,
    note: string,
    assignedUserId?: number,
  ) =>
    request<Followup>(
      'PATCH',
      `/crm/followups/${followupId}`,
      { dueAt, note, assignedUserId },
      () => {
        const f = demoFollowup(followupId);
        if (f.status !== 'OPEN')
          throw new Error('Only open follow-ups can be rescheduled.');
        if (
          !Number.isFinite(new Date(dueAt).getTime()) ||
          new Date(dueAt).getTime() < Date.now() - 60000
        )
          throw new Error('Follow-up date must be in the future.');
        const owner =
          assignedUserId === 0
            ? undefined
            : (assignedUserId ?? f.assignedUserId);
        demoAssignee(owner, demoLead(f.leadId).propertyId);
        const next = { ...f, dueAt, note, assignedUserId: owner };
        crmFollowups = crmFollowups.map((x) =>
          x.id === followupId ? next : x,
        );
        event(
          f.leadId,
          undefined,
          'System',
          `Follow-up rescheduled for ${dueAt}`,
        );
        persistCrm();
        return followupDto(next);
      },
    ),
  cancelFollowup: (followupId: number) =>
    request<Followup>('POST', `/crm/followups/${followupId}/cancel`, {}, () => {
      const f = demoFollowup(followupId);
      if (f.status !== 'OPEN') return followupDto(f);
      const next = { ...f, status: 'CANCELLED' };
      crmFollowups = crmFollowups.map((x) => (x.id === followupId ? next : x));
      event(f.leadId, undefined, 'System', 'Follow-up cancelled');
      persistCrm();
      return followupDto(next);
    }),
  bookings: () =>
    request<Booking[]>('GET', '/crm/bookings', undefined, () =>
      (records.bookings || []).map(bookingDto),
    ),
  book: (data: {
    leadId: number;
    propertyId: number;
    bedId: number;
    date: string;
    amount?: number;
    notes?: string;
  }) =>
    request<Booking>('POST', '/crm/bookings', data, () => {
      const lead = demoLead(data.leadId);
      demoCrmProperty(data.propertyId);
      if (lead.status === 'Booking Confirmed')
        throw new Error('This enquiry already has a confirmed booking.');
      if (lead.propertyId && lead.propertyId !== data.propertyId)
        throw new Error(
          'The booking property must match the enquiry property.',
        );
      if (['Converted', 'Lost'].includes(lead.status))
        throw new Error('This enquiry is closed.');
      if (
        (records.bookings || []).some(
          (b) => b.leadId === data.leadId && b.status === 'Confirmed',
        )
      )
        throw new Error('This enquiry already has a confirmed booking.');
      const room = rooms.find(
        (r) =>
          r.propertyId === data.propertyId &&
          r.beds.some((b) => b.id === data.bedId),
      );
      const bed = room?.beds.find((b) => b.id === data.bedId);
      if (!bed || bed.status !== 'Available')
        throw new Error('This bed is not available.');
      const b: WorkspaceRecord = {
        id: id(),
        module: 'bookings',
        name: lead.name,
        status: 'Confirmed',
        leadId: data.leadId,
        bedId: data.bedId,
        propertyId: data.propertyId,
        property: properties.find((p) => p.id === data.propertyId)?.name || '',
        date: data.date,
        amount: data.amount || 0,
        description: data.notes,
      };
      records = {
        ...records,
        bookings: [b, ...(records.bookings || [])],
        enquiries: records.enquiries.map((x) =>
          x.id === data.leadId
            ? {
                ...x,
                status: 'Booking Confirmed',
                propertyId: x.propertyId ?? data.propertyId,
                property: x.propertyId
                  ? x.property
                  : properties.find((p) => p.id === data.propertyId)?.name ||
                    x.property,
              }
            : x,
        ),
      };
      rooms = rooms.map((r) => ({
        ...r,
        beds: r.beds.map((x) =>
          x.id === data.bedId
            ? {
                ...x,
                status: 'Reserved',
                tenant: lead.name,
                reservationId: b.id,
              }
            : x,
        ),
      }));
      event(data.leadId, undefined, 'System', 'Bed reserved');
      auditLog('bookings', 'CREATE', b.id, `Reserved bed for ${lead.name}`);
      persistCrm();
      return bookingDto(b);
    }),
  cancel: (bookingId: number) =>
    request<Booking>('POST', `/crm/bookings/${bookingId}/cancel`, {}, () => {
      const b = (records.bookings || []).find((x) => x.id === bookingId);
      if (!b) throw new Error('Booking not found.');
      if (b.status === 'Converted')
        throw new Error('A converted booking cannot be cancelled.');
      if (b.status === 'Cancelled') return bookingDto(b);
      if (b.tenantId)
        tenants = tenants.map((t) =>
          t.id === b.tenantId && t.status === 'Reserved'
            ? { ...t, status: 'Cancelled' }
            : t,
        );
      rooms = rooms.map((r) => ({
        ...r,
        beds: r.beds.map((x) =>
          x.reservationId === bookingId && x.status === 'Reserved'
            ? {
                ...x,
                status: 'Available',
                tenant: undefined,
                tenantId: undefined,
                reservationId: undefined,
              }
            : x,
        ),
      }));
      records = {
        ...records,
        bookings: records.bookings.map((x) =>
          x.id === bookingId ? { ...x, status: 'Cancelled' } : x,
        ),
      };
      if (b.leadId) {
        records = {
          ...records,
          enquiries: (records.enquiries || []).map((x) =>
            x.id === b.leadId
              ? {
                  ...x,
                  status:
                    x.status === 'Booking Confirmed' ? 'Interested' : x.status,
                  tenantId:
                    b.tenantId && x.tenantId === b.tenantId
                      ? undefined
                      : x.tenantId,
                }
              : x,
          ),
        };
        event(Number(b.leadId), undefined, 'System', 'Booking cancelled');
      }
      auditLog('bookings', 'EDIT', bookingId, `Cancelled booking ${b.name}`);
      persistCrm();
      return bookingDto({ ...b, status: 'Cancelled' });
    }),
  convert: (
    leadId: number,
    bookingId: number,
    joined: string,
    rent?: number,
    deposit?: number,
  ) =>
    request<Tenant>(
      'POST',
      `/crm/leads/${leadId}/convert`,
      { bookingId, joined, rent, deposit },
      () => {
        const lead = demoLead(leadId);
        if (lead.tenantId) {
          const existing = tenants.find((t) => t.id === lead.tenantId);
          if (existing) {
            if (
              !(records.bookings || []).some(
                (b) =>
                  b.id === bookingId &&
                  b.leadId === leadId &&
                  b.tenantId === existing.id,
              )
            )
              throw new Error(
                'This enquiry is already linked to another booking.',
              );
            if (existing.status !== 'Reserved') return existing;
          }
        }
        const b = (records.bookings || []).find(
          (x) =>
            x.id === bookingId &&
            x.leadId === leadId &&
            x.status === 'Confirmed',
        );
        if (!b)
          throw new Error('A confirmed booking for this enquiry is required.');
        const room = rooms.find((r) => r.beds.some((x) => x.id === b.bedId));
        const bed = room?.beds.find((x) => x.id === b.bedId);
        if (
          !bed ||
          bed.status !== 'Reserved' ||
          bed.reservationId !== bookingId
        )
          throw new Error('This bed is no longer reserved for this booking.');
        const reserved = b.tenantId
          ? tenants.find((t) => t.id === b.tenantId)
          : undefined;
        if (
          reserved &&
          (reserved.status !== 'Reserved' ||
            reserved.propertyId !== b.propertyId ||
            reserved.bedId !== bed.id ||
            bed.tenantId !== reserved.id)
        )
          throw new Error('This booking is linked to a different stay.');
        const t: Tenant = {
          id: reserved?.id || id(),
          name: lead.name,
          phone: lead.phone || '',
          email: lead.email || '',
          property: b.property,
          propertyId: b.propertyId,
          room: room!.number,
          bed: bed.number,
          roomId: room!.id,
          bedId: bed.id,
          status: 'Active',
          rent: rent ?? reserved?.rent ?? room!.rent,
          deposit:
            deposit ??
            reserved?.deposit ??
            (properties.find((p) => p.id === b.propertyId)?.deposit || 0),
          joined,
        };
        tenants = reserved
          ? tenants.map((x) => (x.id === t.id ? t : x))
          : [t, ...tenants];
        rooms = rooms.map((r) => ({
          ...r,
          beds: r.beds.map((x) =>
            x.id === bed.id
              ? {
                  ...x,
                  status: 'Occupied',
                  tenant: t.name,
                  tenantId: t.id,
                  reservationId: undefined,
                }
              : x,
          ),
        }));
        properties = properties.map((p) =>
          p.id === b.propertyId ? { ...p, occupied: p.occupied + 1 } : p,
        );
        records = {
          ...records,
          bookings: records.bookings.map((x) =>
            x.id === bookingId
              ? { ...x, status: 'Converted', tenantId: t.id }
              : x,
          ),
          enquiries: records.enquiries.map((x) =>
            x.id === leadId ? { ...x, status: 'Converted', tenantId: t.id } : x,
          ),
        };
        crmFollowups = crmFollowups.map((f) =>
          f.leadId === leadId && f.status === 'OPEN'
            ? { ...f, status: 'CANCELLED' }
            : f,
        );
        event(
          leadId,
          t.id,
          'System',
          'Enquiry converted and tenant checked in',
        );
        auditLog('tenants', 'CREATE', t.id, `Checked in ${t.name}`);
        persistCrm();
        return t;
      },
    ),
  profile: (tenantId: number) =>
    request<TenantProfile>('GET', `/crm/tenants/${tenantId}`, undefined, () => {
      const t = demoTenant(tenantId);
      const linked = (module: string) =>
        (records[module] || []).filter(
          (r) =>
            r.tenantId === tenantId ||
            (r.tenantId == null &&
              r.propertyId === t.propertyId &&
              (r.name === t.name || r.description?.includes(t.name))),
        );
      const paymentRows = linked('payments')
        .filter((r) => !ledger.some((e) => e.id === (r.ledgerId || r.id)))
        .map((r) => ({
          id: r.id,
          category: r.category || 'Monthly Rent',
          status: r.status,
          amount: r.amount || 0,
          date: r.date || '',
          method: r.method || (r.description?.includes('UPI') ? 'UPI' : ''),
          reference: r.reference,
          notes: r.description,
        }));
      const depositRows = linked('deposits')
        .filter((r) => !ledger.some((e) => e.id === (r.ledgerId || r.id)))
        .map((r) => ({
          id: r.id,
          category: r.category || 'Security Deposit',
          status: r.status,
          amount: r.amount || 0,
          date: r.date || '',
          method: r.method,
          reference: r.reference,
          notes: r.description,
        }));
      const inLedger = (e: LedgerItem, module: string) =>
        e.tenantId === tenantId ||
        (e.tenantId == null &&
          String(e.notes || '').includes('tenant:' + tenantId)) ||
        linked(module).some((r) => r.ledgerId === e.id);
      return {
        ...t,
        lead: (records.enquiries || [])
          .filter((r) => r.tenantId === tenantId)
          .map(leadDto)[0],
        activities: [
          ...(crmActivities['tenant-' + tenantId] || []),
          ...(records.enquiries || [])
            .filter((r) => r.tenantId === tenantId)
            .flatMap((r) => crmActivities['lead-' + r.id] || []),
        ]
          .filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i)
          .sort((a, b) => b.id - a.id),
        payments: [
          ...ledger.filter(
            (x) => x.category !== 'Security Deposit' && inLedger(x, 'payments'),
          ),
          ...paymentRows,
        ],
        deposits: [
          ...ledger.filter(
            (x) => x.category === 'Security Deposit' && inLedger(x, 'deposits'),
          ),
          ...depositRows,
        ],
        bookings: linked('bookings').map(bookingDto),
        complaints: linked('complaints'),
        agreements: linked('agreements'),
        documents: linked('documents'),
        visitors: linked('visitors'),
      };
    }),
  checkout: (
    tenantId: number,
    date: string,
    deductions: number,
    refund: number,
    notes: string,
  ) =>
    request<Tenant>(
      'POST',
      `/crm/tenants/${tenantId}/checkout`,
      { date, deductions, refund, notes },
      () => {
        const t = demoTenant(tenantId);
        if (t.status === 'Checked Out')
          throw new Error('Tenant is already checked out.');
        if (['Reserved', 'Cancelled'].includes(t.status))
          throw new Error(
            'Use Bookings to cancel a reservation before check-in.',
          );
        if (deductions + refund > t.deposit)
          throw new Error(
            'Refund plus deductions cannot exceed the security deposit.',
          );
        if (date < t.joined)
          throw new Error('Checkout cannot be before joining date.');
        const updated = { ...t, status: 'Checked Out', checkout: date };
        tenants = tenants.map((x) => (x.id === tenantId ? updated : x));
        const occupiedRoom = rooms.find((r) =>
          r.beds.some(
            (b) => b.tenantId === tenantId && b.status === 'Occupied',
          ),
        );
        rooms = rooms.map((r) => ({
          ...r,
          beds: r.beds.map((b) =>
            b.tenantId === tenantId
              ? {
                  ...b,
                  status: 'Available',
                  tenant: undefined,
                  tenantId: undefined,
                  reservationId: undefined,
                }
              : b,
          ),
        }));
        records = {
          ...records,
          bookings: (records.bookings || []).map((b) =>
            b.tenantId === tenantId && b.status === 'Confirmed'
              ? { ...b, status: 'Cancelled' }
              : b,
          ),
        };
        if (occupiedRoom)
          properties = properties.map((p) =>
            p.id === occupiedRoom.propertyId
              ? { ...p, occupied: Math.max(0, p.occupied - 1) }
              : p,
          );
        if (deductions > 0) {
          const e = {
            id: id(),
            tenantId,
            propertyId: t.propertyId,
            category: 'Security Deposit',
            status: 'Adjusted',
            amount: deductions,
            date,
            notes: `tenant:${tenantId} ${notes || ''}`,
          };
          ledger = [e, ...ledger];
          const r: WorkspaceRecord = {
            id: e.id,
            ledgerId: e.id,
            module: 'deposits',
            category: 'Security Deposit',
            name: t.name,
            status: 'Adjusted',
            property: t.property,
            propertyId: t.propertyId,
            tenantId: t.id,
            amount: deductions,
            date,
            description: notes,
          };
          records = { ...records, deposits: [r, ...(records.deposits || [])] };
        }
        if (refund > 0) {
          const e = {
            id: id(),
            tenantId,
            propertyId: t.propertyId,
            category: 'Security Deposit',
            status: 'Refunded',
            amount: refund,
            date,
            notes: `tenant:${tenantId} ${notes || ''}`,
          };
          ledger = [e, ...ledger];
          const r: WorkspaceRecord = {
            id: e.id,
            ledgerId: e.id,
            module: 'deposits',
            category: 'Security Deposit',
            name: t.name,
            status: 'Refunded',
            property: t.property,
            propertyId: t.propertyId,
            tenantId: t.id,
            amount: refund,
            date,
            description: notes,
          };
          records = { ...records, deposits: [r, ...(records.deposits || [])] };
        }
        event(
          undefined,
          tenantId,
          'System',
          `Checked out; refund ${refund}, deductions ${deductions}`,
        );
        auditLog('tenants', 'EDIT', tenantId, `Checked out ${t.name}`);
        persistCrm();
        return updated;
      },
    ),
  payment: (data: {
    tenantId: number;
    amount: number;
    category: string;
    status: string;
    date: string;
    method?: string;
    reference?: string;
    notes?: string;
  }) =>
    request<LedgerItem>('POST', '/crm/payments', data, () => {
      const t = demoTenant(data.tenantId);
      if (data.reference && referenceExists(data.reference))
        throw new Error('This payment reference already exists.');
      const e = {
        id: id(),
        tenantId: data.tenantId,
        propertyId: t.propertyId,
        category: data.category,
        status:
          data.category === 'Security Deposit' && data.status === 'Paid'
            ? 'Held'
            : data.status,
        amount: data.amount,
        date: data.date,
        method: data.method,
        reference: data.reference,
        notes: `tenant:${data.tenantId} ${data.notes || ''}`,
      };
      ledger = [e, ...ledger];
      const r: WorkspaceRecord = {
        id: e.id,
        ledgerId: e.id,
        module: data.category === 'Security Deposit' ? 'deposits' : 'payments',
        category: data.category,
        method: data.method,
        reference: data.reference,
        name: t.name,
        status:
          data.category === 'Security Deposit' && data.status === 'Paid'
            ? 'Held'
            : data.status,
        property: t.property,
        propertyId: t.propertyId,
        tenantId: t.id,
        amount: data.amount,
        date: data.date,
        description: `${data.category} • ${data.method || ''} ${data.reference || ''}`,
      };
      records = { ...records, [r.module]: [r, ...(records[r.module] || [])] };
      if (
        data.category !== 'Security Deposit' &&
        data.category !== 'Booking Amount' &&
        data.status === 'Paid'
      )
        properties = properties.map((p) =>
          p.id === t.propertyId
            ? { ...p, revenue: p.revenue + data.amount }
            : p,
        );
      event(
        undefined,
        t.id,
        'System',
        `${data.category} recorded as ${data.status}: ${data.amount}`,
      );
      auditLog(
        'payments',
        'CREATE',
        e.id,
        `Recorded ${data.category} for ${t.name}`,
      );
      persistCrm();
      return e;
    }),
};
export const teamApi = {
  list: () =>
    request<TeamMember[]>('GET', '/team', undefined, () =>
      teamMembers.map(({ inviteToken, ...member }) => member),
    ),
  invite: (data: Partial<TeamMember>) =>
    request<TeamMember>('POST', '/team/invite', data, () => {
      if (
        teamMembers.some(
          (m) => m.email.toLowerCase() === String(data.email).toLowerCase(),
        )
      )
        throw new Error('An account with this email already exists.');
      if (data.role !== 'BUSINESS_ADMIN' && !data.propertyIds?.length)
        throw new Error('Assign at least one property to this staff member.');
      const limit = (
        demoPlans.find((p) => p.name === subscription.plan) || demoPlans[1]
      ).staffLimit;
      if (
        staffCount() >= limit &&
        !(records.staff || []).some(
          (r) => r.email?.toLowerCase() === String(data.email).toLowerCase(),
        )
      )
        throw new Error(
          'Your plan staff limit has been reached. Upgrade to invite more staff.',
        );
      const m: TeamMember = {
        id: id(),
        name: data.name || '',
        email: data.email || '',
        role: data.role || 'PROPERTY_MANAGER',
        propertyIds: data.propertyIds || [],
        enabled: false,
        verified: false,
        status: 'Invited',
        inviteExpires: new Date(Date.now() + 7 * 86400000).toISOString(),
        delivery: 'NOT_CONFIGURED',
      };
      m.inviteToken = 'demo-' + id();
      m.inviteUrl =
        window.location.origin + '/accept-invite?token=' + m.inviteToken;
      teamMembers = [...teamMembers, m];
      saveTeam();
      auditLog('users', 'CREATE', m.id, `Invited ${m.email}`);
      return m;
    }),
  update: (id: number, data: Partial<TeamMember>) =>
    request<TeamMember>('PUT', `/team/${id}`, data, () => {
      const old = teamMembers.find((m) => m.id === id);
      if (!old) throw new Error('Team member not found.');
      if (
        old.role === 'OWNER' ||
        old.role === 'SUPER_ADMIN' ||
        old.id === user.id
      )
        throw new Error('You cannot change your own owner account.');
      if (data.role !== 'BUSINESS_ADMIN' && !data.propertyIds?.length)
        throw new Error('Assign at least one property to this staff member.');
      if (data.enabled && !old.verified)
        throw new Error('This member must accept their invitation first.');
      const m = {
        ...old,
        ...data,
        status:
          data.enabled === false
            ? 'Inactive'
            : data.enabled === true
              ? 'Active'
              : old.status,
      };
      teamMembers = teamMembers.map((x) => (x.id === id ? m : x));
      saveTeam();
      auditLog('users', 'EDIT', id, `Updated team access for ${m.email}`);
      return m;
    }),
  resend: (id: number) =>
    request<TeamMember>('POST', `/team/${id}/resend`, {}, () => {
      const m = teamMembers.find((x) => x.id === id);
      if (!m || m.verified || m.role === 'OWNER' || m.role === 'SUPER_ADMIN')
        throw new Error('Only pending staff invitations can be resent.');
      const token = 'demo-' + ++nextId;
      const updated = {
        ...m,
        status: 'Invited',
        enabled: false,
        verified: false,
        inviteToken: token,
        inviteExpires: new Date(Date.now() + 7 * 86400000).toISOString(),
        inviteUrl: window.location.origin + '/accept-invite?token=' + token,
        delivery: 'NOT_CONFIGURED',
      };
      teamMembers = teamMembers.map((x) => (x.id === id ? updated : x));
      saveTeam();
      auditLog('users', 'EDIT', id, `Resent invitation to ${m.email}`);
      return updated;
    }),
  deactivate: (id: number) =>
    request('DELETE', `/team/${id}`, undefined, () => {
      const member = teamMembers.find((m) => m.id === id);
      if (
        member?.role === 'OWNER' ||
        member?.role === 'SUPER_ADMIN' ||
        id === user.id
      )
        throw new Error('You cannot deactivate your own owner account.');
      teamMembers = teamMembers.map((m) =>
        m.id === id
          ? {
              ...m,
              enabled: false,
              status: 'Inactive',
              inviteExpires: undefined,
              inviteToken: undefined,
            }
          : m,
      );
      saveTeam();
      auditLog('users', 'DELETE', id, `Deactivated ${member?.email || id}`);
      return { message: 'Team member deactivated.' };
    }),
  permissions: (role: string) =>
    request<{ modules: string[]; permissions: Record<string, string[]> }>(
      'GET',
      `/team/permissions?role=${role}`,
      undefined,
      () => {
        const modules = [
          'properties',
          'rooms',
          'tenants',
          'enquiries',
          'bookings',
          'check-in-out',
          'payments',
          'invoices',
          'expenses',
          'deposits',
          'reports',
          'staff',
          'complaints',
          'maintenance',
          'visitors',
          'attendance',
          'food',
          'inventory',
          'agreements',
          'documents',
          'notifications',
          'dashboard',
          'analytics',
          'users',
          'settings',
          'subscription',
          'audit',
        ];
        const defaults: Record<string, string[]> = {
          PROPERTY_MANAGER: [
            'properties',
            'rooms',
            'tenants',
            'enquiries',
            'bookings',
            'check-in-out',
            'complaints',
            'maintenance',
            'visitors',
            'attendance',
            'food',
            'inventory',
            'agreements',
            'documents',
          ],
          ACCOUNTANT: [
            'payments',
            'invoices',
            'expenses',
            'deposits',
            'reports',
          ],
          WARDEN: [
            'tenants',
            'complaints',
            'visitors',
            'attendance',
            'food',
            'rooms',
          ],
          RECEPTIONIST: [
            'enquiries',
            'bookings',
            'tenants',
            'visitors',
            'check-in-out',
            'rooms',
          ],
          MAINTENANCE_STAFF: ['complaints', 'maintenance', 'inventory'],
          BUSINESS_ADMIN: modules,
        };
        const base = Object.fromEntries(
          modules.map((m) => [
            m,
            (defaults[role] || []).includes(m)
              ? role === 'BUSINESS_ADMIN' && m === 'audit'
                ? ['VIEW']
                : [
                    'VIEW',
                    'CREATE',
                    'EDIT',
                    ...(role === 'BUSINESS_ADMIN' || role === 'PROPERTY_MANAGER'
                      ? ['DELETE']
                      : []),
                  ]
              : [],
          ]),
        );
        const current = { ...base, ...(rolePermissions[role] || {}) };
        return { modules, permissions: current };
      },
    ),
  permission: (role: string, module: string, actions: string[]) =>
    request('PUT', '/team/permissions', { role, module, actions }, () => {
      const current = rolePermissions[role] || {};
      rolePermissions = {
        ...rolePermissions,
        [role]: { ...current, [module]: actions },
      };
      saveTeam();
      return { message: 'Permission saved.' };
    }),
};
export const settingsApi = {
  get: () =>
    request<Record<string, unknown>>('GET', '/settings', undefined, () =>
      read('settings', {
        businessName: 'Urban Nest Living',
        email: 'hello@urbannest.in',
        phone: '+91 98765 43210',
        city: 'Pune',
        state: 'Maharashtra',
        billingDate: 1,
        lateFee: 100,
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        food: true,
      }),
    ),
  save: (data: Record<string, unknown>) =>
    request('PUT', '/settings', data, () => {
      save('settings', data);
      return data;
    }),
};
export const onboardingApi = {
  save: (data: Record<string, unknown>) =>
    request('POST', '/onboarding', data, () => {
      save('onboarding', data);
      user = {
        ...user,
        name: String(data.ownerName || user.name),
        businessName: String(data.businessName || user.businessName),
      };
      save('user', user);
      const p: Property = {
        id: id(),
        name: String(data.propertyName),
        code: 'PG-' + String(Date.now()).slice(-6),
        address: String(data.address),
        city: String(data.city || 'Pune'),
        state: String(data.state || 'Maharashtra'),
        pin: String(data.pin || '411057'),
        gender: 'Co-living',
        floors: Number(data.floors || 1),
        rooms: Number(data.rooms || 1) * Number(data.floors || 1),
        beds:
          Number(data.rooms || 1) *
          Number(data.floors || 1) *
          Number(data.beds || 3),
        occupied: 0,
        rent: Number(data.rent || 8500),
        deposit: Number(data.deposit || 17000),
        revenue: 0,
        manager: '',
        status: 'Active',
        image: '/property-1.jpg',
        amenities: [],
      };
      properties = [...properties, p];
      const newRooms: Room[] = [];
      for (
        let floor = 1;
        floor <= Math.min(Number(data.floors || 1), 20);
        floor++
      ) {
        for (
          let room = 1;
          room <= Math.min(Number(data.rooms || 1), 100);
          room++
        ) {
          const roomId = id();
          const capacity = Math.min(Number(data.beds || 3), 20);
          newRooms.push({
            id: roomId,
            number: String(floor * 100 + room),
            floor,
            propertyId: p.id,
            category: 'Triple sharing',
            capacity,
            rent: p.rent,
            ac: false,
            bathroom: false,
            status: 'Available',
            beds: Array.from({ length: capacity }, (_, i) => ({
              id: id(),
              roomId,
              number: String.fromCharCode(65 + i),
              status: 'Available',
            })),
          });
        }
      }
      rooms = [...rooms, ...newRooms];
      save('rooms', rooms);
      save('properties', properties);
      if (data.staffEmail) {
        const email = String(data.staffEmail);
        const member: TeamMember = {
          id: id(),
          name: String(data.staffName || email.split('@')[0]),
          email,
          role: 'PROPERTY_MANAGER',
          propertyIds: [p.id],
          enabled: false,
          verified: false,
          status: 'Invited',
          inviteExpires: new Date(Date.now() + 7 * 86400000).toISOString(),
          delivery: 'NOT_CONFIGURED',
        };
        member.inviteToken = 'demo-' + id();
        member.inviteUrl =
          window.location.origin + '/accept-invite?token=' + member.inviteToken;
        teamMembers = [...teamMembers, member];
        saveTeam();
        return { ...data, invitation: member };
      }
      return data;
    }),
};

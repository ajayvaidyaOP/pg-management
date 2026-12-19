import axios from 'axios';
import { brand, isDemoAdminEmail, legacyStoragePrefixes, storagePrefix } from './brand';
import { credentialHash, credentialSalt } from './demoCredentials';
import { operationalSummary } from './dashboardOperations';
import { expenseCategories, expenseCategory, mergeOperationalDetails, operationDefaults, validateOperational } from './operations';
import {
  demoAccounts,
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
import { buildReport, reportRange } from './reporting';
import { csrfCookieToken, dateTime, today } from './utils';
import { bedNumber, roomCategory, roomCapacity, roomNumber } from './rooms';
import { defaultRentSettings, rentActive, rentEligible, rentEntries, rentMessage, rentMonth, rentPending, rentRows } from './rent';
import type { RentApproval, RentOverview, RentReminder, RentRow, RentRun, RentSettings } from './rent';
import type { ReportId, ReportResponse } from './reporting';
import { demoDocuments, documentType } from './documentStore';
import type { PrivateDocument } from './documentStore';
import { invoicePdf } from './invoicePdf';
import { leadStages } from './crmTypes';
import { addPropertySlots, propertyQuantity, propertyQuote, propertySlots, subscriptionPrice } from './propertySubscriptions';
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
  ProvisionedSubscriber,
  SubscriberProvision,
  RecurringInvoice,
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
const csrfToken = () => csrfCookieToken(document.cookie);
api.interceptors.request.use(async (config) => {
  if (
    backendAvailable !== false &&
    config.method &&
    !['get', 'head', 'options'].includes(config.method) &&
    !config.url?.includes('/auth/csrf')
  ) {
    let token = csrfToken();
    if (!token) {
      try {
        const response = await axios.get<{ token?: string }>(
          (import.meta.env.VITE_API_URL || '/api') + '/auth/csrf',
          { withCredentials: true },
        );
        token = response.data?.token || csrfToken();
      } catch {
        /* demo fallback handles an unavailable backend */
      }
    }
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
    const v = [storagePrefix, ...legacyStoragePrefixes].map(prefix => localStorage.getItem(prefix + key)).find(value => value !== null);
    if (v) { try { localStorage.setItem(storagePrefix + key, v); } catch { /* storage is optional */ } return JSON.parse(v); }
    return fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, value: unknown) => {
  if (demoEnabled) {
    try {
      localStorage.setItem(storagePrefix + key, JSON.stringify(value));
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
  if (user.role === 'SUPER_ADMIN' && isDemoAdminEmail(user.email)) { user = { ...user, email: demoAccounts.admin.email, businessName: brand.platform }; save('user', user); }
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
    propertyLimit: 1,
    bedLimit: 250,
    staffLimit: 10,
  },
  {
    name: 'Business',
    monthlyPrice: 4999,
    annualPrice: 47990,
    propertyLimit: 1,
    bedLimit: 1000,
    staffLimit: 30,
  },
  {
    name: 'Enterprise',
    monthlyPrice: 9999,
    annualPrice: 95990,
    propertyLimit: 1,
    bedLimit: 2147483647,
    staffLimit: 2147483647,
  },
]);
demoPlans = demoPlans.map(p => ({ ...p, propertyLimit: 1 }));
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
  propertySlots: workspaceBusinessId === demoUser.businessId ? 4 : 1,
  trialEnds: trialEnd(),
});
subscription = {...subscription, propertySlots: propertySlots(subscription.propertySlots ?? (workspaceBusinessId === demoUser.businessId ? 4 : 1))};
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
let recurringInvoices: RecurringInvoice[] = read('recurring-invoices', []);
let rentSettings: Record<string,RentSettings> = read('rent-settings', {});
let rentReminders: RentReminder[] = read('rent-reminders', []);
let rentAuto: Record<string,boolean> = read('rent-auto', {});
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
if (demoEnabled && read('platform-version', 0) < 3) {
  const oldBusinesses = adminBusinesses;
  const oldInvoices = invoices;
  const oldRequests = planRequests;
  const oldActivities = adminActivities;
  adminBusinesses = [
    ...demoAdminBusinesses().map((b) => {
      const old = oldBusinesses.find((x) => x.id === b.id);
      return old ? { ...b, ...old, propertySlots: old.propertySlots ?? b.propertySlots } : b;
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
  save('platform-version', 3);
  save('admin-businesses', adminBusinesses);
  save('invoices', invoices);
  save('plan-requests', planRequests);
  save('admin-activities', adminActivities);
}
interface DemoWorkspace { properties: Property[]; tenants: Tenant[]; records: Record<string,WorkspaceRecord[]>; rooms: Room[]; notifications: Notification[]; team: TeamMember[]; permissions: Record<string,Record<string,string[]>>; crm: Record<string,CrmActivity[]>; followups: Followup[]; ledger: LedgerItem[]; recurring: RecurringInvoice[]; subscription: SubscriptionState; }
interface DemoCredential { businessId: number; salt: string; hash: string; memberId?: number; }
let demoWorkspaces: Record<string,DemoWorkspace> = read('workspaces', {});
let demoCredentials: Record<string,DemoCredential> = read('credentials', {});
const demoSignedOutKey = `${storagePrefix}signed-out`;
const demoSignedOutKeys = [demoSignedOutKey, ...legacyStoragePrefixes.map(prefix => `${prefix}signed-out`)];
export const isDemoSignedOut = () => demoEnabled && demoSignedOutKeys.map(key => sessionStorage.getItem(key)).find(value => value !== null) === 'true';
const demoSignIn = () => { demoSignedOutKeys.forEach(key => sessionStorage.removeItem(key)); };
const demoSignOut = () => sessionStorage.setItem(demoSignedOutKey,'true');
const storeCredential = async (email:string,password:string,businessId:number,memberId?:number) => { const salt=credentialSalt();demoCredentials={...demoCredentials,[email.toLowerCase()]:{businessId,salt,hash:await credentialHash(password,salt),...(memberId?{memberId}:{})}};save('credentials',demoCredentials); };
const emptyWorkspace = (businessId:number, owner?:User, state?:SubscriptionState): DemoWorkspace => ({properties:[],tenants:[],records:{},rooms:[],notifications:[],team:owner?[{id:owner.id,name:owner.name,email:owner.email,role:'OWNER',enabled:true,verified:true,status:'Active',propertyIds:[]}]:[],permissions:{},crm:{},followups:[],ledger:[],recurring:[],subscription:state||{plan:'Growth',cycle:'MONTHLY',status:'TRIAL',propertySlots:1,trialEnds:trialEnd()}});
const snapshotWorkspace = () => { if(!demoEnabled||!workspaceBusinessId)return;demoWorkspaces={...demoWorkspaces,[workspaceBusinessId]:structuredClone({properties,tenants,records,rooms,notifications,team:teamMembers,permissions:rolePermissions,crm:crmActivities,followups:crmFollowups,ledger,recurring:recurringInvoices,subscription})};save('workspaces',demoWorkspaces); };
const switchWorkspace = (businessId:number) => { if(workspaceBusinessId!==businessId)snapshotWorkspace();workspaceBusinessId=businessId;save('workspace-business',businessId);const b=adminBusinesses.find(x=>x.id===businessId);const state=demoWorkspaces[String(businessId)]||emptyWorkspace(businessId,undefined,b?{plan:b.plan,cycle:b.cycle,status:b.status,propertySlots:propertySlots(b.propertySlots),trialEnds:b.trialEnds,endsAt:b.endsAt,graceEnds:b.graceEnds,startsAt:b.startsAt,amount:b.amount,billingMode:b.billingMode}:undefined);properties=structuredClone(state.properties);tenants=structuredClone(state.tenants);records=structuredClone(state.records);rooms=structuredClone(state.rooms);notifications=structuredClone(state.notifications);teamMembers=structuredClone(state.team);rolePermissions=structuredClone(state.permissions);crmActivities=structuredClone(state.crm);crmFollowups=structuredClone(state.followups);ledger=structuredClone(state.ledger);recurringInvoices=structuredClone(state.recurring);subscription=structuredClone(state.subscription);save('properties',properties);save('tenants',tenants);save('records',records);save('rooms',rooms);save('notifications',notifications);saveTeam();save('crm-activities',crmActivities);save('crm-followups',crmFollowups);save('ledger',ledger);save('recurring-invoices',recurringInvoices);save('subscription',subscription); };
if(demoEnabled&&!demoWorkspaces[String(workspaceBusinessId)])snapshotWorkspace();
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
  snapshotWorkspace();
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
    date: r.date || today(),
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
  snapshotWorkspace();
};
const auditLog = (
  module: string,
  action: string,
  recordId: number,
  details: string,
  explicitPropertyId?: number,
) => {
  const record = (records[module] || []).find(r => r.id === recordId);
  const tenant = module === 'tenants' ? tenants.find(t => t.id === recordId) : undefined;
  const ledgerEntry = module === 'payments' ? ledger.find(e => e.id === recordId) : undefined;
  const propertyId = explicitPropertyId ?? record?.propertyId ?? tenant?.propertyId ?? ledgerEntry?.propertyId ?? (module === 'properties' ? recordId : undefined);
  const entry: WorkspaceRecord = {
    id: id(),
    name: `${action} ${module}`,
    module: 'audit',
    status: action,
    propertyId,
    property: properties.find(p => p.id === propertyId)?.name || 'All properties',
    date: today(),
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
  const ledgerId = existing?.ledgerId || r.ledgerId || id();
  const old = ledger.find((e) => e.id === ledgerId);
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
    date: r.date || today(),
    dueDate: r.dueDate || old?.dueDate,
    invoiceNumber: r.module === 'invoices' ? r.name : old?.invoiceNumber,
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
    dueDate: entry.dueDate,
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
  snapshotWorkspace();
};
const crmChanged = (method: string, path: string) => {
  if (demoEnabled && backendAvailable === false && !['GET','HEAD','OPTIONS'].includes(method.toUpperCase()) && !path.startsWith('/auth') && !path.startsWith('/admin')) snapshotWorkspace();
  if (
    path.startsWith('/crm') &&
    !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) &&
    typeof window !== 'undefined'
  )
    window.dispatchEvent(new Event('kirayabook-crm'));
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
const normalizeDemoAdmin = (value: User): User => demoEnabled && value?.role === 'SUPER_ADMIN' && isDemoAdminEmail(value.email) ? { ...value, email: demoAccounts.admin.email, businessName: brand.platform } : value;
const profileKey = (value: User) => `profile-${value.id}-${value.businessId ?? 0}`;
const applyProfile = (value: User): User => { if (!demoEnabled || !value?.id) return value; const saved = read<Partial<User>>(profileKey(value), {}); return { ...value, ...saved, id:value.id, role:value.role, businessId:value.businessId, businessName:value.businessName }; };
const persistProfile = (value: User) => { if (demoEnabled && value?.id) save(profileKey(value), value); };
export const profileApi = {
  get: () => request<User>('GET','/auth/profile',undefined,() => applyProfile(user)),
  update: (data: Partial<User>) => request<User>('PUT','/auth/profile',data,() => { if(!user?.id) throw new Error('Sign in to continue.'); const first=String(data.firstName || '').trim(), last=String(data.lastName || '').trim(); if(!first) throw new Error('First name is required.'); if(first.length>80||last.length>80) throw new Error('Names must be at most 80 characters each.'); const email=String(data.email || user.email || '').trim().toLowerCase(); if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.'); if(teamMembers.some(m=>m.id!==user.id&&m.email.toLowerCase()===email)||Object.keys(demoCredentials).some(key=>key!==user.email?.toLowerCase()&&key===email)) throw new Error('An account with this email already exists.'); const phone=String(data.phone||'').trim(), city=String(data.city||'').trim(), state=String(data.state||'').trim(); if(phone&&!/^\+?[0-9() .-]{7,25}$/.test(phone)) throw new Error('Enter a valid mobile number.'); if(city.length>100||state.length>100) throw new Error('City and state must be at most 100 characters.'); const oldEmail=user.email; const updated={...user,firstName:first,lastName:last,name:[first,last].filter(Boolean).join(' '),email,phone,city,state}; if(oldEmail!==email&&demoCredentials[oldEmail]){demoCredentials[email]=demoCredentials[oldEmail];delete demoCredentials[oldEmail];save('credentials',demoCredentials);} teamMembers=teamMembers.map(m=>m.id===user.id?{...m,name:updated.name,email:updated.email,phone:updated.phone}:m); saveTeam(); if(user.role==='OWNER'){adminBusinesses=adminBusinesses.map(b=>b.id===user.businessId?{...b,ownerName:updated.name,ownerEmail:updated.email,email:updated.email}:b);save('admin-businesses',adminBusinesses);} user=updated;save('user',user);persistProfile(user); return user; }),
};
const offlineAdmin = (): User => {
  snapshotWorkspace();
  demoSignIn();
  user = { id: 900001, name: demoAccounts.admin.name, email: demoAccounts.admin.email, role: 'SUPER_ADMIN', businessId: 0, businessName: brand.platform, verified: true };
  save('user', user);
  return user;
};
export const auth = {
  me: () => request<User>('GET', '/auth/me', undefined, () => { if(isDemoSignedOut()) throw Object.assign(new Error('Sign in to continue.'),{response:{status:401}}); return applyProfile(user); }).then(normalizeDemoAdmin),
  demo: () =>
    request<User>('POST', '/auth/demo', {}, () => {
      if(demoWorkspaces[String(demoUser.businessId)]){snapshotWorkspace();switchWorkspace(demoUser.businessId);user=applyProfile({...demoUser});save('user',user);demoSignIn();return user;}
      snapshotWorkspace();demoSignIn();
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
        propertySlots: 4,
        trialEnds: trialEnd(),
      };
      invoices = [...invoices,...demoAdminInvoices().filter(i=>!invoices.some(x=>x.id===i.id))];
      planRequests = [...planRequests,...demoAdminRequests().filter(i=>!planRequests.some(x=>x.id===i.id))];
      adminBusinesses = [...adminBusinesses,...demoAdminBusinesses().filter(i=>!adminBusinesses.some(x=>x.id===i.id))];
      adminActivities = [...adminActivities,...demoAdminActivities().filter(i=>!adminActivities.some(x=>x.id===i.id))];
      crmActivities = demoCrmActivities();
      crmFollowups = demoCrmFollowups();
      ledger = [];
      recurringInvoices = [];
      rentSettings = {}; rentReminders = []; rentAuto = {}; save('rent-settings',rentSettings);save('rent-reminders',rentReminders);save('rent-auto',rentAuto);
      save('recurring-invoices', recurringInvoices);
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
  demoAdmin: async (): Promise<User> => {
    if (!demoEnabled) throw new Error('Demo platform access is disabled.');
    return auth.login(demoAccounts.admin.email, demoAccounts.admin.password);
  },
  login: async (email: string, password: string): Promise<User> =>
    request<User>('POST', '/auth/login', { email, password }, async (): Promise<User> => {
      const key=email.trim().toLowerCase();if(isDemoAdminEmail(key)){if(password!==demoAccounts.admin.password)throw new Error('Invalid email or password. Use the credentials provided by your platform administrator.');return offlineAdmin();}const credential=demoCredentials[key];
      if(credential){if(await credentialHash(password,credential.salt)!==credential.hash)throw new Error('Invalid email or password. Use the credentials provided by your platform administrator.');const b=adminBusinesses.find(x=>x.id===credential.businessId);if(!b)throw new Error('Invalid email or password.');snapshotWorkspace();switchWorkspace(b.id);const member=credential.memberId?teamMembers.find(m=>m.id===credential.memberId):undefined;if(credential.memberId&&(!member||!member.enabled))throw new Error('This account is inactive. Contact your property owner.');user=applyProfile(member?{id:member.id,name:member.name,email:member.email,role:member.role as User['role'],businessId:b.id,businessName:b.name,verified:true}:{id:teamMembers.find(m=>m.role==='OWNER')?.id||b.id,name:b.ownerName||b.name,email:key,role:'OWNER',businessId:b.id,businessName:b.name,verified:true});save('user',user);demoSignIn();return user;}
      if((key===demoAccounts.subscriber.email||key===read<Partial<User>>(profileKey(demoUser),{}).email?.toLowerCase())&&password===demoAccounts.subscriber.password){if(demoWorkspaces[String(demoUser.businessId)]){snapshotWorkspace();switchWorkspace(demoUser.businessId);}else {snapshotWorkspace();workspaceBusinessId=demoUser.businessId;save('workspace-business',workspaceBusinessId);properties=structuredClone(demoProperties);tenants=structuredClone(demoTenants);records=structuredClone(demoRecords);rooms=structuredClone(demoRooms);notifications=structuredClone(demoNotifications);teamMembers=[];subscription={plan:'Growth',cycle:'MONTHLY',status:'TRIAL',propertySlots:4,trialEnds:trialEnd()};}user=applyProfile({...demoUser});save('user',user);demoSignIn();return user;}
      throw new Error('Invalid email or password. Use the credentials provided by your platform administrator.');
    }).then(normalizeDemoAdmin),
  register: (data: Record<string, unknown>) => request<User>('POST','/auth/register',data,()=>{throw new Error('Accounts are created by the platform administrator. Contact KirayaBook for your login credentials.');}),
  logout: () => request('POST','/auth/logout',{},()=>{snapshotWorkspace();demoSignOut();user={} as User;save('user',user);}),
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
    request<User>('POST', '/auth/accept-invite', { token, password }, async () => {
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
      await storeCredential(member.email,password,workspaceBusinessId,member.id);
      user = {
        ...user,
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role as User['role'],
        verified: true,
      };
      save('user', user);
      demoSignIn();
      return user;
    }),
};
const expenseBreakdown = (source: Record<string,WorkspaceRecord[]>, propertyId?: string, range = 'This month', start?: string, end?: string) => {
  const dates = reportRange({range:range.includes(' – ') ? 'Custom' : range,start,end});
  const totals = Object.fromEntries(expenseCategories.map(c => [c,0]));
  for (const r of source.expenses || []) if (['Approved','Paid'].includes(r.status) && (!propertyId || String(r.propertyId) === propertyId) && r.date && r.date.slice(0,10) >= dates.start && r.date.slice(0,10) <= dates.end) totals[expenseCategory(r)] += Number(r.amount || 0);
  return totals;
};
const sampleRangeFactor = (range: string, start?: string, end?: string) => {
  if (range.includes(' – ') || range.toLowerCase() === 'custom') { const dates = reportRange({range:'Custom',start,end}); return Math.max(1,(new Date(dates.end).getTime()-new Date(dates.start).getTime())/86400000+1)/30; }
  return range === 'Today' ? 0.07 : range === 'This week' ? 0.28 : range === 'This quarter' ? 2.7 : range === 'This year' ? 8.5 : 1;
};
const sampleFinancial = (propertyId: string | undefined, range: string, start?: string, end?: string) => {
  const factor = sampleRangeFactor(range,start,end);
  const opts = {propertyId,range:range.includes(' – ') ? 'Custom' : range,start,end};
  const base = buildReport('summary',{records:demoRecords,tenants:demoTenants,properties:demoProperties},opts).rows[0] || {};
  const current = buildReport('summary',{records,tenants,properties},opts).rows[0] || {};
  const activeSeeds = demoProperties.filter(p => (!propertyId || String(p.id) === propertyId) && properties.some(x => x.id === p.id && x.status !== 'Archived'));
  const share = activeSeeds.reduce((n,p) => n+p.beds,0)/240;
  const baseline = activeSeeds.reduce((n,p) => n+p.revenue,0);
  const delta = (key: string) => Number(current[key] || 0)-Number(base[key] || 0);
  const initialCategories = expenseBreakdown(demoRecords,propertyId,range,start,end), currentCategories = expenseBreakdown(records,propertyId,range,start,end);
  const categories = demoDashboard.expenseCategories.map(c => ({...c,value:Math.max(0,Math.round(c.value*share*factor+currentCategories[c.name]-initialCategories[c.name]))}));
  return { factor, share, categories, revenue:Math.max(0,Math.round(baseline*factor+delta('revenue'))), pending:Math.max(0,Math.round(demoDashboard.pending*share*factor+delta('pending'))), expenses:Math.max(0,Math.round(demoDashboard.expenses*share*factor+delta('expenses'))) };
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
        const operation = operationalSummary(records, tenants, rooms.filter(r => properties.some(p => p.id === r.propertyId && p.status !== 'Archived')), propertyId);
        const operationFields = { operations: operation, complaints: operation.complaintsCount, renewals: operation.renewals, checkIns: operation.checkIns, checkOuts: operation.checkOuts };
        if (user.businessId !== demoUser.businessId) {
          const active = properties.filter(x => x.status !== 'Archived' && (!propertyId || String(x.id) === propertyId));
          const selectedTenants = tenants.filter(t => !propertyId || String(t.propertyId) === propertyId);
          const scopedRecords = (module: string) => (records[module] || []).filter(r => !propertyId || String(r.propertyId) === propertyId);
          const summary = buildReport('summary', { records, tenants, properties }, { propertyId, range, start, end }).rows[0] || {};
          const revenue = Number(summary.revenue || 0), pending = Number(summary.pending || 0), expenses = Number(summary.expenses || 0);
          const beds = active.reduce((n,x) => n + x.beds, 0), occupied = active.reduce((n,x) => n + x.occupied, 0);
          const categories = expenseBreakdown(records,propertyId,range,start,end);
          return { ...demoDashboard, ...operationFields, properties: active.length, rooms: active.reduce((n,x) => n + x.rooms, 0), beds, occupied, available: Math.max(0,beds-occupied), occupancy: beds ? Math.round(occupied * 1000 / beds) / 10 : 0, revenue, pending, expenses, income: revenue-expenses, collected: revenue, expected: revenue+pending, revenueTrend: demoDashboard.revenueTrend.map(x=>({...x,revenue:0,expenses:0})), occupancyTrend: [], collection: [{name:'Collected',value:revenue,color:'#6366f1'},{name:'Pending',value:pending,color:'#e8e9f5'}], expenseCategories: expenseCategories.map((name,i) => ({name,value:categories[name],color:demoDashboard.expenseCategories[i].color})).filter(c => c.value > 0), recentTenants: selectedTenants.slice(0,4), transactions: scopedRecords('payments').slice(0,4).map(r=>({id:r.id,name:r.name,initials:r.name.split(' ').map(n=>n[0]).join('').slice(0,2),property:r.property,amount:r.amount||0,type:r.category||'Monthly rent',status:r.status,date:r.date||'',method:r.method||''})), activities: scopedRecords('audit').slice(0,4).map(r=>({id:r.id,title:r.name,description:r.description||'',time:r.date||'',type:'tenant'})) };
        }
        const financial = sampleFinancial(propertyId,range,start,end);
        if (!p) {
          if (propertyId) return { ...demoDashboard, ...operationFields, properties:0,rooms:0,beds:0,occupied:0,available:0,occupancy:0,revenue:0,pending:0,expenses:0,income:0,collected:0,expected:0,revenueTrend:[],occupancyTrend:[],collection:[],expenseCategories:[],recentTenants:[],transactions:[],activities:[] };
          const active = properties.filter((p) => p.status !== 'Archived');
          const beds = active.reduce((s, p) => s + p.beds, 0);
          const occupied = active.reduce((s, p) => s + p.occupied, 0);
          return {
            ...demoDashboard,
            ...operationFields,
            properties: active.length,
            rooms: active.reduce((s, p) => s + p.rooms, 0),
            beds,
            occupied,
            available: Math.max(0,beds - occupied),
            occupancy: beds ? Math.round((occupied / beds) * 1000) / 10 : 0,
            revenue: financial.revenue,
            pending: financial.pending,
            expenses: financial.expenses,
            income: financial.revenue-financial.expenses,
            collected: financial.revenue,
            expected: financial.revenue+financial.pending,
            collection: [{name:'Collected',value:financial.revenue,color:'#6366f1'},{name:'Pending',value:financial.pending,color:'#e8e9f5'}],
            expenseCategories: financial.categories,
            recentTenants: tenants.slice(0, 4),
            transactions: (records.payments || []).slice(0, 4).map((r) => ({
              id: r.id,
              name: r.name,
              initials: r.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2),
              property: (r.property || 'All properties').replace('Urban Nest – ', ''),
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
        const factor = (demoProperties.find(x => x.id === p.id)?.beds || 0) / 240;
        const { revenue, pending, expenses } = financial;
        return {
          ...demoDashboard,
          ...operationFields,
          properties: p.status === 'Archived' ? 0 : 1,
          rooms: p.rooms,
          beds: p.beds,
          occupied: p.occupied,
          available: Math.max(0,p.beds - p.occupied),
          occupancy: p.beds ? Math.round((p.occupied / p.beds) * 1000) / 10 : 0,
          revenue, pending, expenses, income: revenue-expenses, collected:revenue, expected:revenue+pending,
          collection: [{name:'Collected',value:revenue,color:'#6366f1'},{name:'Pending',value:pending,color:'#e8e9f5'}],
          expenseCategories: financial.categories,
          revenueTrend: demoDashboard.revenueTrend.map((x) => ({
            ...x,
            revenue: Math.round(x.revenue * factor),
            expenses: Math.round(x.expenses * factor),
          })),
          recentTenants: tenants.filter((t) => t.propertyId === p.id),
          transactions: (records.payments || []).filter(r => r.propertyId === p.id).slice(0, 4).map(r => ({ id: r.id, name: r.name, initials: r.name.split(' ').map(n => n[0]).join('').slice(0, 2), property: (r.property || 'All properties').replace('Urban Nest – ', ''), amount: r.amount || 0, type: r.category || 'Monthly rent', status: r.status, date: r.date || '', method: r.method || '' })),
          activities: (records.audit || []).filter(r => r.propertyId === p.id).slice(0, 4).map(r => ({ id: r.id, title: r.name, description: r.description || '', time: r.date || '', type: 'tenant' })),
        };
      },
    ),
};
const invoiceDate = (day: number, from: string, after = false) => {
  const date = new Date(`${from}T12:00:00Z`); date.setUTCDate(day); if (after || date.toISOString().slice(0, 10) < from) { date.setUTCMonth(date.getUTCMonth() + 1); date.setUTCDate(day); } return date.toISOString().slice(0, 10);
};
const recurringDto = (r: RecurringInvoice): RecurringInvoice => ({ ...r, tenant: tenants.find(t => t.id === r.tenantId)?.name || 'Tenant' });
const recurringScope = (r: RecurringInvoice) => r.businessId === workspaceBusinessId || (!r.businessId && workspaceBusinessId === demoUser.businessId);
const demoRentSettings = (): RentSettings => rentSettings[String(workspaceBusinessId)] || { ...defaultRentSettings, day: Number(read<Record<string,unknown>>('settings', {}).billingDate || 1) };
const demoRentScope = (r: RentReminder) => r.businessId === workspaceBusinessId || (!r.businessId && workspaceBusinessId === demoUser.businessId);
const demoRentRows = (propertyId?: string): RentRow[] => rentRows(tenants,records,ledger,recurringInvoices.filter(recurringScope),demoRentSettings(),reportRange({range:'Today'}).end,propertyId).map(r=>{const reminder=rentReminders.find(x=>demoRentScope(x)&&x.tenantId===r.tenantId&&x.dueDate===r.dueDate);return {...r,reminderStatus:reminder?.status,reminderId:reminder?.id,lastAttemptAt:reminder?.lastAttemptAt};});
const demoRentOverview = (propertyId?: string): RentOverview => ({ settings:demoRentSettings(),rows:demoRentRows(propertyId),history:rentReminders.filter(r=>demoRentScope(r)&&(!propertyId||String(r.propertyId)===propertyId)).sort((a,b)=>b.id-a.id),emailConfigured:false,automation:true,today:reportRange({range:'Today'}).end,demo:true });
const demoRunRent = (propertyId?: string,tenantId?: number,automatic=false): RentRun => {
  const settings=demoRentSettings(),today=reportRange({range:'Today'}).end; const result:RentRun={enabled:settings.enabled,sent:0,queued:0,failed:0,missing:0,skipped:0,simulated:0}; if(!settings.enabled)return result;
  if(automatic){const key=`${workspaceBusinessId}:${today}:${propertyId||'all'}`;if(rentAuto[key])return result;rentAuto={...rentAuto,[key]:true};save('rent-auto',rentAuto);}
  for(const row of demoRentRows(propertyId)) { if(tenantId&&row.tenantId!==tenantId)continue;if(row.amount<=0||!rentEligible(row.dueDate,today,settings.daysBefore)){result.skipped++;continue;} const old=rentReminders.find(r=>demoRentScope(r)&&r.tenantId===row.tenantId&&r.dueDate===row.dueDate);if(old&&['SENT','DEMO'].includes(old.status)){result.skipped++;continue;}if(old&&old.lastAttemptAt&&reportRange({range:'Today',now:new Date(old.lastAttemptAt)}).end===today&&old.status!=='NO_EMAIL'){result.skipped++;continue;}const recipient=row.email?.trim();const reminder:RentReminder={id:old?.id||id(),businessId:workspaceBusinessId,tenantId:row.tenantId,tenant:row.tenant,propertyId:row.propertyId,dueDate:row.dueDate,recipient,amount:row.amount,status:recipient?'DEMO':'NO_EMAIL',attempts:recipient?(old?.attempts||0)+1:old?.attempts||0,message:rentMessage(user.businessName,row),lastAttemptAt:new Date().toISOString(),sentAt:undefined};rentReminders=[reminder,...rentReminders.filter(r=>r.id!==reminder.id)];if(recipient)result.simulated!++;else result.missing++; }
  save('rent-reminders',rentReminders);if((result.simulated||0)+result.missing>0){const title=`Rent reminders · ${today}`;if(!notifications.some(n=>n.title===title)){notifications=[{id:id(),title,message:`${result.simulated||0} simulated, ${result.missing} missing email. Demo messages are not delivered.`,time:new Date().toISOString(),read:false,type:'payment'},...notifications];save('notifications',notifications);window.dispatchEvent(new Event('kirayabook-notifications'));}auditLog('payments','AUTOMATION',workspaceBusinessId,`Rent reminders: ${result.simulated||0} simulated, ${result.missing} missing email`,propertyId?Number(propertyId):undefined);}
  return result;
};
const demoApproveRent = (tenantId:number,input:RentApproval,recordId?:number) => {
  const t=demoTenant(tenantId);if(['Reserved','Cancelled'].includes(t.status))throw new Error('Only an admitted tenant can have rent approved.');const today=reportRange({range:'Today'}).end;const selected=recordId?(records.payments||[]).find(r=>r.id===recordId):undefined;if(recordId&&!selected)throw new Error('Payment not found.');if(selected&&selected.tenantId!==tenantId)throw new Error('Payment belongs to another tenant.');
  const due=input.dueDate||selected?.dueDate||selected?.date||demoRentRows().find(r=>r.tenantId===tenantId&&r.dueDate<=today)?.dueDate||today;const row=demoRentRows().find(r=>r.tenantId===tenantId&&r.dueDate===due)||{tenantId,tenant:t.name,propertyId:t.propertyId,property:t.property,dueDate:due,amount:t.rent||0,expected:t.rent||0,paid:0,status:'Overdue'} as RentRow;if(row.amount<=0)return {message:'Rent is already paid for this period.',alreadyPaid:true,remaining:0};
  const amount=input.amount??(selected?.amount!==undefined?Math.min(selected.amount,row.amount):row.amount);if(!Number.isFinite(amount)||amount<=0||amount>row.amount)throw new Error('Enter an amount greater than zero and no more than the remaining rent.');const reference=input.reference?.trim()||undefined;const same=rentEntries(t,records,ledger).filter(e=>rentMonth(e.dueDate||e.date)===rentMonth(due));let payment=selected||same.find(e=>!e.invoice&&e.record&&rentPending(e.status)&&e.amount===amount)?.record||same.find(e=>!e.invoice&&e.record&&rentPending(e.status)&&e.amount>amount)?.record;let standalone=same.find(e=>e.ledger&&!e.record&&rentPending(e.status)&&(!e.invoice&&e.amount===amount||!!reference&&e.ledger?.reference?.toLowerCase()===reference.toLowerCase()))?.ledger||same.find(e=>!e.invoice&&e.ledger&&!e.record&&rentPending(e.status)&&e.amount>amount)?.ledger;
  if(reference&&(standalone?.reference||payment?.reference)?.toLowerCase()===reference.toLowerCase()&&amount<row.amount)throw new Error('Use a new receipt reference for partial approvals.');if(reference){const existing=ledger.find(e=>e.reference?.toLowerCase()===reference.toLowerCase()&&e.tenantId===tenantId&&rentMonth(e.dueDate||e.date)===rentMonth(due)&&e.status==='Paid');if(existing)return {message:'Payment already approved.',alreadyPaid:true,remaining:row.amount,ledgerId:existing.id};}if(reference&&referenceExists(reference,selected||payment|| (standalone?{id:standalone.id,ledgerId:standalone.id,module:'payments',name:t.name,status:standalone.status,property:t.property}:undefined)))throw new Error('This payment reference already exists.');if(amount<row.amount&&!reference)throw new Error('A payment reference is required for partial approval to prevent duplicates.');const date=input.date||today;if(date>today)throw new Error('Received date cannot be in the future.');
  if(payment&&payment.amount!==undefined&&payment.amount>amount){const reduced={...payment,amount:payment.amount-amount,status:'Partially Paid',dueDate:due};const synced=syncDemoLedger(reduced,payment);records={...records,payments:(records.payments||[]).map(r=>r.id===payment!.id?synced:r)};payment=undefined;}
  if(payment&&!rentPending(payment.status))throw new Error('This payment cannot be approved.');
  if(standalone&&standalone.amount>amount){const oldStandalone=standalone;ledger=ledger.map(x=>x.id===oldStandalone.id?{...x,amount:x.amount-amount,status:'Partially Paid',dueDate:due}:x);standalone=undefined;}
  const old=payment;const r:WorkspaceRecord={...(payment||{id:id(),module:'payments',name:t.name,property:t.property,propertyId:t.propertyId,tenantId,ledgerId:standalone?.id}),status:'Paid',amount,date,dueDate:due,category:'Monthly Rent',method:input.method||payment?.method,reference:reference||payment?.reference||standalone?.reference,description:input.notes||payment?.description||'Rent approved'};const synced=syncDemoLedger(r,old);records={...records,payments:old?(records.payments||[]).map(x=>x.id===old.id?synced:x):[synced,...(records.payments||[])]};adjustRevenue(old,synced);
  const full=amount===row.amount;for(const e of same)if(e.invoice&&rentPending(e.status)){if(e.record){const invoice={...e.record,status:full?'Paid':'Partially Paid',dueDate:due};const linked=syncDemoLedger(invoice,e.record);records={...records,invoices:(records.invoices||[]).map(x=>x.id===invoice.id?linked:x)};}else if(e.ledger){const current=e.ledger;ledger=ledger.map(x=>x.id===current.id?{...x,status:full?'Paid':'Partially Paid',dueDate:due}:x);}}
  auditLog('payments','APPROVE',synced.id,`Approved rent for ${t.name}: ${amount}${reference?' · '+reference:''}`,t.propertyId);event(undefined,t.id,'System',`Rent approved: ${amount}${reference?' · '+reference:''}`);persistCrm();save('ledger',ledger);save('properties',properties);window.dispatchEvent(new Event('kirayabook-rent'));return {message:'Rent approved.',alreadyPaid:false,recordId:synced.id,ledgerId:synced.ledgerId,remaining:Math.max(0,row.amount-amount)};
};
export const rentApi = {
  overview: (propertyId?: string) => request<RentOverview>('GET',`/rent/overview${propertyId?'?propertyId='+encodeURIComponent(propertyId):''}`,undefined,()=>{demoRunRent(propertyId,undefined,true);return demoRentOverview(propertyId);}),
  settings: (data: Partial<RentSettings>) => request<RentSettings>('PUT','/rent/reminders/settings',data,()=>{const current=demoRentSettings();if(data.day!==undefined&&(!Number.isInteger(data.day)||data.day<1||data.day>28))throw new Error('Billing day must be between 1 and 28.');if(data.daysBefore!==undefined&&(!Number.isInteger(data.daysBefore)||data.daysBefore<0||data.daysBefore>7))throw new Error('Reminder lead time must be between 0 and 7 days.');const next={...current,...data};rentSettings={...rentSettings,[workspaceBusinessId]:next};save('rent-settings',rentSettings);return next;}),
  run: (propertyId?: string,tenantId?: number) => request<RentRun>('POST',`/rent/reminders/run${propertyId||tenantId?'?'+new URLSearchParams({...(propertyId?{propertyId}:{}),...(tenantId?{tenantId:String(tenantId)}:{})}):''}`,{},()=>demoRunRent(propertyId,tenantId)),
  approve: (tenantId:number,data:RentApproval) => request<{message:string;alreadyPaid:boolean;remaining:number;recordId?:number;ledgerId?:number}>('POST',`/rent/tenants/${tenantId}/approve`,data,()=>demoApproveRent(tenantId,data)),
  approveRecord: (recordId:number,data:RentApproval) => request<{message:string;alreadyPaid:boolean;remaining:number;recordId?:number;ledgerId?:number}>('POST',`/payments/${recordId}/approve`,data,()=>{const r=(records.payments||[]).find(x=>x.id===recordId);if(!r?.tenantId)throw new Error('Link this payment to a tenant before approving rent.');return demoApproveRent(r.tenantId,data,recordId);}),
};
export const invoiceApi = {
  recurring: () => request<RecurringInvoice[]>('GET', '/invoices/recurring', undefined, () => recurringInvoices.filter(recurringScope).map(recurringDto)),
  save: (data: { tenantId: number; dayOfMonth: number; amount: number; active?: boolean }) => request<RecurringInvoice>('POST', '/invoices/recurring', data, () => {
    const t = demoTenant(data.tenantId); if (!t.propertyId) throw new Error('Tenant must belong to a property.'); if (['Checked Out', 'Cancelled'].includes(t.status)) throw new Error('Cannot schedule recurring invoices for a closed tenant.'); if (!Number.isInteger(data.dayOfMonth) || data.dayOfMonth < 1 || data.dayOfMonth > 28) throw new Error('Billing day must be between 1 and 28.'); if (!data.amount || data.amount <= 0) throw new Error('Enter an amount greater than zero.');
    const existing = recurringInvoices.find(r => r.tenantId === data.tenantId && recurringScope(r)); const today = reportRange({ range: 'Today' }).end; const next = existing && existing.dayOfMonth === data.dayOfMonth ? existing.nextDate : invoiceDate(data.dayOfMonth, today); const r: RecurringInvoice = { id: existing?.id || id(), businessId: workspaceBusinessId, tenantId: t.id, propertyId: t.propertyId, dayOfMonth: data.dayOfMonth, amount: data.amount, active: data.active ?? true, nextDate: next, lastGenerated: existing?.lastGenerated }; recurringInvoices = [r, ...recurringInvoices.filter(x => x.id !== r.id)]; save('recurring-invoices', recurringInvoices); auditLog('invoices', 'EDIT', r.id, `Updated recurring invoice schedule for ${t.name}`, r.propertyId); return recurringDto(r);
  }),
  toggle: (id: number, active: boolean) => request<RecurringInvoice>('PATCH', `/invoices/recurring/${id}?active=${active}`, undefined, () => { const existing = recurringInvoices.find(r => r.id === id && recurringScope(r)); if (!existing) throw new Error('Schedule not found.'); const r = { ...existing, active }; recurringInvoices = recurringInvoices.map(x => x.id === id ? r : x); save('recurring-invoices', recurringInvoices); auditLog('invoices', 'EDIT', r.id, active ? 'Resumed recurring invoice schedule' : 'Paused recurring invoice schedule', r.propertyId); return recurringDto(r); }),
  run: (propertyId?: string) => request<{ created: number }>('POST', `/invoices/recurring/run${propertyId ? '?propertyId=' + encodeURIComponent(propertyId) : ''}`, {}, () => {
    const today = reportRange({ range: 'Today' }).end; let created = 0;
    recurringInvoices = recurringInvoices.map(schedule => { if (!recurringScope(schedule) || (propertyId && String(schedule.propertyId) !== propertyId) || !schedule.active || schedule.nextDate > today) return schedule; const t = tenants.find(t => t.id === schedule.tenantId); if (!t || ['Checked Out', 'Cancelled'].includes(t.status)) return { ...schedule, active: false }; let due = schedule.nextDate; let last = schedule.lastGenerated; while (due <= today) { const name = `RENT-${t.id}-${due.slice(0, 7).replace('-', '')}`; if (!(records.invoices || []).some(r => r.name.toLowerCase() === name.toLowerCase())) { const record: WorkspaceRecord = { id: id(), module: 'invoices', name, status: 'Pending', property: t.property, propertyId: t.propertyId, tenantId: t.id, amount: schedule.amount, date: due, dueDate: due, description: `${t.name} • Monthly rent`, category: 'Monthly Rent' }; const synced = syncDemoLedger(record); records = { ...records, invoices: [synced, ...(records.invoices || [])] }; auditLog('invoices', 'CREATE', synced.id, `Generated recurring invoice ${name}`); created++; } last = due; due = invoiceDate(schedule.dayOfMonth, due, true); } return { ...schedule, nextDate: due, lastGenerated: last }; }); save('recurring-invoices', recurringInvoices); save('records', records); save('ledger', ledger); return { created };
  }),
  pdf: async (invoiceId: number): Promise<Blob> => {
    if (backendAvailable === false && demoEnabled) { const invoice = (records.invoices || []).find(r => r.id === invoiceId); if (!invoice) throw new Error('Invoice not found.'); return invoicePdf(invoice, invoice.tenantId ? tenants.find(t => t.id === invoice.tenantId) : undefined, user.businessName); }
    try { const res = await api.get(`/invoices/${invoiceId}/pdf`, { responseType: 'blob' }); backendAvailable = true; return res.data; } catch (e) { if (axios.isAxiosError(e) && (!e.response || e.response.status === 503) && demoEnabled) { backendAvailable = false; return invoiceApi.pdf(invoiceId); } throw e; }
  },
};
export const documentsApi = {
  list: (propertyId?: string) => request<PrivateDocument[]>('GET', `/documents${propertyId ? '?propertyId=' + encodeURIComponent(propertyId) : ''}`, undefined, async () => (await demoDocuments.list(workspaceBusinessId)).filter(d => !propertyId || String(d.propertyId) === propertyId)),
  upload: (file: File, name?: string, propertyId?: number, tenantId?: number) => {
    const form = new FormData(); form.append('file', file); if (name) form.append('name', name); if (propertyId) form.append('propertyId', String(propertyId)); if (tenantId) form.append('tenantId', String(tenantId));
    return request<PrivateDocument>('POST', '/documents', form, async () => {
      const contentType = await documentType(file);
      if (tenantId) { const tenant = demoTenant(tenantId); if (propertyId && propertyId !== tenant.propertyId) throw new Error('Tenant belongs to another property.'); propertyId = tenant.propertyId; }
      const data = { id: id(), businessId: workspaceBusinessId, name: name?.trim() || file.name, filename: file.name, propertyId, tenantId, contentType, size: file.size, createdAt: new Date().toISOString() };
      const result = await demoDocuments.upload(data, file); auditLog('documents', 'CREATE', data.id, `Uploaded private document ${data.name}`, data.propertyId); return result;
    });
  },
  download: async (documentId: number): Promise<Blob> => {
    if (backendAvailable === false && demoEnabled) { const doc = (await demoDocuments.list(workspaceBusinessId)).find(d => d.id === documentId); const file = await demoDocuments.get(documentId, workspaceBusinessId); if (doc) auditLog('documents', 'VIEW', doc.id, `Downloaded private document ${doc.name}`, doc.propertyId); return file; }
    try { const result = await api.get(`/documents/${documentId}/download`, { responseType: 'blob' }); backendAvailable = true; return result.data; }
    catch (e) { if (axios.isAxiosError(e) && (!e.response || e.response.status === 503) && demoEnabled) { backendAvailable = false; return demoDocuments.get(documentId, workspaceBusinessId); } throw e; }
  },
  remove: (documentId: number) => request<{ message: string }>('DELETE', `/documents/${documentId}`, undefined, async () => { const doc = (await demoDocuments.list(workspaceBusinessId)).find(d => d.id === documentId); await demoDocuments.remove(documentId, workspaceBusinessId); if (doc) auditLog('documents', 'DELETE', doc.id, `Deleted private document ${doc.name}`, doc.propertyId); return { message: 'Document deleted.' }; }),
};
export const reportsApi = {
  get: (report: ReportId, propertyId?: string, range = 'This month', start?: string, end?: string) => {
    const query = new URLSearchParams({ report, range });
    if (propertyId) query.set('propertyId', propertyId);
    if (start) query.set('start', start);
    if (end) query.set('end', end);
    return request<ReportResponse>('GET', `/reports?${query}`, undefined, () => buildReport(report, { records, tenants, properties, followups: crmFollowups }, { propertyId, range, start, end }));
  },
};
export const propertyApi = {
  list: () =>
    request<Property[]>('GET', '/properties', undefined, () => properties),
  create: (data: Partial<Property>) =>
    request<Property>('POST', '/properties', data, () => {
      if(data.status==='Archived')throw new Error('Create the property as active or inactive; archive it later if needed.');if(data.status&&!['Active','Inactive'].includes(data.status))throw new Error('Invalid property status.');
      if (
        properties.some(
          (p) => p.code.toLowerCase() === data.code?.toLowerCase(),
        )
      )
        throw new Error('This property code is already in use.');
      if (
        properties.filter((p) => p.status !== 'Archived').length >= propertySlots(subscription.propertySlots)
      )
        throw new Error(
          'Your property subscription limit has been reached. Add a property subscription to add another property.',
        );
      const p = {
        ...data,
        id: id(),
        beds: 0,
        rooms: 0,
        occupied: 0,
        revenue: 0,
        status: data.status || 'Active',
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
      if(data.status&&!['Active','Inactive','Archived'].includes(data.status))throw new Error('Invalid property status.');const old=properties.find(p=>p.id===id);if(old?.status==='Archived'&&data.status&&data.status!=='Archived'&&properties.filter(p=>p.status!=='Archived').length>=propertySlots(subscription.propertySlots))throw new Error('Your property subscription limit has been reached. Add a property subscription to add another property.');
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
const demoWorkspaceStaff=(state:DemoWorkspace)=>{const emails=new Set<string>();state.team.filter(m=>m.role!=='OWNER'&&m.role!=='SUPER_ADMIN'&&m.status!=='Inactive').forEach(m=>emails.add(m.email.toLowerCase()));(state.records.staff||[]).filter(r=>r.status!=='Inactive').forEach(r=>emails.add(r.email?r.email.toLowerCase():'staff:'+r.id));return emails.size;};
const ensureDemoCapacity = (plan: string, businessId: number, slots?: number) => {
  const p = demoPlans.find((p) => p.name === plan);if (!p) throw new Error('Invalid plan.');const b=adminBusinesses.find(x=>x.id===businessId);const snapshot=demoWorkspaces[String(businessId)];const current=businessId===workspaceBusinessId;const list=current?properties:snapshot?.properties;const used=list?list.filter(x=>x.status!=='Archived').length:b?.usage?.properties||0;const maxBeds=list?Math.max(0,...list.filter(x=>x.status!=='Archived').map(x=>x.beds||0)):b?.usage?Math.ceil(b.usage.beds/Math.max(1,b.usage.properties)):0;const staff=current?staffCount():snapshot?demoWorkspaceStaff(snapshot):b?.usage?.staff||0;const limit=slots??(current?propertySlots(subscription.propertySlots):propertySlots(b?.propertySlots));if(used>limit||maxBeds>p.bedLimit||staff>p.staffLimit)throw new Error('Your current usage exceeds this plan. Reduce usage or choose a higher plan.');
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
        rent: data.rent ?? bed.rent ?? room.rent,
        id: id(),
        status: 'Active',
        joined: data.joined || today(),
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
      const capacity = roomCapacity(data.capacity);
      const p = properties.find(p => p.id === data.propertyId); if (!p || p.status === 'Archived') throw new Error('Select an active property.');
      if ((data.floor || 0) < 1 || (data.floor || 0) > p.floors) throw new Error("Floor must be within the property's configured floors.");
      if (!data.number?.trim() || data.number.trim().length > 30) throw new Error('Room number is required and must be 30 characters or fewer.');
      if (rooms.some(r => r.propertyId === data.propertyId && r.number.toLowerCase() === data.number!.trim().toLowerCase())) throw new Error('This room number already exists in the property.');
      const plan =
        demoPlans.find((p) => p.name === subscription.plan) || demoPlans[1];
      if (
        (p.beds || 0) + capacity > plan.bedLimit
      )
        throw new Error(
          'This property has reached its plan bed limit. Upgrade to add more beds.',
        );
      const roomId = id();
      const r = {
        ...data,
        id: roomId,
        number: data.number!.trim(),
        capacity,
        category: data.category || roomCategory(capacity),
        status: data.status || 'Available',
        beds: Array.from({ length: capacity }, (_, i) => ({
          id: id(),
          number: bedNumber(i),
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
  update: (roomId: number, data: Partial<Room>) =>
    request<Room>('PUT', `/rooms/${roomId}`, data, () => {
      const old = rooms.find(r => r.id === roomId); if (!old) throw new Error('Room not found.');
      if (data.propertyId && data.propertyId !== old.propertyId) throw new Error('A room cannot be moved to another property.');
      const capacity = roomCapacity(data.capacity ?? old.capacity);
      const p = properties.find(p => p.id === old.propertyId); if (!p) throw new Error('Property not found.');
      if ((data.floor ?? old.floor) < 1 || (data.floor ?? old.floor) > p.floors) throw new Error("Floor must be within the property's configured floors.");
      if (rooms.some(r => r.id !== roomId && r.propertyId === old.propertyId && r.number.toLowerCase() === (data.number || old.number).trim().toLowerCase())) throw new Error('This room number already exists in the property.');
      const plan = demoPlans.find(p => p.name === subscription.plan) || demoPlans[1];
      if (capacity > old.beds.length && (p.beds||0) + capacity - old.beds.length > plan.bedLimit) throw new Error('This property has reached its plan bed limit. Upgrade to add more beds.');
      if (capacity < old.beds.length && old.beds.slice(capacity).some(b => b.tenantId || b.reservationId || ['Occupied','Reserved'].includes(b.status))) throw new Error('Cannot remove an allocated bed. Release the trailing beds first.');
      const updatedBeds = old.beds.slice(0,capacity); const used = new Set(updatedBeds.map(b => b.number)); let n=0; while(updatedBeds.length < capacity) { const label=bedNumber(n++); if(!used.has(label)){used.add(label);updatedBeds.push({id:id(),roomId,number:label,status:'Available'});} }
      const r = {...old,...data,number:(data.number || old.number).trim(),capacity,beds:updatedBeds} as Room; rooms=rooms.map(x=>x.id===roomId?r:x); properties=properties.map(p=>p.id===r.propertyId?{...p,beds:p.beds+capacity-old.beds.length}:p); auditLog('rooms','EDIT',roomId,`Updated room ${r.number}`,r.propertyId); save('rooms',rooms);save('properties',properties);return r;
    }),
  updateBed: (id: number, status: string, tenant?: string, rent?: number, clearRent = false) =>
    request<Bed>('PATCH', `/beds/${id}`, { status, tenant, rent, clearRent }, () => {
      const { bed } = demoBed(id);
      if (!bed) throw new Error('Bed not found.');
      if (status !== bed.status && (!['Available', 'Blocked', 'Under Maintenance'].includes(status) || bed.tenantId || bed.reservationId || ['Occupied', 'Reserved'].includes(bed.status))) throw new Error('This bed is linked to a booking or tenant. Use the linked workflow.');
      if (rent !== undefined && (!Number.isFinite(rent) || rent < 0)) throw new Error('Rent cannot be negative.');
      rooms = rooms.map((r) => ({
        ...r,
        beds: r.beds.map((b) =>
          b.id === id
            ? {
                ...b,
                status,
                tenant: status === 'Available' ? undefined : b.tenant,
                rent: clearRent ? undefined : rent ?? b.rent,
              }
            : b,
        ),
      }));
      save('rooms', rooms);
      return {
        ...bed,
        status,
        tenant: status === 'Available' ? undefined : bed.tenant,
        rent: clearRent ? undefined : rent ?? bed.rent,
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
      const details = mergeOperationalDetails(module, module === 'expenses' && data.category !== undefined ? { ...data.details,category:data.category } : data.details);
      data = { ...data, ...(details !== undefined ? { details } : {}) };
      validateOperational(module, data);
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
              : operationDefaults[module] || 'New'),
        property: data.property || 'All properties',
        date: data.date || today(),
        ...(module === 'expenses' ? { category:details?.category ? String(details.category) : undefined } : {}),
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
      const details = mergeOperationalDetails(module, module === 'expenses' && data.category !== undefined ? { ...data.details,category:data.category } : data.details, old.details);
      data = { ...data, ...(details !== undefined ? { details } : {}) };
      validateOperational(module, { ...old, ...data });
      data = financialRecord(module, data, old);
      let r = { ...old, ...data, ...(module === 'expenses' ? { category:details?.category ? String(details.category) : undefined } : {}) };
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
      propertySlots: propertySlots(subscription.propertySlots),
      usage: {
        properties: properties.filter((p) => p.status !== 'Archived').length,
        beds: properties.reduce((s, p) => s + p.beds, 0),
        staff: staffCount(),
      },
      invoices: invoices.filter((i) => i.businessId === user.businessId),
      provider: 'DEMO',
    })),
  checkout: (plan: string, cycle: string, additional?: number) =>
    request<SubscriptionInvoice>(
      'POST',
      '/subscription/checkout',
      { plan, cycle, additional },
      () => {
        const p = demoPlans.find((p) => p.name === plan);if(!p)throw new Error('Invalid plan.');const q=propertyQuote(subscription,cycle==='ANNUAL'?p.annualPrice:p.monthlyPrice,plan,cycle,additional||0);ensureDemoCapacity(plan,user.businessId,q.targetSlots);
        const existing = invoices.find(
          (i) =>
            i.businessId === user.businessId &&
            i.plan === plan &&
            i.cycle === cycle &&
            i.status === 'PENDING' &&
            i.provider === 'DEMO' &&
            (i.kind||'FULL')===q.kind && (i.quantity||1)===q.quantity && i.amount===q.amount,
        );
        if (existing) return existing;
        const i: SubscriptionInvoice = {
          id: id(),
          businessId: user.businessId,
          plan,
          cycle,
          amount: q.amount,
          quantity: q.quantity,
          kind: q.kind,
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
          `Invoice PG-${i.id} created for ${plan} · ${cycle} · ${q.quantity} property subscription(s) (${q.kind}).`,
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
        if(i.status!=='PENDING'||i.provider!=='DEMO')throw new Error('Only pending demo checkout invoices can be verified here. Manual invoices require platform-admin verification.');
        const addon=i.kind==='ADDON';const current=propertySlots(subscription.propertySlots);const slots=addon?addPropertySlots(current,i.quantity||1):i.kind==='LEGACY'?current:propertySlots(i.quantity);if(i.kind==='LEGACY'&&current>1)throw new Error('This historical invoice predates per-property billing. Create a new invoice for all current property subscriptions.');if(!addon&&i.kind!=='LEGACY'&&slots<current)throw new Error('This invoice no longer covers all property subscriptions.');if(addon&&(subscription.billingMode!=='PAID'||!subscription.endsAt||new Date(subscription.endsAt).getTime()<=Date.now()||subscription.plan!==i.plan||subscription.cycle!==i.cycle))throw new Error('This add-on invoice is no longer valid. Create a renewal invoice instead.');ensureDemoCapacity(i.plan,user.businessId,slots);const p=demoPlans.find(p=>p.name===i.plan)!;const now=Date.now();const start=!addon&&subscription.endsAt&&new Date(subscription.endsAt).getTime()>now&&subscription.plan===i.plan&&subscription.cycle===i.cycle&&['ACTIVE','PAST_DUE','CANCELLED'].includes(subscription.status)?new Date(subscription.endsAt).getTime():now;const ends=new Date(start+(i.cycle==='ANNUAL'?365:30)*86400000).toISOString();const grace=new Date(new Date(ends).getTime()+3*86400000).toISOString();
        const paid = {
          ...i,
          status: 'PAID',
          paidAt: new Date().toISOString(),
          reference: 'DEMO-' + i.id,
          notes: 'Local demo payment; no money was charged.',
        };
        invoices = invoices.map((x) => (x.id === i.id ? paid : x));
        subscription = {...subscription,plan:i.plan,cycle:i.cycle,status:'ACTIVE',propertySlots:slots,startsAt:addon?subscription.startsAt:new Date(start).toISOString(),endsAt:addon?subscription.endsAt:ends,graceEnds:addon?subscription.graceEnds:grace,amount:i.kind==='LEGACY'?i.amount:subscriptionPrice(i.cycle==='ANNUAL'?p.annualPrice:p.monthlyPrice,slots),billingMode:'PAID'};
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
                graceEnds: subscription.graceEnds,
                amount: subscription.amount,
                propertySlots: subscription.propertySlots,
              }
            : b,
        );
        demoAdminLog(
          user.businessId,
          'INVOICE_PAID',
          `Invoice PG-${i.id} marked paid in demo; ${i.plan} · ${i.cycle}. No money was charged.`,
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
    propertySlots: propertySlots(b.propertySlots ?? (b.id===workspaceBusinessId?subscription.propertySlots:undefined)),
    paidInvoices: paid.length,
    lifetimePaid: paid.reduce((sum, i) => sum + i.amount, 0),
    pendingInvoices: invoices.filter(
      (i) => i.businessId === b.id && i.status === 'PENDING',
    ).length,
    lastPaidAt: last,
    ...(includeUsage && (b.id === workspaceBusinessId || demoWorkspaces[String(b.id)])
      ? {usage: b.id===workspaceBusinessId?{properties:properties.filter(p=>p.status!=='Archived').length,beds:properties.reduce((n,p)=>n+p.beds,0),staff:staffCount()}:{properties:demoWorkspaces[String(b.id)].properties.filter(p=>p.status!=='Archived').length,beds:demoWorkspaces[String(b.id)].properties.reduce((n,p)=>n+p.beds,0),staff:demoWorkspaceStaff(demoWorkspaces[String(b.id)])}} : {}),
  };
};
const demoInvoiceDto = (i: SubscriptionInvoice): SubscriptionInvoice => ({
  ...i,
  business:
    adminBusinesses.find((b) => b.id === i.businessId)?.name || i.business,
  businessEmail: adminBusinesses.find((b) => b.id === i.businessId)?.email,
});
const propertySlotsOf = (b:AdminBusiness) => propertySlots(b.propertySlots);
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
  if (businessId !== workspaceBusinessId && demoWorkspaces[String(businessId)]) { const state=demoWorkspaces[String(businessId)];demoWorkspaces={...demoWorkspaces,[businessId]:{...state,subscription:{...state.subscription,...values,plan:values.plan||state.subscription.plan,cycle:values.cycle||state.subscription.cycle,status:values.status||state.subscription.status,propertySlots:values.propertySlots??state.subscription.propertySlots}}};save('workspaces',demoWorkspaces); }
  if (businessId === workspaceBusinessId)
    subscription = {
      ...subscription,
      ...values,
      plan: values.plan || subscription.plan,
      cycle: values.cycle || subscription.cycle,
      propertySlots: values.propertySlots ?? subscription.propertySlots,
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
      note: 'Business registered on KirayaBook.',
      actor: 'System',
      createdAt: b.createdAt,
    });
  for (const i of list) {
    const number = 'PG-' + i.id;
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
      propertySlots: propertySlots(b.propertySlots),
      trialEnds: b.trialEnds,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      graceEnds: b.graceEnds,
      amount: b.amount,
      billingMode: b.billingMode,
    },
    invoices: list,
    requests: rs,
    activities: history
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100),
  };
};
export const adminApi = {
  provision: (data: SubscriberProvision) => request<ProvisionedSubscriber>('POST','/admin/subscribers',data,async()=>{
    if(user.role!=='SUPER_ADMIN')throw new Error('Super admin access required.');const email=data.email.trim().toLowerCase();if(!data.businessName.trim()||!data.ownerName.trim()||!email.match(/^[^@\s]+@[^@\s]+\.[^@\s]+$/))throw new Error('Enter a business name, owner name and valid login email.');if(data.password.length<8||data.password.length>128)throw new Error('Password must be between 8 and 128 characters.');if(isDemoAdminEmail(email)||email===demoAccounts.subscriber.email||demoCredentials[email]||adminBusinesses.some(b=>(b.ownerEmail||b.email)?.toLowerCase()===email)||Object.values(demoWorkspaces).some(w=>w.team.some(m=>m.email.toLowerCase()===email)))throw new Error('An account with this login email already exists.');if(!demoPlans.some(p=>p.name===data.plan))throw new Error('Invalid plan.');if(!['MONTHLY','ANNUAL'].includes(data.cycle))throw new Error('Invalid billing cycle.');const slots=propertyQuantity(data.propertySlots);if(!Number.isInteger(data.trialDays)||data.trialDays<1||data.trialDays>90)throw new Error('Trial must be between 1 and 90 days.');const businessId=id(),ownerId=id();const owner:User={id:ownerId,name:data.ownerName.trim(),email,role:'OWNER',businessId,businessName:data.businessName.trim(),verified:true};const trialEnds=new Date(Date.now()+data.trialDays*86400000).toISOString();const b:AdminBusiness={id:businessId,name:owner.businessName,email,ownerName:owner.name,ownerEmail:email,phone:data.phone,city:data.city,state:data.state,plan:data.plan,cycle:data.cycle,propertySlots:slots,status:'TRIAL',trialEnds,createdAt:new Date().toISOString(),usage:{properties:0,beds:0,staff:0}};await storeCredential(email,data.password,businessId);adminBusinesses=[b,...adminBusinesses];demoWorkspaces={...demoWorkspaces,[businessId]:emptyWorkspace(businessId,owner,{plan:data.plan,cycle:data.cycle,status:'TRIAL',propertySlots:slots,trialEnds,billingMode:'TRIAL'})};save('workspaces',demoWorkspaces);demoAdminLog(businessId,'OWNER_CREATED',`Platform administrator created the owner account for ${email} with ${slots} property subscription(s) and a ${data.trialDays}-day trial.`);saveSubscription();return {id:businessId,businessId,ownerId,name:b.name,email,ownerName:owner.name,ownerEmail:email,plan:data.plan,cycle:data.cycle,propertySlots:slots,status:'TRIAL',trialEnds,message:'Subscriber created. Share the login email and password securely with the client.'};
  }),
  resetOwnerPassword: (businessId:number,password:string) => request<{message:string}>('POST',`/admin/businesses/${businessId}/owner-password`,{password},async()=>{if(user.role!=='SUPER_ADMIN')throw new Error('Super admin access required.');if(password.length<8||password.length>128)throw new Error('Password must be between 8 and 128 characters.');const b=demoBusiness(businessId);const email=b.ownerEmail||b.email;if(!email)throw new Error('Owner account not found.');await storeCredential(email,password,businessId);demoAdminLog(businessId,'OWNER_PASSWORD_RESET','Platform administrator reset the owner password. No password is recorded.');saveSubscription();return {message:'Owner password reset. Share the new password securely with the client.'};}),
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
      if(data.propertyLimit!==undefined&&data.propertyLimit!==1)throw new Error('Each subscription covers exactly one property. Add subscriptions for more properties.');
      if (
        [data.propertyLimit, data.bedLimit, data.staffLimit].some(
          (v) => v !== undefined && (!Number.isInteger(v) || v < 1),
        )
      )
        throw new Error('Limit must be positive.');
      Object.assign(p, data, {propertyLimit:1});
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
    propertySlots?: number,
  ) =>
    request(
      'POST',
      `/admin/businesses/${id}/subscription`,
      { plan, cycle, days, reason, propertySlots },
      () => {
        const b = demoBusiness(id);
        if (b.status === 'SUSPENDED')
          throw new Error('Resume the business before granting access.');
        if (!Number.isInteger(days) || days < 1 || days > 3660)
          throw new Error('Activation days must be between 1 and 3660.');
        const slots=propertySlots===undefined?propertySlotsOf(b):propertyQuantity(propertySlots);ensureDemoCapacity(plan,id,slots);
        const now = new Date();
        const ends = new Date(now.getTime() + days * 86400000).toISOString();
        syncDemoBusiness(id, {
          plan,
          cycle,
          propertySlots: slots,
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
  createInvoice: (id: number, plan: string, cycle: string, additional?: number) =>
    request('POST', `/admin/businesses/${id}/invoices`, { plan, cycle, additional }, () => {
      const b = demoBusiness(id);
      const p = demoPlans.find((p) => p.name === plan);
      if (!p) throw new Error('Invalid plan.');const q=propertyQuote({plan:b.plan,cycle:b.cycle,status:b.status,billingMode:b.billingMode,endsAt:b.endsAt,propertySlots:b.propertySlots},cycle==='ANNUAL'?p.annualPrice:p.monthlyPrice,plan,cycle,additional||0);ensureDemoCapacity(plan,id,q.targetSlots);
      const i: SubscriptionInvoice = {
        id: nextId++,
        businessId: id,
        business: b.name,
        plan,
        cycle,
        amount: q.amount,
        quantity: q.quantity,
        kind: q.kind,
        currency: 'INR',
        status: 'PENDING',
        provider: 'MANUAL',
        createdAt: new Date().toISOString(),
      };
      invoices = [i, ...invoices];
      demoAdminLog(
        id,
        'INVOICE_CREATED',
        `Invoice PG-${i.id} created by platform admin for ${plan} · ${cycle}.`,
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
        if(target.kind==='LEGACY'&&target.businessId&&propertySlots(demoBusiness(target.businessId).propertySlots)>1)throw new Error('This historical invoice predates per-property billing. Create a new invoice for all current property subscriptions.');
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
        if (target.businessId) { const b=demoBusiness(target.businessId);const slots=target.kind==='ADDON'?addPropertySlots(propertySlots(b.propertySlots),target.quantity||1):target.kind==='LEGACY'?propertySlots(b.propertySlots):propertySlots(target.quantity);ensureDemoCapacity(target.plan,target.businessId,slots); }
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
          const now = Date.now();const addon=target.kind==='ADDON';const current=propertySlots(b.propertySlots);const slots=addon?addPropertySlots(current,target.quantity||1):target.kind==='LEGACY'?current:propertySlots(target.quantity);if(!addon&&target.kind!=='LEGACY'&&slots<current)throw new Error('This invoice no longer covers all property subscriptions.');if(addon&&(b.billingMode!=='PAID'||!b.endsAt||new Date(b.endsAt).getTime()<=now||b.plan!==target.plan||b.cycle!==target.cycle))throw new Error('This add-on invoice is no longer valid. Create a renewal invoice instead.');const p=demoPlans.find(p=>p.name===target.plan)!;
          let start = now;
          if (
            !addon && b.endsAt &&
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
            propertySlots: slots,
            startsAt: addon?b.startsAt:new Date(start).toISOString(),
            endsAt: addon?b.endsAt:ends,
            graceEnds: addon?b.graceEnds:new Date(new Date(ends).getTime()+3*86400000).toISOString(),
            amount: target.kind==='LEGACY'?target.amount:subscriptionPrice(target.cycle==='ANNUAL'?p.annualPrice:p.monthlyPrice,slots),
          });
          demoAdminLog(
            target.businessId,
            'INVOICE_PAID',
            `Invoice PG-${target.id} marked paid; ${target.plan} · ${target.cycle}. Reference: ${reference.trim().toUpperCase()}.${b.status === 'SUSPENDED' ? ' Access remains suspended until resumed.' : ''}`,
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
          date: today(),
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
          amount: 'budget' in data ? data.budget : old.amount,
          phone: data.phone ?? old.phone,
          property:
            properties.find((p) => p.id === data.propertyId)?.name ||
            old.property,
          assignee: data.assignedUserId
            ? teamMembers.find((m) => m.id === data.assignedUserId)?.name
            : undefined,
        };
        if (data.status) {
          const staged = changeDemoStage(
            old,
            data.status as LeadStage,
            data.lostReason ?? old.lostReason,
          );
          if (staged !== old)
            r = { ...r, status: staged.status, lostReason: staged.lostReason };
        }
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
        event(leadId, undefined, 'System', `Follow-up scheduled for ${dateTime(dueAt)}`);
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
          `Follow-up rescheduled for ${dateTime(dueAt)}`,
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
        phone: data.phone || '',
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
      read('settings-'+workspaceBusinessId, workspaceBusinessId===demoUser.businessId?read('settings', {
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
      }):{businessName:user.businessName,email:user.email,phone:'',city:'',state:'',billingDate:1,lateFee:0,timezone:'Asia/Kolkata',currency:'INR'}),
    ),
  save: (data: Record<string, unknown>) =>
    request('PUT', '/settings', data, () => {
      save('settings-'+workspaceBusinessId, data);if(workspaceBusinessId===demoUser.businessId)save('settings',data);if(data.businessName){user={...user,businessName:String(data.businessName)};save('user',user);}adminBusinesses=adminBusinesses.map(b=>b.id===workspaceBusinessId?{...b,name:String(data.businessName||b.name),email:String(data.email||b.email),phone:String(data.phone||b.phone||''),city:String(data.city||b.city||''),state:String(data.state||b.state||'')}:b);save('admin-businesses',adminBusinesses);
      if(data.billingDate) { rentSettings={...rentSettings,[workspaceBusinessId]:{...demoRentSettings(),day:Number(data.billingDate)}};save('rent-settings',rentSettings); }
      return data;
    }),
};
export const onboardingApi = {
  save: (data: Record<string, unknown>) =>
    request('POST', '/onboarding', data, () => {
      const floorCount = roomCapacity(data.floors || 1), roomCount = roomCapacity(data.rooms || 1), bedCount = roomCapacity(data.beds || 3);
      const plan = demoPlans.find(p => p.name === subscription.plan) || demoPlans[1];
      if (properties.filter(p => p.status !== 'Archived').length >= propertySlots(subscription.propertySlots)) throw new Error('Your property subscription limit has been reached. Add a property subscription to add another property.');
      if (floorCount * roomCount * bedCount > plan.bedLimit) throw new Error('This property has reached its plan bed limit. Upgrade to add more beds.');
      if(data.staffEmail&&staffCount()>=(demoPlans.find(p=>p.name===subscription.plan)||demoPlans[1]).staffLimit)throw new Error('Your plan staff limit has been reached. Upgrade to invite more staff.');
      save('onboarding-'+workspaceBusinessId, data);
      if(data.billingDate) { rentSettings = {...rentSettings,[workspaceBusinessId]:{...demoRentSettings(),day:Number(data.billingDate)}}; save('rent-settings',rentSettings); }
      user = {
        ...user,
        name: String(data.ownerName || user.name),
        businessName: String(data.businessName || user.businessName),
      };
      save('user', user);
      teamMembers=teamMembers.map(m=>m.role==='OWNER'?{...m,name:user.name}:m);saveTeam();
      adminBusinesses = adminBusinesses.map(b => b.id === user.businessId ? {...b,name:user.businessName,email:String(data.email || b.email),ownerName:user.name,ownerEmail:user.email,phone:String(data.phone || b.phone || ''),city:String(data.city || b.city || ''),state:String(data.state || b.state || '')} : b);
      save('admin-businesses',adminBusinesses);
      const p: Property = {
        id: id(),
        name: String(data.propertyName),
        code: 'PG-' + String(Date.now()).slice(-6),
        address: String(data.address),
        city: String(data.city || 'Pune'),
        state: String(data.state || 'Maharashtra'),
        pin: String(data.pin || '411057'),
        gender: 'Co-living',
        floors: floorCount,
        rooms: roomCount * floorCount,
        beds: roomCount * floorCount * bedCount,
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
        floor <= floorCount;
        floor++
      ) {
        for (
          let room = 1;
          room <= roomCount;
          room++
        ) {
          const roomId = id();
          const capacity = bedCount;
          newRooms.push({
            id: roomId,
            number: roomNumber(floor, room, roomCount),
            floor,
            propertyId: p.id,
            category: roomCategory(capacity),
            capacity,
            rent: p.rent,
            ac: false,
            bathroom: false,
            status: 'Available',
            beds: Array.from({ length: capacity }, (_, i) => ({
              id: id(),
              roomId,
              number: bedNumber(i),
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

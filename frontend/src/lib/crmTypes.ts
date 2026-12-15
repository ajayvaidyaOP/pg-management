export type LeadStage =
  | 'New Enquiry'
  | 'Contacted'
  | 'Visit Scheduled'
  | 'Visited'
  | 'Interested'
  | 'Booking Confirmed'
  | 'Converted'
  | 'Lost';
export interface Lead {
  id: number;
  name: string;
  phone: string;
  email?: string;
  property?: string;
  propertyId?: number;
  status: LeadStage;
  budget?: number;
  amount?: number;
  source?: string;
  priority?: string;
  assignedUserId?: number;
  assignee?: string;
  description?: string;
  lostReason?: string;
  tenantId?: number;
  date?: string;
  activities?: CrmActivity[];
  followups?: Followup[];
  bookings?: Booking[];
  nextFollowUp?: Followup;
}
export interface CrmAssignee {
  id: number;
  name: string;
  role: string;
  propertyIds?: number[];
}
export interface CrmActivity {
  id: number;
  leadId?: number;
  tenantId?: number;
  leadName?: string;
  propertyId?: number;
  type: string;
  note: string;
  createdAt: string;
  actor?: string;
}
export interface Followup {
  id: number;
  leadId: number;
  leadName?: string;
  propertyId?: number;
  property?: string;
  assignee?: string;
  dueAt: string;
  status: string;
  note?: string;
  assignedUserId?: number;
  completedAt?: string;
}
export interface CrmOverview {
  total: number;
  active: number;
  converted: number;
  lost: number;
  conversionRate: number;
  pipelineValue: number;
  confirmedBookings: number;
  overdue: number;
  today: number;
  upcoming: number;
  stages: { name: string; count: number }[];
  sources: { name: string; count: number }[];
  assignees: { id: number; name: string; count: number }[];
  followups: Followup[];
  activities: CrmActivity[];
}
export interface Booking {
  id: number;
  name: string;
  status: string;
  property?: string;
  propertyId?: number;
  leadId?: number;
  bedId?: number;
  tenantId?: number;
  room?: string;
  bed?: string;
  date: string;
  amount?: number;
  description?: string;
}
export interface LedgerItem {
  id: number;
  tenantId?: number;
  propertyId?: number;
  category: string;
  status: string;
  amount: number;
  date: string;
  method?: string;
  reference?: string;
  notes?: string;
}
export interface TenantProfile {
  lead?: Lead;
  id: number;
  name: string;
  phone: string;
  email?: string;
  property: string;
  propertyId?: number;
  room?: string;
  bed?: string;
  roomId?: number;
  bedId?: number;
  status: string;
  rent: number;
  deposit: number;
  joined: string;
  checkout?: string;
  activities: CrmActivity[];
  payments: LedgerItem[];
  deposits: LedgerItem[];
  bookings: Booking[];
  complaints: import('./types').WorkspaceRecord[];
  agreements: import('./types').WorkspaceRecord[];
  documents: import('./types').WorkspaceRecord[];
  visitors: import('./types').WorkspaceRecord[];
}
export interface Plan {
  id?: number;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  propertyLimit: number;
  bedLimit: number;
  staffLimit: number;
  storageMb?: number;
  reporting?: boolean;
  integrations?: boolean;
}
export interface SubscriptionState {
  id?: number;
  plan: string;
  cycle: string;
  status: string;
  trialEnds?: string;
  startsAt?: string;
  endsAt?: string;
  graceEnds?: string;
  amount?: number;
  billingMode?: string;
  daysRemaining?: number;
}
export interface SubscriptionInvoice {
  id: number;
  businessId?: number;
  plan: string;
  cycle: string;
  amount: number;
  currency: string;
  status: string;
  provider: string;
  orderId?: string;
  paymentId?: string;
  reference?: string;
  notes?: string;
  business?: string;
  businessEmail?: string;
  createdAt?: string;
  paidAt?: string;
  mode?: string;
  keyId?: string;
}
export interface SubscriptionData {
  current: Plan;
  plans: Plan[];
  subscription: SubscriptionState;
  usage: { properties: number; beds: number; staff: number };
  invoices: SubscriptionInvoice[];
  provider: string;
}
export interface AdminBusiness {
  id: number;
  name: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  ownerName?: string;
  ownerEmail?: string;
  plan: string;
  cycle: string;
  status: string;
  trialEnds?: string;
  startsAt?: string;
  endsAt?: string;
  graceEnds?: string;
  amount?: number;
  createdAt?: string;
  paid?: boolean;
  paidInvoices?: number;
  lifetimePaid?: number;
  pendingInvoices?: number;
  lastPaidAt?: string;
  previousStatus?: string;
  billingMode?: string;
  usage?: { properties: number; beds: number; staff: number };
}
export interface AdminOverview {
  businesses: number;
  active: number;
  paidSubscribers: number;
  activePaid: number;
  trials: number;
  expired: number;
  pastDue: number;
  suspended: number;
  cancelled: number;
  pendingInvoices: number;
  pendingAmount: number;
  collected: number;
  mrr: number;
  arr: number;
  trialsExpiring: number;
  requests: number;
  newBusinesses: number;
}
export interface AdminActivity {
  id?: number;
  businessId?: number;
  type: string;
  note: string;
  actor?: string;
  createdAt: string;
}
export interface AdminSubscriber {
  business: AdminBusiness;
  subscription: SubscriptionState;
  invoices: SubscriptionInvoice[];
  requests: PlanRequest[];
  activities: AdminActivity[];
}
export interface PlanRequest {
  id: number;
  businessId: number;
  business: string;
  plan: string;
  cycle: string;
  status: string;
  createdAt: string;
}
export interface TeamMember {
  id: number;
  name: string;
  email: string;
  role: string;
  enabled?: boolean;
  verified?: boolean;
  status?: string;
  propertyIds?: number[];
  inviteUrl?: string;
  inviteToken?: string;
  delivery?: string;
  inviteExpires?: string;
}
export const leadStages: LeadStage[] = [
  'New Enquiry',
  'Contacted',
  'Visit Scheduled',
  'Visited',
  'Interested',
  'Booking Confirmed',
  'Converted',
  'Lost',
];
export const planDetails: Record<
  string,
  { description: string; features: string[] }
> = {
  Starter: {
    description: 'For independent PG owners',
    features: [
      '1 property · 50 beds',
      '2 staff members',
      'Lead & booking CRM',
      'Rent and deposit tracking',
    ],
  },
  Growth: {
    description: 'For growing PG businesses',
    features: [
      '5 properties · 250 beds',
      '10 staff members',
      'Full CRM & operational reports',
      'Complaints, staff and inventory',
    ],
  },
  Business: {
    description: 'For multi-property operators',
    features: [
      '15 properties · 1,000 beds',
      '30 staff members',
      'All operational modules',
      'Integrations & advanced reports',
    ],
  },
  Enterprise: {
    description: 'For large-scale operations',
    features: [
      'Unlimited properties & beds',
      'Unlimited staff',
      'All modules & integrations',
      'Dedicated onboarding support',
    ],
  },
};

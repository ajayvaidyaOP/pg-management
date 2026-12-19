import { BedDouble, BellRing, Boxes, Building2, CalendarCheck, ChartNoAxesCombined, ClipboardCheck, ClipboardList, CreditCard, DoorOpen, FileText, FolderOpen, LayoutDashboard, MessageSquareText, Plug, ReceiptText, Settings, ShieldCheck, Sparkles, UserRoundCog, Users, Utensils, Wallet, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const navigation: {
  title: string;
  items: { label: string; path: string; icon: LucideIcon; badge?: string }[];
}[] = [
  {
    title: 'OVERVIEW',
    items: [{ label: 'Dashboard', path: '/', icon: LayoutDashboard }],
  },
  {
    title: 'PROPERTY OPERATIONS',
    items: [
      { label: 'Properties', path: '/properties', icon: Building2 },
      { label: 'Rooms & Beds', path: '/rooms', icon: BedDouble },
      { label: 'Tenants', path: '/tenants', icon: Users },
      { label: 'Enquiries', path: '/enquiries', icon: MessageSquareText },
      { label: 'Bookings', path: '/bookings', icon: CalendarCheck },
      { label: 'Check-in / Check-out', path: '/check-in-out', icon: DoorOpen },
    ],
  },
  {
    title: 'FINANCIALS',
    items: [
      { label: 'Rent & Payments', path: '/payments', icon: Wallet },
      { label: 'Rent reminders', path: '/rent-reminders', icon: BellRing },
      { label: 'Invoices', path: '/invoices', icon: ReceiptText },
      { label: 'Expenses', path: '/expenses', icon: CreditCard },
      { label: 'Deposits', path: '/deposits', icon: ShieldCheck },
      { label: 'Reports', path: '/reports', icon: ChartNoAxesCombined },
    ],
  },
  {
    title: 'OPERATIONS',
    items: [
      { label: 'Staff', path: '/staff', icon: Users },
      { label: 'Complaints', path: '/complaints', icon: MessageSquareText },
      { label: 'Maintenance', path: '/maintenance', icon: Wrench },
      { label: 'Visitors', path: '/visitors', icon: DoorOpen },
      { label: 'Attendance', path: '/attendance', icon: ClipboardCheck },
      { label: 'Food & Mess', path: '/food', icon: Utensils },
      { label: 'Inventory', path: '/inventory', icon: Boxes },
    ],
  },
  {
    title: 'MANAGEMENT',
    items: [
      { label: 'Agreements', path: '/agreements', icon: FileText },
      { label: 'Documents', path: '/documents', icon: FolderOpen },
      { label: 'Notifications', path: '/notifications', icon: BellRing },
      { label: 'Analytics', path: '/analytics', icon: ChartNoAxesCombined },
    ],
  },
  {
    title: 'SETTINGS',
    items: [
      { label: 'Business Settings', path: '/settings', icon: Settings },
      { label: 'Managers', path: '/managers', icon: Users },
      { label: 'Users & Permissions', path: '/users', icon: UserRoundCog },
      { label: 'Profile', path: '/profile', icon: UserRoundCog },
      { label: 'Subscription', path: '/subscription', icon: Sparkles },
      { label: 'Integrations', path: '/integrations', icon: Plug },
      { label: 'Audit Logs', path: '/audit', icon: ClipboardList },
    ],
  },
];

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  ClipboardList,
  CreditCard,
  DoorOpen,
  FileText,
  FolderOpen,
  Headphones,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Utensils,
  Wallet,
  Wrench,
  X,
  BedDouble,
  Boxes,
  KeyRound,
  ReceiptText,
  Plug,
  UserRoundCog,
  BellRing,
  CalendarClock,
  ClipboardCheck,
  ArrowUpRight,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '../lib/context';
import {
  auth,
  crmApi,
  demoEnabled,
  getMode,
  notificationApi,
  tenantApi,
} from '../lib/api';
import type { Followup } from '../lib/crmTypes';
import { followupBucket } from '../lib/crmAnalytics';
import { Avatar, Button, IconButton, Modal, Toast } from './ui';
import type { Notification } from '../lib/types';
import { cn } from '../lib/utils';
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
      { label: 'Users & Permissions', path: '/users', icon: UserRoundCog },
      { label: 'Subscription', path: '/subscription', icon: Sparkles },
      { label: 'Integrations', path: '/integrations', icon: Plug },
      { label: 'Audit Logs', path: '/audit', icon: ClipboardList },
    ],
  },
];
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-icon">
        <House size={24} strokeWidth={2.1} />
        <span />
      </span>
      {!compact && (
        <div>
          <strong>
            staywise<span>.</span>
          </strong>
          <small>PG MANAGEMENT</small>
        </div>
      )}
    </div>
  );
}
export default function Shell({ children }: { children: ReactNode }) {
  const {
    user,
    setUser,
    properties,
    property,
    setProperty,
    toast,
    toasts,
    dismiss,
    dark,
    toggleDark,
  } = useApp();
  const platform = user?.role === 'SUPER_ADMIN';
  const previewAdmin =
    demoEnabled && getMode() === 'demo' && user?.role === 'OWNER';
  const menu = platform
    ? [
        {
          title: 'PLATFORM',
          items: [
            { label: 'Platform admin', path: '/admin', icon: ShieldCheck },
          ],
        },
      ]
    : navigation.flatMap((group, index) =>
        index === 0 && previewAdmin
          ? [
              group,
              {
                title: 'PLATFORM',
                items: [
                  {
                    label: 'Platform admin',
                    path: '/admin',
                    icon: ShieldCheck,
                  },
                ],
              },
            ]
          : [group],
      );
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [profile, setProfile] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [bell, setBell] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [tenantResults, setTenantResults] = useState<
    { id: number; name: string }[]
  >([]);
  const [leadResults, setLeadResults] = useState<
    { id: number; name: string }[]
  >([]);
  const [reminders, setReminders] = useState<Followup[]>([]);
  const [help, setHelp] = useState(false);
  const [workspace, setWorkspace] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const refresh = () =>
      notificationApi
        .list()
        .then(setNotifications)
        .catch(() => {});
    if (!platform) refresh();
    if (!platform) window.addEventListener('staywise-notifications', refresh);
    return () => window.removeEventListener('staywise-notifications', refresh);
  }, [platform]);
  useEffect(() => {
    const refresh = () => {
      if (
        user &&
        [
          'OWNER',
          'BUSINESS_ADMIN',
          'PROPERTY_MANAGER',
          'RECEPTIONIST',
        ].includes(user.role)
      )
        crmApi
          .followups()
          .then(setReminders)
          .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('staywise-crm', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('staywise-crm', refresh);
    };
  }, [user?.role]);
  useEffect(() => {
    setMobile(false);
    setProfile(false);
    setBell(false);
  }, [location.pathname]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (!platform && (e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearch((s) => !s);
      }
      if (e.key === 'Escape') {
        setSearch(false);
        setBell(false);
        setProfile(false);
        setWorkspace(false);
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [platform]);
  useEffect(() => {
    if (search) setTimeout(() => searchRef.current?.focus(), 50);
  }, [search]);
  useEffect(() => {
    if (!platform && query.length > 1) {
      tenantApi
        .list()
        .then((t) =>
          setTenantResults(
            t
              .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
              .slice(0, 4),
          ),
        )
        .catch(() => {});
      if (
        user &&
        [
          'OWNER',
          'BUSINESS_ADMIN',
          'PROPERTY_MANAGER',
          'RECEPTIONIST',
        ].includes(user.role)
      )
        crmApi
          .leads()
          .then((l) =>
            setLeadResults(
              l
                .filter((x) =>
                  `${x.name} ${x.phone}`
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .slice(0, 4),
            ),
          )
          .catch(() => {});
    } else {
      setTenantResults([]);
      setLeadResults([]);
    }
  }, [query, user?.role, platform]);
  const current =
    menu.flatMap((g) => g.items).find((i) => i.path === location.pathname)
      ?.label || (platform ? 'Platform admin' : 'Dashboard');
  const unread = notifications.filter((n) => !n.read).length;
  const dueReminders = reminders.filter(
    (f) =>
      (!property || String(f.propertyId) === property) &&
      followupBucket(f.dueAt) !== 'upcoming',
  );
  const markRead = async (id?: number) => {
    try {
      if (id) await notificationApi.read(id);
      else await notificationApi.readAll();
      setNotifications(await notificationApi.list());
    } catch {
      toast('Unable to update notifications', undefined, 'error');
    }
  };
  const logout = async () => {
    await auth.logout();
    setUser(null);
    navigate('/login');
  };
  const searchItems = menu
    .flatMap((g) => g.items)
    .filter(
      (i) => i.label.toLowerCase().includes(query.toLowerCase()) || !query,
    );
  return (
    <div className={cn('app-shell', collapsed && 'sidebar-collapsed')}>
      {mobile && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={cn('sidebar', mobile && 'sidebar-mobile-open')}>
        <div className="sidebar-brand">
          <Logo compact={collapsed} />
          <IconButton
            onClick={() => {
              if (window.innerWidth < 1024) setMobile(false);
              else setCollapsed(!collapsed);
            }}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </IconButton>
        </div>
        <div className="workspace-wrap">
          <button
            className="workspace-switcher"
            onClick={() => {
              if (!platform) setWorkspace(!workspace);
            }}
          >
            <span className="workspace-icon">
              {platform ? <ShieldCheck size={19} /> : <Building2 size={19} />}
            </span>
            {!collapsed && (
              <>
                <span>
                  <strong>
                    {platform
                      ? 'Staywise Platform'
                      : user?.businessName || 'Urban Nest Living'}
                  </strong>
                  <small>
                    {platform
                      ? demoEnabled && getMode() === 'demo'
                        ? 'Demo platform'
                        : 'Platform administration'
                      : getMode() === 'demo'
                        ? 'Demo workspace'
                        : 'Business workspace'}
                  </small>
                </span>
                <ChevronsUpDown size={15} />
              </>
            )}
          </button>
          {workspace && !platform && (
            <div className="dropdown workspace-dropdown">
              <div className="dropdown-label">YOUR WORKSPACE</div>
              <button
                onClick={() => {
                  setWorkspace(false);
                  navigate('/settings');
                }}
              >
                <Building2 size={17} />
                {user?.businessName || 'Urban Nest Living'}
                <span className="ml-auto text-primary-600">✓</span>
              </button>
              <button
                onClick={() => {
                  setWorkspace(false);
                  navigate('/onboarding');
                }}
              >
                <Plus size={17} />
                Set up a new business
              </button>
            </div>
          )}
        </div>
        <nav className="sidebar-nav">
          {menu.map((group) => (
            <div className="nav-group" key={group.title}>
              {!collapsed && <div className="nav-label">{group.title}</div>}
              {group.items.map((item) => (
                <NavLink
                  to={item.path}
                  end={item.path === '/'}
                  key={item.path}
                  title={collapsed ? item.label : undefined}
                  onClick={(e) => {
                    if (previewAdmin && item.path === '/admin') {
                      e.preventDefault();
                      auth
                        .demoAdmin()
                        .then((u) => {
                          setUser(u);
                          navigate('/admin');
                        })
                        .catch((error) =>
                          toast(
                            'Platform demo unavailable',
                            error.message,
                            'error',
                          ),
                        );
                    }
                  }}
                  className={({ isActive }) =>
                    cn('nav-item', isActive && 'active')
                  }
                >
                  <item.icon size={18} strokeWidth={1.8} />
                  {!collapsed && (
                    <>
                      <span>{item.label}</span>
                      {item.badge && (
                        <span
                          className={cn(
                            'nav-badge',
                            item.path === '/complaints' && 'nav-badge-red',
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {!collapsed && !platform && (
            <div className="help-card">
              <div className="help-icon">
                <Headphones size={19} />
              </div>
              <div>
                <strong>Need a hand?</strong>
                <button onClick={() => setHelp(true)}>
                  We're here to help <ArrowUpRight size={13} />
                </button>
              </div>
            </div>
          )}
          {!platform && (
            <button className="sidebar-footer" onClick={() => setHelp(true)}>
              <CircleHelp size={18} />
              {!collapsed && (
                <>
                  <span>Help & getting started</span>
                  <ArrowUpRight size={15} />
                </>
              )}
            </button>
          )}
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <IconButton
              className="mobile-menu"
              onClick={() => setMobile(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </IconButton>
            <span className="breadcrumb">
              <span>{platform ? 'Platform' : 'Workspace'}</span>
              <ChevronRight size={15} />
              <strong>{current}</strong>
            </span>
          </div>
          <div className="topbar-actions">
            {!platform && (
              <button className="global-search" onClick={() => setSearch(true)}>
                <Search size={17} />
                <span>Search anything...</span>
                <kbd>⌘ K</kbd>
              </button>
            )}
            {!platform && (
              <div className="property-select">
                <Building2 size={17} />
                <select
                  aria-label="Filter by property"
                  value={property}
                  onChange={(e) => setProperty(e.target.value)}
                >
                  <option value="">All properties</option>
                  {properties
                    .filter((p) => p.status !== 'Archived')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
                <ChevronDown size={14} />
              </div>
            )}
            {!platform && (
              <div className="bell-wrap">
                <IconButton
                  aria-label="Notifications"
                  onClick={() => setBell(!bell)}
                >
                  <Bell size={20} />
                  {(unread > 0 || dueReminders.length > 0) && (
                    <span className="notification-dot" />
                  )}
                </IconButton>
                {bell && (
                  <div className="dropdown notification-dropdown">
                    <div className="notification-heading">
                      <h3>
                        Notifications <span>{unread}</span>
                      </h3>
                      <button onClick={() => markRead()}>Mark all read</button>
                    </div>
                    {dueReminders.length > 0 && (
                      <button
                        className="notification-item crm-header-reminder"
                        onClick={() => {
                          setBell(false);
                          navigate('/enquiries?view=followups');
                        }}
                      >
                        <span className="notification-icon">
                          <CalendarClock size={17} />
                        </span>
                        <span>
                          <strong>
                            CRM follow-ups · {dueReminders.length} due
                          </strong>
                          <small>
                            Open your enquiry reminders and take action.
                          </small>
                        </span>
                        <ArrowRight size={15} />
                      </button>
                    )}
                    {notifications.map((n) => (
                      <button
                        className={cn('notification-item', !n.read && 'unread')}
                        key={n.id}
                        onClick={() => markRead(n.id)}
                      >
                        <span className="notification-icon">
                          <Bell size={17} />
                        </span>
                        <span>
                          <strong>{n.title}</strong>
                          <small>{n.message}</small>
                          <em>{n.time}</em>
                        </span>
                        {!n.read && <i />}
                      </button>
                    ))}
                    <button
                      className="notification-footer"
                      onClick={() => navigate('/notifications')}
                    >
                      View all notifications <ArrowRight size={15} />
                    </button>
                  </div>
                )}
              </div>
            )}
            <span className="topbar-divider" />
            <div className="profile-wrap">
              <button
                className="profile-button"
                onClick={() => setProfile(!profile)}
              >
                <Avatar name={user?.name || 'Ajay Kumar'} size="sm" />
                <span>
                  <strong>{user?.name || 'Ajay Kumar'}</strong>
                  <small>
                    {user?.role === 'OWNER'
                      ? 'Business owner'
                      : user?.role?.replaceAll('_', ' ') || 'Business owner'}
                  </small>
                </span>
                <ChevronDown size={14} />
              </button>
              {profile && (
                <div className="dropdown profile-dropdown">
                  <div className="dropdown-label">
                    {user?.email || 'ajay@urbannest.in'}
                  </div>
                  {!platform && (
                    <button onClick={() => navigate('/settings')}>
                      <Settings size={17} />
                      Account settings
                    </button>
                  )}
                  <button onClick={toggleDark}>
                    {dark ? <Sun size={17} /> : <Moon size={17} />}{' '}
                    {dark ? 'Light mode' : 'Dark mode'}
                  </button>
                  {!platform && (
                    <button onClick={() => navigate('/subscription')}>
                      <Sparkles size={17} />
                      Manage subscription
                    </button>
                  )}
                  {(platform || previewAdmin) && (
                    <button onClick={() => navigate('/admin')}>
                      <ShieldCheck size={17} />
                      Platform admin
                    </button>
                  )}
                  <button className="danger" onClick={logout}>
                    <LogOut size={17} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="main-content">{children}</main>
        <footer className="app-footer">
          <span>© 2026 Staywise. Built for better living.</span>
          <span>
            <span className="live-dot" />
            {platform
              ? getMode() === 'demo'
                ? 'Demo platform · local preview'
                : 'Platform connected'
              : getMode() === 'demo'
                ? 'Demo workspace · local preview'
                : 'Workspace connected'}{' '}
            <span className="footer-divider">·</span>{' '}
            <button onClick={() => setHelp(true)}>Help center</button>
          </span>
        </footer>
      </div>
      <div className="toast-stack">
        {toasts.map((t) => (
          <Toast key={t.id} {...t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
      {search && !platform && (
        <Modal
          title="Search your workspace"
          description="Jump to a module, property, tenant, or enquiry."
          onClose={() => setSearch(false)}
        >
          <div className="search-modal">
            <div className="search-input">
              <Search size={19} />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search anything..."
              />
            </div>
            <div className="search-results">
              {searchItems.slice(0, 8).map((i) => (
                <button
                  key={i.path}
                  onClick={() => {
                    navigate(i.path);
                    setSearch(false);
                    setQuery('');
                  }}
                >
                  <i.icon size={19} />
                  <span>{i.label}</span>
                  <ArrowRight size={16} />
                </button>
              ))}
              {properties
                .filter(
                  (p) =>
                    query && p.name.toLowerCase().includes(query.toLowerCase()),
                )
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setProperty(String(p.id));
                      navigate('/properties');
                      setSearch(false);
                    }}
                  >
                    <Building2 size={19} />
                    <span>{p.name}</span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              {tenantResults.map((t) => (
                <button
                  key={`tenant-${t.id}`}
                  onClick={() => {
                    navigate(`/tenants?search=${encodeURIComponent(t.name)}`);
                    setSearch(false);
                    setQuery('');
                  }}
                >
                  <Users size={19} />
                  <span>{t.name}</span>
                  <ArrowRight size={16} />
                </button>
              ))}
              {leadResults.map((l) => (
                <button
                  key={`lead-${l.id}`}
                  onClick={() => {
                    navigate(`/enquiries?lead=${l.id}`);
                    setSearch(false);
                    setQuery('');
                  }}
                >
                  <MessageSquareText size={19} />
                  <span>Enquiry: {l.name}</span>
                  <ArrowRight size={16} />
                </button>
              ))}
              {searchItems.length === 0 &&
                !tenantResults.length &&
                !leadResults.length && (
                  <p className="muted p-4">
                    No matching records. Try “properties”, “Aarav” or an enquiry
                    name.
                  </p>
                )}
            </div>
          </div>
        </Modal>
      )}
      {help && (
        <Modal
          title="How can we help?"
          description="Everything you need to get the most out of Staywise."
          onClose={() => setHelp(false)}
        >
          <div className="help-options">
            <button
              onClick={() => {
                setHelp(false);
                navigate('/onboarding');
              }}
            >
              <BookOpen size={23} />
              <span>
                <strong>Getting started guide</strong>
                <small>Set up your business in seven simple steps.</small>
              </span>
              <ArrowRight size={18} />
            </button>
            <button
              onClick={() => {
                setHelp(false);
                navigate('/properties');
              }}
            >
              <Building2 size={23} />
              <span>
                <strong>Manage your properties</strong>
                <small>Add properties, rooms, and beds.</small>
              </span>
              <ArrowRight size={18} />
            </button>
            <a href="mailto:support@staywise.in">
              <Headphones size={23} />
              <span>
                <strong>Contact support</strong>
                <small>support@staywise.in</small>
              </span>
              <ArrowUpRight size={18} />
            </a>
          </div>
        </Modal>
      )}
    </div>
  );
}

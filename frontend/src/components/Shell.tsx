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
import { demoAccounts } from '../lib/demo';
import { followupBucket } from '../lib/crmAnalytics';
import { Avatar, Button, IconButton, Modal, Toast } from './ui';
import DemoGuide from './DemoGuide';
import { MobileBottomNav, MobileMore } from './mobile/More';
import type { Notification } from '../lib/types';
import { cn, errorMessage, notificationTime } from '../lib/utils';
import { brand, isDemoAdminEmail } from '../lib/brand';
import { navigation } from '../lib/navigation';
export { navigation } from '../lib/navigation';
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand" title={brand.name}>
      <span className="brand-icon">
        <House size={24} strokeWidth={2.1} />
        <span />
      </span>
      {!compact && (
        <div>
          <strong>
            {brand.name}<span aria-hidden="true" />
          </strong>
          <small>PG MANAGEMENT</small>
        </div>
      )}
    </div>
  );
}
export function BrandCredit() {
  return <span className="brand-credit">Powered by <strong>{brand.creator}</strong></span>;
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
            { label: 'Subscribers', path: '/admin?tab=subscribers', icon: Users },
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
                  { label: 'Subscribers', path: '/admin?tab=subscribers', icon: Users },
                ],
              },
            ]
          : [group],
      );
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const resize = () => { if (window.innerWidth < 1024) setCollapsed(false); };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const [mobile, setMobile] = useState(false);
  const [more, setMore] = useState(false);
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
  const [guide, setGuide] = useState(false);
  const [workspace, setWorkspace] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const searchRef = useRef<HTMLInputElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (bellRef.current && !bellRef.current.contains(target)) setBell(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfile(false);
      if (workspaceRef.current && !workspaceRef.current.contains(target)) setWorkspace(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);
  useEffect(() => {
    const refresh = () =>
      notificationApi
        .list()
        .then(setNotifications)
        .catch(() => {});
    if (!platform) refresh();
    if (!platform) window.addEventListener('kirayabook-notifications', refresh);
    return () => window.removeEventListener('kirayabook-notifications', refresh);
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
    window.addEventListener('kirayabook-crm', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('kirayabook-crm', refresh);
    };
  }, [user?.role]);
  useEffect(() => {
    setMobile(false);
    setMore(false);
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
        setMore(false);
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [platform]);
  useEffect(() => {
    if (!search) return;
    const timer = window.setTimeout(() => searchRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (!platform && query.length > 1) {
      let active = true;
      tenantApi
        .list()
        .then((t) => {
          if (!active) return;
          setTenantResults(
            t
              .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
              .slice(0, 4),
          );
        })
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
          .then((l) => {
            if (!active) return;
            setLeadResults(
              l
                .filter((x) =>
                  `${x.name} ${x.phone}`
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .slice(0, 4),
            );
          })
          .catch(() => {});
      return () => {
        active = false;
      };
    }
    setTenantResults([]);
    setLeadResults([]);
  }, [query, user?.role, platform]);
  const current =
    menu.flatMap((g) => g.items).find((i) => i.path === (location.pathname === '/admin' && new URLSearchParams(location.search).get('tab') === 'subscribers' ? '/admin?tab=subscribers' : location.pathname))?.label || (platform ? 'Platform admin' : 'Dashboard');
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
    try {
      await auth.logout();
    } catch (e) {
      toast('Unable to sign out', errorMessage(e), 'error');
      return;
    }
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
        <div className="workspace-wrap" ref={workspaceRef}>
          <button
            className="workspace-switcher"
            aria-haspopup={platform ? undefined : 'menu'}
            aria-expanded={platform ? undefined : workspace}
            aria-label={platform ? `${brand.platform} workspace` : `Switch workspace: ${user?.businessName || 'Urban Nest Living'}`}
            aria-disabled={platform || undefined}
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
                      ? brand.platform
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
            <div className="dropdown workspace-dropdown" role="menu">
              <div className="dropdown-label">YOUR WORKSPACE</div>
              <button
                onClick={() => {
                  setWorkspace(false);
        setMore(false);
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
        setMore(false);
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
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
                    if (previewAdmin && item.path.startsWith('/admin')) {
                      e.preventDefault();
                      auth
                        .demoAdmin()
                        .then((u) => {
                          setUser(u);
                          navigate(item.path);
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
                  className={({ isActive }: { isActive: boolean }) => { const tab = new URLSearchParams(location.search).get('tab'); const selected = item.path.startsWith('/admin') ? location.pathname === '/admin' && (item.path.includes('?') ? tab === 'subscribers' : !tab || tab === 'overview') : isActive; return cn('nav-item', selected && 'active'); }}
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
          <button className="sidebar-footer" onClick={() => setHelp(true)}>
              <CircleHelp size={18} />
              {!collapsed && (
                <>
                  <span>Help & getting started</span>
                  <ArrowUpRight size={15} />
                </>
              )}
          </button>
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
              <button
                className="global-search"
                onClick={() => setSearch(true)}
              >
                <Search size={17} aria-hidden="true" />
                <span>Search anything...</span>
                <kbd aria-hidden="true">⌘ K</kbd>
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
              <div className="bell-wrap" ref={bellRef}>
                <IconButton
                  aria-label="Notifications"
                  aria-describedby={unread > 0 ? 'bell-unread-count' : undefined}
                  aria-haspopup="menu"
                  aria-expanded={bell}
                  onClick={() => setBell(!bell)}
                >
                  <Bell size={20} />
                  {(unread > 0 || dueReminders.length > 0) && (
                    <span className="notification-dot" />
                  )}
                  {unread > 0 && (
                    <span id="bell-unread-count" className="sr-only">
                      {unread} unread notifications
                    </span>
                  )}
                </IconButton>
                {bell && (
                  <div className="dropdown notification-dropdown" role="menu">
                    <div className="notification-heading">
                      <h3>
                        Notifications <span>{unread}</span>
                      </h3>
                      <button
                        onClick={() => markRead()}
                        disabled={unread === 0}
                        aria-label="Mark all notifications as read"
                      >
                        Mark all read
                      </button>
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
                          <em>{notificationTime(n.time)}</em>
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
            <div className="profile-wrap" ref={profileRef}>
              <button
                className="profile-button"
                aria-haspopup="menu"
                aria-expanded={profile}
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
                <div className="dropdown profile-dropdown" role="menu">
                  <div className="dropdown-label">
                    {user?.email || 'ajay@urbannest.in'}
                  </div>
                  {!platform && (
                    <button onClick={() => navigate('/profile')}>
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
                  {demoEnabled && platform && (getMode() === 'demo' || isDemoAdminEmail(user?.email)) && (
                    <button onClick={async () => { try { const u = await auth.login(demoAccounts.subscriber.email, demoAccounts.subscriber.password); setUser(u); setProfile(false); navigate('/'); } catch (e: any) { toast('Unable to switch demo', e.message, 'error'); } }}>
                      <Building2 size={17} /> Open subscriber demo
                    </button>
                  )}
                  {(previewAdmin || (demoEnabled && user?.email === demoAccounts.subscriber.email)) && (
                    <button onClick={async () => { try { const u = await auth.demoAdmin(); setUser(u); setProfile(false); navigate('/admin'); } catch (e: any) { toast('Unable to switch demo', e.message, 'error'); } }}>
                      <ShieldCheck size={17} /> Open super admin demo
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
          <span>© 2026 {brand.name}. <BrandCredit /></span>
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
      <MobileBottomNav open={more} setOpen={setMore} platform={platform} />
      {more && <MobileMore showPlatform={previewAdmin} onClose={() => setMore(false)} onHelp={() => setHelp(true)} onPlatform={async () => { if (previewAdmin) { try { setUser(await auth.demoAdmin()); navigate('/admin'); } catch (e) { toast('Platform demo unavailable', (e as Error).message, 'error'); } } else navigate('/admin'); }} />}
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
                aria-label="Search modules, properties, tenants and enquiries"
                role="searchbox"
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
                !leadResults.length &&
                !(
                  query &&
                  properties.some((p) =>
                    p.name.toLowerCase().includes(query.toLowerCase()),
                  )
                ) && (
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
          description={`Everything you need to get the most out of ${brand.name}.`}
          onClose={() => setHelp(false)}
        >
          <div className="help-options">
            {demoEnabled && <button onClick={() => { setHelp(false); setGuide(true); }}><Sparkles size={23} /><span><strong>Demo walkthrough</strong><small>Learn what each role can do and where to start.</small></span><ArrowRight size={18} /></button>}
            {platform ? <><button onClick={() => { setHelp(false); navigate('/admin?tab=subscribers'); }}><Users size={23} /><span><strong>Manage subscribers</strong><small>Provision owners and manage access.</small></span><ArrowRight size={18} /></button><button onClick={() => { setHelp(false); navigate('/admin?tab=invoices'); }}><ReceiptText size={23} /><span><strong>Review invoices</strong><small>See pending invoices and verify payments.</small></span><ArrowRight size={18} /></button></> : <><button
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
            </>}
            <a href={`mailto:${brand.supportEmail}`}>
              <Headphones size={23} />
              <span>
                <strong>Contact support</strong>
                <small>{brand.supportEmail}</small>
              </span>
              <ArrowUpRight size={18} />
            </a>
          </div>
        </Modal>
      )}
      {guide && <DemoGuide onClose={() => setGuide(false)} />}
    </div>
  );
}

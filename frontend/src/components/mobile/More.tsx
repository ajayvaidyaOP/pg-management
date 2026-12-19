import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Building2, ChevronRight, LayoutDashboard, LifeBuoy, Menu, ShieldCheck, UserRound, Users } from 'lucide-react';
import { auth } from '../../lib/api';
import { useApp } from '../../lib/context';
import { navigation } from '../../lib/navigation';
import { cn } from '../../lib/utils';
import { Modal } from '../ui';

const groupLabels: Record<string,string> = { 'PROPERTY OPERATIONS':'Property', FINANCIALS:'Money', OPERATIONS:'Operations', MANAGEMENT:'Management', SETTINGS:'Settings' };
const bottomNavPaths = new Set(['/', '/properties', '/tenants', '/profile']);

export function MobileBottomNav({ open, setOpen, platform }: { open:boolean; setOpen:(value:boolean)=>void; platform:boolean }) {
  const location=useLocation(); const navigate=useNavigate();
  const items = platform
    ? [{ label:'Platform admin', path:'/admin', icon:ShieldCheck as typeof LayoutDashboard }]
    : [
        { label:'Dashboard', path:'/', icon:LayoutDashboard },
        { label:'Properties', path:'/properties', icon:Building2 },
        { label:'Tenants', path:'/tenants', icon:Users },
        { label:'Profile', path:'/profile', icon:UserRound },
      ];
  const activePath = platform ? '/admin' : location.pathname;
  return <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
    {items.map(item=>{
      const active = item.path==='/' ? activePath==='/' : item.path==='/properties' ? ['/properties','/rooms'].includes(activePath) : activePath===item.path;
      return <button key={item.path} className={cn(active&&'active')} aria-current={active?'page':undefined} onClick={()=>navigate(item.path)}><item.icon size={22}/><span>{item.label}</span></button>;
    })}
    <button className={cn(open&&'active')} aria-expanded={open} aria-controls="mobile-more-menu" onClick={()=>setOpen(!open)}><Menu size={22}/><span>More</span></button>
  </nav>;
}

export function MobileMore({ showPlatform, onClose, onHelp, onPlatform }: { showPlatform:boolean; onClose:()=>void; onHelp:()=>void; onPlatform:()=>void|Promise<void> }) {
  const { user, setUser, toast }=useApp(); const location=useLocation(); const navigate=useNavigate();
  const signOut=async()=>{ try{ await auth.logout(); setUser(null); onClose(); navigate('/login'); }catch(e){ toast('Unable to sign out',(e as Error).message,'error'); } };
  return <Modal title="More" description="All KirayaBook modules" onClose={onClose} className="mobile-more" id="mobile-more-menu">
    <div className="modal-body">
      <div className="mobile-more-profile"><span><UserRound size={21}/></span><div><strong>{user?.name}</strong><small>{user?.email}</small></div><ChevronRight size={16}/></div>
      {navigation.filter(group=>group.title!=='OVERVIEW').map(group=><section key={group.title}><h3>{groupLabels[group.title]||group.title}</h3><div>{group.items.filter(item=>!bottomNavPaths.has(item.path)).map(item=><button key={item.path} onClick={()=>{onClose();navigate(item.path);}} aria-current={location.pathname===item.path?'page':undefined}><item.icon size={16}/><span>{item.label}</span></button>)}</div></section>)}
      {showPlatform&&<button className="mobile-more-extra" onClick={()=>void onPlatform()}><ShieldCheck size={15}/><span>Platform admin</span></button>}
      <button className="mobile-more-extra" onClick={()=>{onClose();onHelp();}}><LifeBuoy size={15}/><span>Help center</span></button>
      <button className="mobile-more-extra" onClick={()=>void signOut()}><ArrowUpRight size={15}/><span>Sign out</span></button>
      <p className="mobile-more-credit">KirayaBook · PG Management</p>
    </div>
  </Modal>;
}

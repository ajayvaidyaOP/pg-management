import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationApi } from '../lib/api';
import { useApp } from '../lib/context';
import type { Notification } from '../lib/types';
import { Button, Empty, Skeleton } from '../components/ui';
import { errorMessage, notificationTime } from '../lib/utils';

export default function Notifications() {
  const {toast}=useApp(); const [notifications,setNotifications]=useState<Notification[]>([]); const [filter,setFilter]=useState('All'); const [loading,setLoading]=useState(true); const [busy,setBusy]=useState<number|'all'>(); const [error,setError]=useState(''); const [retry,setRetry]=useState(0);
  useEffect(()=>{let active=true;setLoading(true);setError('');notificationApi.list().then(value=>{if(active)setNotifications(value);}).catch(e=>{if(active)setError(errorMessage(e));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[retry]);
  const unread=notifications.filter(notification=>!notification.read).length;
  const mark=async(id?:number)=>{if(busy!==undefined||(id?notifications.find(item=>item.id===id)?.read:!unread))return;setBusy(id??'all');setError('');try{if(id)await notificationApi.read(id);else await notificationApi.readAll();setNotifications(await notificationApi.list());window.dispatchEvent(new Event('kirayabook-notifications'));toast(id?'Notification marked as read':'All notifications marked as read');}catch(e){const message=errorMessage(e);setError(message);toast('Unable to update notifications',message,'error');}finally{setBusy(undefined);}};
  const filtered=notifications.filter(notification=>filter==='All'||!notification.read);
  return <div className="page-enter"><div className="page-heading"><div><div className="eyebrow">MANAGEMENT</div><h1>Notifications</h1><p>Stay on top of what matters across your business.</p></div><Button variant="secondary" onClick={()=>mark()} loading={busy==='all'} disabled={loading||!unread||busy!==undefined}><CheckCheck size={17}/>Mark all as read</Button></div>
    <div className="module-toolbar"><div className="filter-tabs" role="group" aria-label="Notification filters">{['All','Unread'].map(value=><button type="button" key={value} className={filter===value?'selected':''} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}{value==='Unread'&&unread>0&&<span>{unread}</span>}</button>)}</div></div>
    {error&&<div className="error-banner" role="alert">{error} <button type="button" onClick={()=>setRetry(value=>value+1)}>Retry</button></div>}
    <div className="card notification-page" aria-busy={loading}>{loading?<div role="status" aria-live="polite"><p className="muted p-4">Loading notifications…</p><Skeleton className="h-40"/></div>:filtered.length?filtered.map(notification=><button type="button" className={`notification-item ${!notification.read?'unread':''}`} key={notification.id} onClick={()=>mark(notification.id)} disabled={notification.read||busy!==undefined} aria-label={`${notification.title}${notification.read?', read':', mark as read'}`}><span className="notification-icon"><Bell size={18}/></span><span><strong>{notification.title}</strong><small>{notification.message}</small><em>{notificationTime(notification.time)}</em></span>{!notification.read&&<i/>}</button>):!error&&<Empty icon={<Bell size={28}/>} title={filter==='Unread'?"You're all caught up":'No notifications yet'} description={filter==='Unread'?'There are no unread notifications.':'New notifications will appear here.'}/>}</div>
  </div>;
}

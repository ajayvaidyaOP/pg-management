import { useEffect, useState } from 'react';
import { useIsMobile } from '../lib/useIsMobile';
import { MobileReports } from '../components/mobile/Finance';
import { Building2, ChevronRight, Clock3, Download, FileText, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { dashboardApi, reportsApi } from '../lib/api';
import type { Dashboard } from '../lib/types';
import { useApp } from '../lib/context';
import { Button, Field, Input, Select } from '../components/ui';
import { errorMessage, exportCsv, money } from '../lib/utils';
import { reportDefinitions, reportRange } from '../lib/reporting';
import type { ReportId } from '../lib/reporting';

const periods = ['Today', 'This week', 'This month', 'This quarter', 'This year', 'Custom'];
const snapshots = ['occupancy', 'vacant-beds', 'property-performance'];

export default function Reports({ analytics = false }: { analytics?: boolean }) {
  const { property, setProperty, properties, toast } = useApp(); const mobile=useIsMobile(); const navigate=useNavigate();
  const [trend,setTrend]=useState<Dashboard['revenueTrend']>([]);
  const [period, setPeriod] = useState('This month');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [summary, setSummary] = useState<Record<string, string | number | boolean | null | undefined>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState('');
  const [refresh, setRefresh] = useState(0);
  const selectedRange = () => period === 'Custom' ? { start, end } : { start: undefined, end: undefined };
  useEffect(() => {
    let active = true;
    setLoading(true); setError(''); setSummary({});
    const bounds = period === 'Custom' ? { start, end } : {};
    if (period === 'Custom' && (!start || !end)) { setLoading(false); return () => { active = false; }; }
    try { reportRange({ range: period, ...bounds }); } catch (e) { setError(errorMessage(e)); setLoading(false); return () => { active = false; }; }
    reportsApi.get('summary', property, period, bounds.start, bounds.end)
      .then(data => { if (active) setSummary(data.rows[0] || {}); })
      .catch(e => { if (active) setError(errorMessage(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [property, period, start, end, refresh]);
  useEffect(()=>{let active=true;setTrend([]);dashboardApi.get(property,period,period==='Custom'?start:undefined,period==='Custom'?end:undefined).then(value=>{if(active)setTrend(value.revenueTrend||[]);}).catch(()=>{if(active)setTrend([]);});return()=>{active=false;};},[property,period,start,end,refresh]);
  const scoped=properties.filter(p=>p.status!=='Archived'&&(!property||String(p.id)===property)); const beds=scoped.reduce((n,p)=>n+p.beds,0), occupied=scoped.reduce((n,p)=>n+p.occupied,0), occupancy=beds?Math.round(occupied/beds*1000)/10:0, max=Math.max(1,...trend.map(item=>item.revenue));
  const download = async (report: ReportId) => {
    if (report === 'summary' || downloading) return;
    const bounds = selectedRange();
    if (period === 'Custom' && (!start || !end)) { toast('Select both dates', undefined, 'error'); return; }
    setDownloading(report);
    try {
      const data = await reportsApi.get(report, property, period, bounds.start, bounds.end);
      if (!data.rows.length) { toast('No records for this report', 'Try another period or property.', 'info'); return; }
      const name = `kirayabook-${report}${property ? `-property-${property}` : ''}-${data.start}-to-${data.end}`;
      exportCsv(name, data.rows);
      toast('Report exported', `${reportDefinitions.find(r => r.id === report)?.title} downloaded as CSV.`);
    } catch (e) { toast('Unable to export report', errorMessage(e), 'error'); }
    finally { setDownloading(''); }
  };
  const selectPeriod = (value: string) => {
    if (value === 'Custom' && (!start || !end)) { const range = reportRange({ range: period }); setStart(range.start); setEnd(range.end); }
    setPeriod(value);
  };
  return <div className="page-enter">
    {mobile ? <MobileReports summary={summary} trend={trend} properties={properties} property={property} setProperty={setProperty} period={period} setPeriod={selectPeriod} start={start} end={end} setStart={setStart} setEnd={setEnd} error={error} retry={()=>setRefresh(x=>x+1)} downloading={downloading} onDownload={download} /> : <><div className="page-heading"><div><div className="eyebrow">{analytics ? 'MANAGEMENT' : 'FINANCIALS'}</div><h1>{analytics ? 'Analytics' : 'Reports'}</h1><p>{analytics ? 'Turn your business data into better decisions.' : 'Clear, actionable reports for every part of your business.'}</p></div><div className="page-actions"><Select aria-label="Report period" value={period} onChange={e => selectPeriod(e.target.value)}>{periods.map(p => <option key={p}>{p}</option>)}</Select></div></div>
    {period === 'Custom' && <div className="card settings-card" style={{ marginBottom: 20 }}><div className="form-grid"><Field label="Start date"><Input aria-label="Start date" type="date" value={start} max={end || undefined} onChange={e => setStart(e.target.value)} /></Field><Field label="End date"><Input aria-label="End date" type="date" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} /></Field></div></div>}
    {error && <div className="card settings-card" role="alert" style={{ marginBottom: 20 }}><p>{error}</p><Button variant="secondary" onClick={() => setRefresh(x => x + 1)}>Retry</Button></div>}
    <div className="kpi-grid">{[{ label: 'Collected revenue', key: 'revenue' }, { label: 'Pending rent', key: 'pending' }, { label: 'Operating expenses', key: 'expenses' }, { label: 'Net operating income', key: 'income' }].map(k => <div className="card kpi-card" key={k.key}><div className="kpi-top"><span>{k.label}</span><span className="kpi-icon purple"><TrendingUp size={18} /></span></div><div className="kpi-value">{loading ? '—' : money(Number(summary[k.key] || 0))}</div></div>)}</div>
    <div className="reports-visuals"><section className="card"><div className="section-heading"><div><h3>Monthly collection</h3><p>Collected rent over the last six months.</p></div></div><div className="mobile-chart">{trend.some(item=>item.revenue>0)?<div className="mobile-chart-bars" role="img" aria-label="Monthly collection chart">{trend.map(item=><div key={item.month}><span style={{height:`${Math.max(5,item.revenue/max*100)}%`}} title={`${item.month}: ${money(item.revenue)}`} /><small>{item.month}</small></div>)}</div>:<p className="muted">No collection trend yet. Rent records will appear here as they are collected.</p>}</div></section><section className="card"><div className="section-heading"><div><h3>Occupancy by property</h3><p>{occupancy}% occupancy · {occupied} of {beds} beds</p></div></div><div className="mobile-occupancy-list">{scoped.length?scoped.map((p,index)=><button key={p.id} onClick={()=>{setProperty(String(p.id));navigate('/rooms');}}><span className="mobile-property-dot" style={{background:['#2563eb','#16a34a','#8b5cf6','#f59e0b'][index%4]}}/><span><strong>{p.name}</strong><span className="mobile-progress"><span style={{width:`${p.beds?Math.min(100,p.occupied/p.beds*100):0}%`}}/></span></span><strong>{p.beds?Math.round(p.occupied/p.beds*100):0}%</strong><ChevronRight size={16}/></button>):<p className="muted">Add a property to see its occupancy.</p>}</div></section><section className="card reports-insights"><div className="section-heading"><div><h3>Insights</h3><p>Practical takeaways from your current data.</p></div></div><div className="mobile-action-list"><button onClick={()=>navigate('/rooms')}><Building2 size={21}/><span><strong>{occupancy>=80?'Occupancy is healthy':'Room to grow'}</strong><small>{Math.max(0,beds-occupied)} beds are available across your selected properties.</small></span><ChevronRight size={18}/></button><button onClick={()=>navigate('/payments?status=Pending')}><Clock3 size={21}/><span><strong>{Number(summary.pending||0)>0?'Follow up on pending rent':'No pending rent recorded'}</strong><small>{Number(summary.pending||0)>0?`${money(Number(summary.pending||0))} is awaiting collection.`:'Keep monitoring collections as new rent is recorded.'}</small></span><ChevronRight size={18}/></button></div></section></div>
    <div className="integration-grid">{reportDefinitions.map(r => <section className="card integration-card" key={r.id}><span className="integration-icon"><FileText size={22} /></span><h3>{r.title}</h3><p>{r.description}{snapshots.includes(r.id) ? ' Occupancy is a current snapshot; the date range applies to revenue only.' : ''}</p><Button variant="secondary" onClick={() => download(r.id)} loading={downloading === r.id} disabled={!!downloading || (period === 'Custom' && (!start || !end))}><Download size={15} />Export CSV</Button></section>)}</div>
  </>}</div>;
}

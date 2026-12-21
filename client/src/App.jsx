import { useEffect, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays,
  ChevronDown, CircleCheck, DollarSign, Layers, LayoutDashboard, ListFilter, Search, Server,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const number = n => n == null ? 'N/A' : n.toLocaleString('en-US')
const percent = n => n == null ? 'N/A' : n.toFixed(2) + '%'
const money = n => n == null ? 'N/A' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const latency = n => n == null ? 'N/A' : number(n) + ' ms'
const dateLabel = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const compact = n => Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

function Metric({ icon: Icon, label, value, detail, tone = '' }) {
  return <article className="metric">
    <div className="metric-top"><span>{label}</span><span className={'metric-icon ' + tone}><Icon size={20} /></span></div>
    <strong>{value}</strong><p>{detail}</p>
  </article>
}

function Change({ value }) {
  if (value == null) return <span className="change neutral">N/A</span>
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight
  return <span className={'change ' + (value > 0 ? 'up' : value < 0 ? 'down' : 'neutral')}>
    {value !== 0 && <Icon size={14} />}{Math.abs(value).toFixed(2)} pp
  </span>
}

function DataQuality({ notes }) {
  return <details className="panel quality">
    <summary>Data quality <span>Review validation notes</span></summary>
    <p>{notes.duplicates} duplicate records removed · {notes.conflicts.length} conflicting records excluded · {notes.missingLatency + notes.invalidLatency} missing or invalid latency values · {notes.negativeCost + notes.invalidCost} invalid costs excluded · {notes.invalid} invalid records rejected.</p>
    {notes.conflicts.map(c => <div className="quality-item" key={c.date + c.service + c.region}>
      <b>{c.service} · {c.date}</b>
      <p>Conflicting spelling {c.excluded.service}: {number(c.excluded.requests)} requests, {latency(c.excluded.p95_ms)} p95. Retained {c.retained.service}: {number(c.retained.requests)} requests, {latency(c.retained.p95_ms)} p95. Review the source before merging.</p>
    </div>)}
    {notes.examples.map((e, i) => <div className="quality-item" key={i}>{e.date} · {e.service} · {e.issue}</div>)}
    <p>Service names are normalized. Invalid costs are omitted from cost subtotals. Missing latency is shown as N/A.</p>
  </details>
}

export default function App() {
  const [days, setDays] = useState(30)
  const [service, setService] = useState('all')
  const [search, setSearch] = useState('')
  const [section, setSection] = useState('overview')
  const [chartMode, setChartMode] = useState('requests')
  const [response, setResponse] = useState(null)
  const [error, setError] = useState('')
  const key = days + ':' + service
  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/overview?days=${days}&service=${encodeURIComponent(service)}`, { signal: controller.signal })
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(data => { setResponse({ key, data }); setError('') })
      .catch(e => { if (e.name !== 'AbortError') setError('Unable to load service data. Check the MoveUp server and refresh.') })
    return () => controller.abort()
  }, [days, service, key])
  const data = response?.key === key ? response.data : null
  const services = response?.data.services ?? []
  const go = id => {
    setSection(id)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const selectService = name => { setService(name); setSearch(''); setError(''); go('overview') }
  const visible = (data?.breakdown ?? []).filter(r => r.service.includes(search.trim().toLowerCase()))
  const range = data?.range ? dateLabel(data.range.start) + ' – ' + dateLabel(data.range.end) + ', ' + data.range.end.slice(0, 4) : 'No dates available'
  const isLatency = chartMode === 'latency'
  const attention = data?.attention

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><Activity size={23} strokeWidth={2.6} /></span><b>MoveUp</b></div>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button className={section === 'overview' ? 'active' : ''} onClick={() => go('overview')}><LayoutDashboard size={19} /> Overview</button>
        <button className={section === 'services' ? 'active' : ''} onClick={() => go('services')}><Layers size={19} /> Services</button>
      </nav>
      <div className="side-footer"><span className="footer-icon"><Server size={18} /></span><div><b>Operations</b><small>Service workspace</small></div></div>
    </aside>
    <main>
      <div className="topbar"><span>Workspace <i>/</i> <b>Service operations</b></span><span className="snapshot"><i /> Data snapshot</span></div>
      <div className="content" id="overview">
        <header className="heading">
          <div><div className="eyebrow">OPERATIONS</div><h1>Service overview</h1><p>Monitor usage, reliability and performance across your services.</p></div>
          <div className="filters">
            <label className="select"><ListFilter size={16} /><select aria-label="Filter by service" value={service} onChange={e => { setService(e.target.value); setSearch(''); setError('') }}>
              <option value="all">All services</option>{services.map(s => <option key={s}>{s}</option>)}
            </select><ChevronDown size={15} /></label>
            <label className="select"><CalendarDays size={16} /><select aria-label="Date range" value={days} onChange={e => { setDays(Number(e.target.value)); setError('') }}>
              <option value={30}>Last 30 days</option><option value={14}>Last 14 days</option><option value={7}>Last 7 days</option>
            </select><ChevronDown size={15} /></label>
          </div>
        </header>
        {error && <div className="notice" role="alert">{error}</div>}
        {!data && !error && <div className="notice">Loading service data…</div>}
        {data && !error && <>
          <div className="range"><CalendarDays size={14} /> {range}</div>
          <section className="metrics" aria-label="Usage summary">
            <Metric icon={Activity} label="Total requests" value={number(data.totals.requests)} detail="Requests in selected period" />
            <Metric icon={AlertTriangle} label="Total errors" value={number(data.totals.errors)} detail="Recorded failed requests" tone="amber" />
            <Metric icon={CircleCheck} label="Error rate" value={percent(data.totals.rate)} detail="Errors as a share of requests" tone="teal" />
            <Metric icon={DollarSign} label="Reported cost" value={money(data.totals.cost)} detail={data.totals.costPartial ? 'Valid costs only · incomplete' : 'Sum of reported daily costs'} />
          </section>
          <div className="analytics">
            <section className="panel chart-panel">
              <div className="panel-head"><div><h2>Performance over time</h2><p>{isLatency ? 'Highest reported daily p95 across selected records' : 'Daily requests in the selected period'}</p></div></div>
              <div className="chart-tabs" aria-label="Chart metric">
                <button className={!isLatency ? 'selected' : ''} onClick={() => setChartMode('requests')}>Requests</button>
                <button className={isLatency ? 'selected' : ''} onClick={() => setChartMode('latency')}>Latency</button>
              </div>
              <div className="chart"><ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
                  <defs><linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#237e91" stopOpacity=".27" /><stop offset="100%" stopColor="#237e91" stopOpacity=".02" /></linearGradient></defs>
                  <CartesianGrid stroke="#e5eaee" strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={dateLabel} tick={{ fill: '#657482', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28} />
                  <YAxis tickFormatter={n => isLatency ? number(n) : compact(n)} tick={{ fill: '#657482', fontSize: 11 }} axisLine={false} tickLine={false} width={65} />
                  <Tooltip labelFormatter={dateLabel} formatter={v => [isLatency ? latency(v) : number(v), isLatency ? 'Max daily p95' : 'Requests']} contentStyle={{ borderRadius: 10, border: '1px solid #dce4e9' }} />
                  <Area dataKey={isLatency ? 'maxP95' : 'requests'} type="linear" stroke="#237e91" strokeWidth={2.5} fill="url(#usageFill)" connectNulls={false} />
                </AreaChart>
              </ResponsiveContainer></div>
              <p className="chart-note">{isLatency ? 'Latency is the maximum reported daily p95, in milliseconds. Missing values appear as gaps.' : 'Missing days appear as gaps. Totals include reported records.'}</p>
            </section>
            <section className="panel attention">
              <div className="attention-icon"><AlertTriangle size={20} /></div>
              <h2>Needs attention</h2>
              {attention ? <>
                <div className="attention-name">{attention.service}</div>
                <p>{attention.reason === 'increase'
                  ? 'Error rate rose ' + attention.change.toFixed(2) + ' percentage points in the latest 7 days versus the previous 7 days.'
                  : 'Highest reported error rate in the selected period.'}</p>
                {attention.latencyTrend && attention.latencyTrend.last > attention.latencyTrend.first && <p>Daily p95 increased from {latency(attention.latencyTrend.first)} on {dateLabel(attention.latencyTrend.firstDate)} to {latency(attention.latencyTrend.last)} on {dateLabel(attention.latencyTrend.lastDate)}.</p>}
                {attention.lastDay && <p>{dateLabel(attention.lastDay.date)}: {number(attention.lastDay.errors)} errors · {latency(attention.lastDay.maxP95)} p95.</p>}
                {attention.reason === 'increase' && <p>Suggested action: review recent errors and response times for this service.</p>}
                <div className="attention-rate"><span>Period error rate</span><b>{percent(attention.rate)}</b></div>
                <button className="text-button" onClick={() => selectService(attention.service)}>View service <ArrowRight size={16} /></button>
              </> : <p>No service rates are available for this period.</p>}
            </section>
          </div>
          <section className="panel services-panel" id="services">
            <div className="panel-head"><div><h2>Service breakdown</h2><p>Sorted by error rate. Select a service to focus the dashboard.</p></div>
              <label className="search"><Search size={16} /><input placeholder="Search services" aria-label="Search service table" value={search} onChange={e => setSearch(e.target.value)} /></label>
            </div>
            <div className="table-scroll"><table><thead><tr><th>Service</th><th>Requests</th><th>Errors</th><th>Error rate</th><th>Max daily p95</th><th>Cost</th><th>Rate change</th><th>Reporting days</th></tr></thead>
              <tbody>{visible.map(r => <tr key={r.service}>
                <td><button className="service-link" onClick={() => selectService(r.service)}><span className="service-icon"><Server size={15} /></span>{r.service}</button></td>
                <td>{number(r.requests)}</td><td>{number(r.errors)}</td><td className="rate-cell">{percent(r.rate)}</td>
                <td>{latency(r.maxP95)}</td><td>{money(r.cost)}{r.costPartial && r.cost !== null ? ' *' : ''}</td>
                <td><Change value={r.change} /></td><td>{r.reportingDays}</td>
              </tr>)}</tbody>
            </table>{!visible.length && <p className="empty">No matching services.</p>}</div>
            <p className="chart-note">* Cost subtotal excludes invalid values. Max daily p95 is the highest reported p95 in the period. Rate change compares two complete seven-day windows.</p>
          </section>
          <DataQuality notes={data.dataNotes} />
          {service !== 'all' && <button className="reset" onClick={() => setService('all')}>Show all services</button>}
        </>}
      </div>
    </main>
  </div>
}

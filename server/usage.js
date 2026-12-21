const DAY = 86400000
const dateValue = date => Date.parse(date + 'T00:00:00Z')
const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(dateValue(date)) && new Date(dateValue(date)).toISOString().slice(0, 10) === date
const count = n => Number.isSafeInteger(n) && n >= 0
const measurement = n => typeof n === 'number' && Number.isFinite(n) && n >= 0
const fields = ['requests', 'errors', 'p95_ms', 'cost_usd']
const sameValues = (a, b) => fields.every(field => a[field] === b[field])
const maxKnown = (a, b) => b == null ? a : a == null ? b : Math.max(a, b)

function cleanUsage(raw) {
  if (!Array.isArray(raw)) throw new TypeError('Usage data must be an array')
  const groups = new Map()
  const notes = { invalid: 0, duplicates: 0, normalized: 0, conflicts: [], missingLatency: 0, invalidLatency: 0, negativeCost: 0, invalidCost: 0, examples: [] }
  for (const row of raw) {
    if (!row || !validDate(row.date) || typeof row.service !== 'string' || !row.service.trim() ||
        !count(row.requests) || !count(row.errors) || row.errors > row.requests) {
      notes.invalid++
      continue
    }
    const service = row.service.trim().toLowerCase()
    const region = typeof row.region === 'string' ? row.region.trim() : ''
    if (service !== row.service) notes.normalized++
    const key = JSON.stringify([row.date, service, region])
    const group = groups.get(key) ?? []
    group.push({ ...row, service, region, canonical: row.service === service, originalService: row.service })
    groups.set(key, group)
  }
  const rows = []
  for (const group of groups.values()) {
    // Prefer the explicitly canonical spelling when normalized keys conflict.
    const kept = group.find(r => r.canonical) ?? group[0]
    for (const other of group) {
      if (other === kept) continue
      if (sameValues(kept, other)) notes.duplicates++
      else notes.conflicts.push({ date: kept.date, service: kept.service, region: kept.region,
        retained: { service: kept.originalService, ...Object.fromEntries(fields.map(f => [f, kept[f]])) },
        excluded: { service: other.originalService, ...Object.fromEntries(fields.map(f => [f, other[f]])) } })
    }
    if (kept.p95_ms == null) notes.missingLatency++
    else if (!measurement(kept.p95_ms)) notes.invalidLatency++
    if (typeof kept.cost_usd === 'number' && kept.cost_usd < 0) notes.negativeCost++
    else if (!measurement(kept.cost_usd)) notes.invalidCost++
    if (!measurement(kept.p95_ms)) notes.examples.push({ date: kept.date, service: kept.service, issue: 'Missing or invalid latency' })
    if (!measurement(kept.cost_usd)) notes.examples.push({ date: kept.date, service: kept.service, issue: 'Invalid cost excluded' })
    const { canonical, originalService, ...row } = kept
    void canonical
    void originalService
    rows.push({ ...row, p95_ms: measurement(row.p95_ms) ? row.p95_ms : null,
      cost_usd: measurement(row.cost_usd) ? row.cost_usd : null })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service))
  return { rows, notes }
}

function overview(rows, days = 30, service = 'all') {
  const services = [...new Set(rows.map(r => r.service))].sort()
  const end = rows.at(-1)?.date ?? null
  if (!end) return { services, range: null, totals: { requests: 0, errors: 0, rate: null, cost: null }, daily: [], breakdown: [], attention: null }
  const endMs = dateValue(end)
  const startMs = Math.max(dateValue(rows[0].date), endMs - (days - 1) * DAY)
  const start = new Date(startMs).toISOString().slice(0, 10)
  const selected = rows.filter(r => r.date >= start && r.date <= end && (service === 'all' || r.service === service))
  const daily = []
  const byDate = new Map()
  for (let ms = startMs; ms <= endMs; ms += DAY) {
    const item = { date: new Date(ms).toISOString().slice(0, 10), requests: null, errors: null, maxP95: null }
    daily.push(item)
    byDate.set(item.date, item)
  }
  const groups = new Map()
  let requests = 0, errors = 0, costCents = 0, costRows = 0, maxP95 = null
  for (const row of selected) {
    requests += row.requests
    errors += row.errors
    maxP95 = maxKnown(maxP95, row.p95_ms)
    if (row.cost_usd !== null) { costCents += Math.round(row.cost_usd * 100); costRows++ }
    const day = byDate.get(row.date)
    day.requests = (day.requests ?? 0) + row.requests
    day.errors = (day.errors ?? 0) + row.errors
    day.maxP95 = maxKnown(day.maxP95, row.p95_ms)
    const item = groups.get(row.service) ?? { service: row.service, requests: 0, errors: 0, costCents: 0, costRows: 0, rowCount: 0, maxP95: null, recentRequests: 0, recentErrors: 0, priorRequests: 0, priorErrors: 0, recentDays: new Set(), priorDays: new Set(), dates: new Set(), latencyDays: new Map(), lastDay: null }
    item.requests += row.requests
    item.errors += row.errors
    item.rowCount++
    if (row.cost_usd !== null) { item.costCents += Math.round(row.cost_usd * 100); item.costRows++ }
    item.maxP95 = maxKnown(item.maxP95, row.p95_ms)
    if (row.p95_ms !== null) item.latencyDays.set(row.date, maxKnown(item.latencyDays.get(row.date) ?? null, row.p95_ms))
    if (!item.lastDay || item.lastDay.date !== row.date) item.lastDay = { date: row.date, errors: 0, maxP95: null }
    item.lastDay.errors += row.errors
    item.lastDay.maxP95 = maxKnown(item.lastDay.maxP95, row.p95_ms)
    item.dates.add(row.date)
    const age = Math.round((endMs - dateValue(row.date)) / DAY)
    if (age < 7) { item.recentRequests += row.requests; item.recentErrors += row.errors; item.recentDays.add(row.date) }
    else if (age < 14) { item.priorRequests += row.requests; item.priorErrors += row.errors; item.priorDays.add(row.date) }
    groups.set(row.service, item)
  }
  const breakdown = [...groups.values()].map(item => {
    const recent = item.recentRequests ? item.recentErrors / item.recentRequests * 100 : null
    const prior = item.priorRequests ? item.priorErrors / item.priorRequests * 100 : null
    const latencyDates = [...item.latencyDays.keys()].sort()
    const firstDate = latencyDates[0], lastDate = latencyDates.at(-1)
    const latencyTrend = latencyDates.length >= 2 ? { firstDate, lastDate,
      first: item.latencyDays.get(firstDate), last: item.latencyDays.get(lastDate) } : null
    return { service: item.service, requests: item.requests, errors: item.errors,
      rate: item.requests ? item.errors / item.requests * 100 : null,
      cost: item.costRows ? item.costCents / 100 : null, costPartial: item.costRows < item.rowCount,
      maxP95: item.maxP95, reportingDays: item.dates.size, latencyTrend, lastDay: item.lastDay,
      change: recent !== null && prior !== null && item.recentDays.size === 7 && item.priorDays.size === 7 ? recent - prior : null }
  }).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.service.localeCompare(b.service))
  const worsening = breakdown.filter(s => s.change !== null && s.change > 0).sort((a, b) => b.change - a.change)
  return { services, range: { start, end }, totals: { requests, errors, rate: requests ? errors / requests * 100 : null,
    cost: costRows ? costCents / 100 : null, costPartial: costRows < selected.length, maxP95 },
    daily, breakdown, attention: worsening.length ? { ...worsening[0], reason: 'increase' } :
      breakdown.length && breakdown[0].rate !== null ? { ...breakdown[0], reason: 'highest' } : null }
}

module.exports = { cleanUsage, overview }

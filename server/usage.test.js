const test = require('node:test')
const assert = require('node:assert/strict')
const { cleanUsage, overview } = require('./usage')

test('normalizes names, removes duplicates and rejects invalid counts', () => {
  const base = { date: '2026-10-01', service: 'Search', region: 'east', requests: 100, errors: 2, p95_ms: null, cost_usd: -1 }
  const result = cleanUsage([base, { ...base, service: ' search ' }, { ...base, errors: -1 }, { ...base, date: '2026-02-31' }])
  assert.equal(result.rows.length, 1)
  assert.equal(result.rows[0].service, 'search')
  assert.equal(result.notes.duplicates, 1)
  assert.equal(result.notes.invalid, 2)
  assert.equal(result.notes.missingLatency, 1)
  assert.equal(result.notes.negativeCost, 1)
})

test('overview uses weighted error rates and respects service and day filters', () => {
  const { rows } = cleanUsage([
    { date: '2026-10-01', service: 'a', region: 'x', requests: 100, errors: 1 },
    { date: '2026-10-15', service: 'a', region: 'x', requests: 100, errors: 5 },
    { date: '2026-10-15', service: 'b', region: 'x', requests: 900, errors: 5 },
  ])
  const all = overview(rows, 7)
  assert.equal(all.daily.length, 7)
  assert.equal(all.daily[0].requests, null)
  assert.equal(all.totals.rate, 1)
  assert.equal(overview(rows, 7, 'a').totals.requests, 100)
})

test('identifies a rise in error rate across consecutive seven-day windows', () => {
  const { rows } = cleanUsage(Array.from({ length: 14 }, (_, i) => ({
    date: '2026-10-' + String(i + 1).padStart(2, '0'), service: 'a', region: 'x', requests: 100, errors: i < 7 ? 1 : 4,
  })))
  const result = overview(rows, 30)
  assert.equal(result.attention.reason, 'increase')
  assert.equal(result.attention.change, 3)
})

test('quarantines conflicting normalized records and excludes invalid costs from totals', () => {
  const canonical = { date: '2026-10-19', service: 'payments-api', region: 'south', requests: 100, errors: 3, p95_ms: 180, cost_usd: -5 }
  const result = cleanUsage([
    { ...canonical, service: 'Payments-API', requests: 500, p95_ms: 46, cost_usd: 10 },
    canonical,
    { date: '2026-10-20', service: 'payments-api', region: 'south', requests: 200, errors: 2, p95_ms: null, cost_usd: 12.34 },
  ])
  assert.equal(result.notes.conflicts.length, 1)
  assert.equal(result.notes.normalized, 1)
  assert.equal(result.notes.negativeCost, 1)
  assert.equal(result.rows[0].cost_usd, null)
  const summary = overview(result.rows)
  assert.equal(summary.totals.requests, 300)
  assert.equal(summary.totals.cost, 12.34)
  assert.equal(summary.totals.costPartial, true)
  assert.equal(summary.daily[1].maxP95, null)
  assert.equal(summary.breakdown[0].maxP95, 180)
})

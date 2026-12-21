const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { cleanUsage, overview } = require('./usage')

const app = express()
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'service-usage.json'), 'utf8'))
const { rows, notes } = cleanUsage(raw)
const services = new Set(rows.map(r => r.service))

app.get('/api/usage', (req, res) => {
  const service = req.query.service
  if (service !== undefined && typeof service !== 'string') return res.status(400).json({ error: 'Invalid service' })
  const name = service?.trim().toLowerCase()
  res.json(name ? rows.filter(r => r.service === name) : rows)
})

app.get('/api/overview', (req, res) => {
  const days = Number(req.query.days ?? 30)
  const service = req.query.service ?? 'all'
  if (![7, 14, 30].includes(days) || typeof service !== 'string' || (service !== 'all' && !services.has(service))) {
    return res.status(400).json({ error: 'Choose a valid service and a 7, 14 or 30 day range.' })
  }
  res.json({ ...overview(rows, days, service), dataNotes: notes })
})

// Serve the Vite production build after the API routes.
app.use(express.static(path.join(__dirname, '..', 'client', 'dist')))

if (require.main === module) {
  const port = Number(process.env.PORT) || 5000
  app.listen(port, '0.0.0.0', () => console.log(`MoveUp running on port ${port}`))
}

module.exports = app

# MoveUp

MoveUp is a service usage, reliability and performance dashboard for the supplied October 2026 snapshot. It uses React, Vite, Tailwind CSS, Recharts and Express.

## Run locally

Use Node.js 20.19+ or 22.12+. From the project root, install dependencies once.

~~~sh
npm install
npm install --prefix server
npm install --prefix client
~~~

Start the API and dashboard together.

~~~sh
npm run dev
~~~

Open http://localhost:5173. The API runs on port 5000. Press Ctrl+C to stop both.

## Dashboard

- Requests, errors, request-weighted error rate and validated reported cost summarize the selected period.
- Switch the chart between daily requests and the maximum reported daily p95. The maximum of daily percentiles is not a pooled percentile.
- Filter by service or the last 7, 14 or 30 days of the dataset. Search filters the service table.
- The attention card finds the largest error-rate increase between two complete seven-day windows. It also shows the first and last available daily p95 for that service when latency increased.
- The service table shows period totals, maximum daily p95, valid cost subtotal and the change in error rate. A partial cost subtotal is marked with an asterisk.

## Data handling

The source file remains unchanged in `server/data/service-usage.json`.

- Service names are trimmed and lowercased. Identical records for the same date, service and region are counted once.
- If records with the same normalized key disagree, the explicitly canonical spelling is retained when available. The conflicting record is excluded and shown in the Data quality panel. In this dataset, the October 19 `Payments-API` record has substantially different values from `payments-api` and needs source review.
- Invalid dates and request/error counts are rejected. Missing or invalid latency is shown as N/A and creates a chart gap.
- Negative or invalid costs are excluded from cost subtotals. The October 9 search cost is flagged.
- Error rate is total errors divided by total requests, multiplied by 100. Missing usage is never filled with zero.

## API

- `GET /api/usage` returns cleaned records. Add `?service=payments-api` to filter.
- `GET /api/overview?days=30&service=all` returns dashboard summaries and validation notes. Days can be 7, 14 or 30.

## Verify

~~~sh
npm test
npm --prefix client run lint
npm --prefix client run build
~~~

## One thing to change

Add an ingestion review workflow that resolves conflicting source records and records the decision before a snapshot is published.

# FinTrack - Personal Finance Dashboard

A portfolio tracker and spending manager: a React dashboard, and a Django REST API with pandas analytics and market data from yfinance.

**Live demo:** https://fintrack-dashboard-dusky.vercel.app

The live demo is the React dashboard on sample data. Its prices, holdings and spending are made up, it runs entirely in your browser, and it is not connected to the API. The API in `backend/` runs locally with the steps below.

## Screenshots

### Dashboard
![Dashboard](./screenshots/dashboard.png)

### Spending
![Spending](./screenshots/spending.png)

### Phone
<img src="./screenshots/mobile.png" alt="Dashboard on a phone" width="300" />

## What the live demo does

- **Portfolio:** total value, gain, day change, and a chart of what your holdings were worth over the past week, month, 3 months or year
- **Holdings:** add stocks from a built-in list of 12 at sample prices, remove them, and see the gain on each
- **Spending:** add and delete expenses, see a month's total by category, and compare it with the month before
- **Watchlist:** add and remove stocks, see the day's biggest gainer and loser, and add a watched stock to the portfolio
- **Your changes** are saved in your browser until the month ends. A new month starts with fresh sample data. Every add or delete can be undone, and "Reset demo data" brings the sample back

The figures are fixed and come from one place ([`src/data/sampleData.ts`](./src/data/sampleData.ts)), so the chart, the gain and the monthly totals always agree.

## What the backend does

These are API features in `backend/`, covered by its tests. The dashboard has no sign-in screen yet, so none of them show in the demo.

- **Accounts:** token sign-up, sign-in and sign-out. Each user sees only their own data
- **Portfolios:** create, read, update and delete portfolios, holdings and transactions (buy, sell, dividend)
- **Market data:** quotes and price history from yfinance, cached for 5 minutes
- **Returns:** a portfolio's value over 1W, 1M, 3M, 1Y or 5 years, built with pandas from historical prices
- **Allocation:** weight per sector and a diversification score
- **Spending analytics:** category breakdown, unusual months, rolling averages with a trend line, and a report for any date range
- **Budgets:** a limit per category, with what is spent, what is left and whether it is over
- **CSV export:** holdings with transactions, and spending
- **Watchlist:** watched stocks with a target price and notes

## Tech Stack

| Technology | Purpose |
|-|-|
| **React 18 + TypeScript** | Dashboard |
| **Redux Toolkit** | State, saved to localStorage |
| **Tailwind CSS** | Styling |
| **Recharts** | Portfolio and spending charts |
| **Django + DRF** | API, admin and browsable API |
| **PostgreSQL** | Database |
| **pandas + yfinance** | Analytics and market data |
| **Docker Compose** | Runs everything locally |

## Architecture Decisions

- **Django over FastAPI:** the built-in admin gives a data management UI without custom views, migrations handle schema changes, and DRF provides serializers, viewsets and a browsable API.

- **pandas for analytics:** a personal portfolio is hundreds of rows, not millions. Rolling windows, resampling and grouping fit naturally with yfinance data.

- **yfinance for market data:** free, needs no API key and covers the major exchanges. Prices can be delayed, which is fine for a personal tracker. `download()` fetches several tickers in one call.

- **Redux Toolkit for state:** holdings, watchlist and expenses are shared by several pages. One store also makes saving, undo and reset simple.

- **PostgreSQL over SQLite:** several gunicorn workers can read and write at the same time.

## Getting Started

### Dashboard

Needs Node.js 18+.

```bash
git clone https://github.com/PohTeyToe/FinTrack.git
cd FinTrack
npm install
npm run dev
```

It opens at `http://localhost:3000`, on the same sample data as the live demo.

## Project Structure

```
src/                      # React dashboard
├── components/           # charts, common, portfolio, spending, watchlist
├── data/                 # The demo's sample data
├── hooks/                # Portfolio totals and history
├── pages/                # Dashboard, Spending, Watchlist
├── services/api.ts       # Typed client for the API, not used by the pages yet
├── store/                # Redux slices, saving, reset
└── utils/                # Formatting
backend/                  # Django API
├── portfolio/            # Portfolios, holdings, market data, returns
├── analytics/            # Spending, budgets, reports
├── watchlist/            # Watched stocks
└── fixtures/             # Demo data for a local database
```

## Backend Setup

The Django backend requires a few environment variables. Copy `.env.example` and customise:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|-|-|-|
| `DJANGO_SECRET_KEY` | `dev-secret-key-change-me` | Django secret key (change in prod) |
| `DJANGO_DEBUG` | `True` | Debug mode toggle |
| `DATABASE_URL` | `postgresql://fintrack:fintrack@localhost:5432/fintrack` | PostgreSQL connection |

Start everything with Docker:

```bash
docker-compose up -d
```

The API is then at `http://localhost:8000/api/` and the dashboard at `http://localhost`.

Or run the backend manually (requires a local PostgreSQL instance):

```bash
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py loaddata fixtures/demo_data.json   # optional
python manage.py runserver
```

## Authentication

The API uses **token-based authentication** via Django REST Framework's `TokenAuthentication`. After registering or logging in, include the token in subsequent requests.

### Auth Endpoints

**Register a new user**
```bash
curl -X POST http://localhost:8000/api/auth/register/ \
  -H "Content-Type: application/json" \
  -d '{"username": "demo", "password": "securepass", "email": "demo@example.com"}'
# Returns: {"token": "<token>", "user_id": 1, "username": "demo"}
```

**Log in (obtain token)**
```bash
curl -X POST http://localhost:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username": "demo", "password": "securepass"}'
# Returns: {"token": "<token>"}
```

**Log out (invalidate token)**
```bash
curl -X POST http://localhost:8000/api/auth/logout/ \
  -H "Authorization: Token <token>"
```

## API Usage Examples

All endpoints live under `/api/`. Include the auth header with every request:

```
Authorization: Token <token>
```

**List portfolios**
```bash
curl http://localhost:8000/api/portfolios/ \
  -H "Authorization: Token <token>"
```

**Get portfolio returns (1-month window)**
```bash
curl http://localhost:8000/api/portfolios/1/returns/?period=1M \
  -H "Authorization: Token <token>"
```

**Create a holding**
```bash
curl -X POST http://localhost:8000/api/holdings/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Token <token>" \
  -d '{"portfolio": 1, "symbol": "AAPL", "shares": "10", "avg_cost": "150.00", "current_price": "175.00", "sector": "technology"}'
```

**Spending analytics (3-month pattern analysis)**
```bash
curl http://localhost:8000/api/analytics/spending/breakdown/?period=3M \
  -H "Authorization: Token <token>"
```

**Generate spending report for a date range**
```bash
curl "http://localhost:8000/api/analytics/spending/report/?start=2025-10-01&end=2025-12-31" \
  -H "Authorization: Token <token>"
```

**Budget summary (current month)**
```bash
curl http://localhost:8000/api/analytics/spending/budget-summary/ \
  -H "Authorization: Token <token>"
```

**Export portfolio as CSV**
```bash
curl http://localhost:8000/api/portfolio/export/ \
  -H "Authorization: Token <token>" -o portfolio.csv
```

**Export spending as CSV**
```bash
curl http://localhost:8000/api/analytics/spending/export/ \
  -H "Authorization: Token <token>" -o spending.csv
```

**Health check (no auth required)**
```bash
curl http://localhost:8000/api/health/
# Returns: {"status": "ok", "database": "connected"}
```

**Watchlist**
```bash
# List watched stocks
curl http://localhost:8000/api/watchlist/ \
  -H "Authorization: Token <token>"

# Add a stock to watchlist
curl -X POST http://localhost:8000/api/watchlist/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Token <token>" \
  -d '{"symbol": "NVDA"}'
```

## Deployment

- **Dashboard:** Vercel, configured by `vercel.json`. It needs no settings, since it runs on sample data.
- **Backend:** `render.yaml` describes the service and its database for [Render](https://render.com). There is no public API to try at the moment.

## Testing

```bash
# Frontend
npm test

# Backend
cd backend && pytest
```

## Known Issues

- The dashboard and the API are not connected yet; that needs a sign-in screen
- A holding's current price in the API is stored, not refreshed from yfinance
- Prices for the returns endpoint are fetched during the request, so large portfolios can time out
- Returns calculation assumes all transactions are in USD; no multi-currency support
- yfinance occasionally returns stale data for less-traded securities
- Price alerts have a table and an endpoint, but nothing triggers them yet

## Roadmap

- [ ] Sign-in screen, and the dashboard on the API's data
- [ ] Background task queue (Celery) for async market data refresh
- [ ] Multi-currency portfolio support with exchange rate conversion
- [ ] Tax-loss harvesting analysis and suggestions
- [ ] Portfolio rebalancing recommendations based on target allocation
- [ ] Email alerts for significant portfolio value changes (>5% daily)

## License

MIT License - feel free to use this project for learning or as a starting point for your own finance app!

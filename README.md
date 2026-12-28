# FinTrack - Personal Finance Dashboard

Explore a sample portfolio and three months of spending in React. A separate Django REST API uses pandas for analytics and yfinance for market data.

[Open the live demo](https://fintrack-dashboard-dusky.vercel.app)

The live demo uses made-up prices, holdings and expenses. It runs entirely in your browser. No sign-in or market feed is needed.

**As high as your stocks climb, your bills are paid.** On the left stands what each stock gained this month, on the right lie the month's bills. A dollar is equally tall on both sides, so the part of a bill beside a stock is the part that stock paid. Bills above the top are loose and white, and a white piece on the stack shows how much is still open.

It plays by itself. Every round of about ten seconds shows something else: the month as it was, the month without the stock that paid the most, a month that came up short, the day a stock fell and who stepped in, or the one bill without which it would have fitted. All of it is worked out from the figures on screen.

Take over at any moment. Pull a stock out sideways, stretch it upwards for more shares, lift a bill out, or pull the date. After a few quiet seconds everything goes back and the next round starts. Tap a bill to see who paid it, day by day, and to change its amount. Tap a stock for its month, its shares and what it paid for. With reduced motion, the picture shows the result and stands still.

**Make it yours.** Add a bill or a stock and it starts a page of your own. The example steps aside and stays one press away. While nobody pays your bills, stocks offer themselves with just enough shares. A small page has rounds of its own: the day a bill was paid, how many shares it takes, a stock's best day and what the same shares did the month before. Your page is kept in your browser until you empty it. No shares are sold and no bills are paid.

![Five stocks stacked beside sixteen bills of the same height. Each bill has the colour of the stock that paid for it.](./screenshots/dashboard.png)

<details>
<summary>Spending, watchlist and phone</summary>

![Spending by category beside the list of expenses](./screenshots/spending.png)
![The watchlist in order of each stock's move](./screenshots/watchlist.png)
<img src="./screenshots/phone.png" alt="The dashboard on a phone" width="320" />

</details>

## What the live demo does

- **The towers** use the shares you hold now. Each stock is as tall as its gain since the last close before the month, in the order you hold them. Bills lie oldest first. A stock that is down takes its loss off the top of the stack, and only what is left below that pays. The five starting stocks have made-up weekday price changes for each of the three sample months
- **Your own page:** the first bill or stock you add opens it. The example keeps its own data, and **See the example** and **See yours** switch between them
- **Portfolio:** total value, gain, day change, and a chart of current shares at historical sample prices over a week, month, three months or 52 weeks
- **Holdings:** add stocks from a built-in list of 12 at sample prices, remove them, and see the gain on each
- **Spending:** add and delete expenses, see when each one was covered, a month's total by category, and a comparison with the month before
- **Watchlist:** add and remove stocks, see them in order of the day's move or of the move since any close in the past month, and add a watched stock to the portfolio
- **Your changes** stay in local storage when the browser allows it, and the page says so when it does not. Changes to the example last for the current month. Undo the latest change within 10 seconds or use Reset in the footer to start fresh.

## What the backend does

Run the API locally from `backend/`. The dashboard does not call it.

- **Accounts:** token sign-up, sign-in and sign-out. Each user sees only their own data
- **Portfolios:** create, read, update and delete portfolios, holdings and transactions (buy, sell, dividend)
- **Market data:** quotes and price history from yfinance, cached in each process for 5 minutes by default
- **Returns:** 1W, 1M, 3M, 1Y or ALL (5 years). Current totals use stored prices. The series uses downloaded closes for the current share counts on dates available for every position. `period_start` and `period_end` give the days the return covers, which can be fewer than asked for when a stock is new. Missing comparisons are returned as `null`
- **Allocation:** weight per sector and a diversification score
- **Spending analytics:** category breakdown, unusual months (a category needs spending in at least six months, so ask for `6M` or `1Y`), rolling averages with a trend line, and a report for an inclusive date range with an equal-length prior period
- **Budgets:** a monthly limit per category. A zero limit flags any spending, and an unset limit leaves the category unbudgeted
- **CSV export:** holdings with transactions, and spending
- **Watchlist:** watched stocks with a target price and notes

## Tech Stack

| Technology | Purpose |
|-|-|
| **React 18 + TypeScript** | Dashboard |
| **Redux Toolkit** | State, saved to localStorage |
| **Tailwind CSS** | Styling. The charts are plain SVG |
| **Django + DRF** | API, admin and browsable API |
| **PostgreSQL** | Database |
| **pandas + yfinance** | Analytics and market data |
| **Docker Compose** | Runs everything locally |

## Architecture Decisions

- **Django over FastAPI:** the built-in admin gives a data management UI without custom views, migrations handle schema changes, and DRF provides serializers, viewsets and a browsable API.

- **pandas for analytics:** rolling windows and daily resampling support spending trends. Date-indexed tables align prices across holdings.

- **yfinance for market data:** the API requests several tickers in one `download()` call without an API key. Availability and freshness depend on the provider.

- **Redux Toolkit for state:** holdings, watchlist and expenses are shared by several pages. One store also makes saving, undo and reset simple: each change is a small step applied to the newest saved copy, so two open tabs keep each other's work.

- **PostgreSQL over SQLite:** several gunicorn workers can read and write at the same time.

## Getting Started

### Dashboard

CI and Docker use Node.js 24.

```bash
git clone https://github.com/PohTeyToe/FinTrack.git
cd FinTrack
npm ci
npm run dev
```

It opens at `http://localhost:3000`, on the same sample data as the live demo.

## Project Structure

```
src/                      # React dashboard
├── components/           # charts, common, portfolio, spending, tower, watchlist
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

| Variable | Local setup | Description |
|-|-|-|
| `DJANGO_SECRET_KEY` | Set in `.env` | Django secret key |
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

The examples below use portfolio ID 1. Use an ID returned by the list endpoint, or create a portfolio first.

```bash
curl -X POST http://localhost:8000/api/portfolios/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Token <token>" \
  -d '{"name": "Example"}'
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

**Spending analytics (90 days through today)**
```bash
curl http://localhost:8000/api/analytics/spending/breakdown/?period=3M \
  -H "Authorization: Token <token>"
```

**Generate spending report for a date range**
```bash
curl "http://localhost:8000/api/analytics/spending/report/?start=2025-10-01&end=2025-12-31" \
  -H "Authorization: Token <token>"
```

**Budget summary (current month in Toronto)**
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

The backend tests use made-up market prices. They need a local PostgreSQL database and permission to create a test database.

```bash
# Frontend
npm test

# Backend
cd backend && pytest
```

### How to check the numbers

- [Sample prices and expenses](./src/data/sampleData.ts) are deterministic. The last quote falls on the most recent weekday. The simulation has a price for every weekday, market holidays included, and none for weekends. It keeps share counts fixed and does not model deposits, sales or dividends.
- Values are in USD. The demo rounds every sample price, purchase and position to cents, with half cents rounded up. Day change compares the latest two position values. Percentage gains use cost as the denominator, while day changes use the previous value.
- The starting positions cost $11,593.10 and are worth $14,570.72, a gain of $2,977.62 (25.68%). Choose 1Y on the portfolio chart to see the same change. The gain uses your cost, while the chart reprices your current shares over the entire period.
- Spending follows local calendar dates. The demo starts with two full months and the current month through today. This month's percentage compares the same days of the previous month. Its full total is also shown. Screenshots reflect the day they were captured.
- [Dashboard checks](./src/__tests__/balances.test.tsx) reconcile each day of three sample months against the closing prices and individual expenses. [API checks](./backend/analytics/tests/test_reconciliation.py) use the separate November 2025 spending fixture and reconcile the CSVs with the API. The two samples have different holdings.

## Known Issues

- The dashboard and the API are not connected yet; that needs a sign-in screen
- A holding's current price in the API is stored, not refreshed from yfinance
- Prices for the returns endpoint are fetched during the request, so large portfolios can time out
- All amounts are treated as USD. Recording a transaction does not update shares or cost basis.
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

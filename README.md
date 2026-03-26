# Finflow — Personal Finance Dashboard

A full-stack finance tracker with a Bloomberg Terminal-inspired dark UI.

## Tech Stack

| Layer | Tech | Purpose |
|---|---|---|
| Backend | Python + Flask | REST API (8 endpoints) |
| Database | SQLite | Persistent data storage |
| Charts | Chart.js 4 | Bar, donut, line charts |
| Frontend | HTML + CSS + JS | Dashboard UI |

## Project Structure

```
finance-dashboard/
├── app.py            ← Flask API (all routes + seeding)
├── app.js            ← Frontend Logic (Chart.js + API)
├── index.html        ← Main UI Shell
├── style.css         ← Premium Dark UI Styles
├── finance.db        ← SQLite Database (auto-seeded)
├── requirements.txt  ← Backend dependencies
└── Procfile          ← Deployment config
```

## Quick Start

### 1. Start the backend
```bash
cd backend
pip install -r requirements.txt
python app.py
# → Running on http://localhost:5000
```

### 2. Open the frontend
Open `frontend/index.html` in your browser (or use VS Code Live Server).

The app seeds 6 months of sample data automatically on first run.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/transactions` | List transactions (filter: month, type, category) |
| POST | `/api/transactions` | Add a transaction |
| DELETE | `/api/transactions/:id` | Delete a transaction |
| GET | `/api/analytics/summary` | KPI summary for a month |
| GET | `/api/analytics/monthly` | 12-month income vs expenses |
| GET | `/api/analytics/categories` | Spending by category |
| GET | `/api/analytics/daily` | Daily spending for a month |
| GET | `/api/budgets` | Budgets with actual spending |
| POST | `/api/budgets` | Set/update a budget |
| GET | `/api/goals` | All savings goals |
| POST | `/api/goals` | Create a goal |
| PUT | `/api/goals/:id` | Update a goal |
| DELETE | `/api/goals/:id` | Delete a goal |
| GET | `/api/export/csv` | Download transactions as CSV |

## Features

- ✅ Dashboard with 4 KPI cards (income, expenses, savings, rate)
- ✅ Bar chart: 12-month income vs expenses trend
- ✅ Donut chart: spending breakdown by category
- ✅ Line chart: daily spending pattern
- ✅ Transactions table with search + filter by type/category
- ✅ Budget tracker with progress bars (green/amber/red status)
- ✅ Savings goals with animated progress bars
- ✅ Add/edit/delete transactions, budgets, goals
- ✅ CSV export for any month
- ✅ Month selector — view any of the last 12 months
- ✅ Fully responsive (mobile-friendly)
- ✅ Auto-seeded with 6 months of realistic sample data

## Resume Talking Points

- REST API design with Flask (8+ endpoints, filtering, aggregation)
- SQLite with proper schema design (3 tables, constraints, indexes)
- Data analytics with SQL aggregations (GROUP BY, SUM, date filtering)
- Chart.js integration (3 different chart types with custom theming)
- Async JavaScript with Promise.all for parallel API calls
- CSS custom properties design system (dark theme)
- Responsive layout with CSS Grid and mobile sidebar
- CSV export endpoint with Python's csv module

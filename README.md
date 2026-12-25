<h1 align="center">💸 Cashu</h1>

<p align="center">
  <em>A full-stack expense tracker: log expenses (or scan a receipt), organise them into categories, and see where your money goes.</em>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white&style=flat">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white&style=flat">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white&style=flat">
  <img alt="ASP.NET Core .NET 10" src="https://img.shields.io/badge/ASP.NET_Core-.NET_10-512BD4?logo=dotnet&logoColor=white&style=flat">
  <img alt="Entity Framework Core" src="https://img.shields.io/badge/EF_Core-512BD4?logo=dotnet&logoColor=white&style=flat">
  <img alt="MySQL 8.4" src="https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white&style=flat">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white&style=flat">
  <img alt="Vercel" src="https://img.shields.io/badge/Frontend-Vercel-000000?logo=vercel&logoColor=white&style=flat">
  <img alt="Railway" src="https://img.shields.io/badge/API_%26_DB-Railway-0B0D0E?logo=railway&logoColor=white&style=flat">
  <img alt="GitHub Actions" src="https://img.shields.io/badge/CI-GitHub_Actions-2088FF?logo=githubactions&logoColor=white&style=flat">
</p>

<p align="center">
  <a href="https://cashu-tracker.vercel.app/">Live app</a> · <a href="https://cashu-tracker-production.up.railway.app">Live API</a>
</p>

---

## Tech stack

- **Frontend:** React 19, Vite, TypeScript, React Router, Recharts, Tesseract.js
- **Backend:** ASP.NET Core Web API (.NET 10), Entity Framework Core, JWT authentication
- **Database:** MySQL 8.4 (Docker locally, Railway MySQL in production)
- **Hosting:** Vercel (frontend), Railway (API and database)
- **Tests and CI:** xUnit, GitHub Actions

## Features

- Register and log in (JWT). Every user only ever sees their own data. New accounts get five starter categories.
- Categories with colours. Deleting a category that still has expenses is refused with `409 Conflict`.
- **Monthly budgets:** give any category a monthly limit, set when you create it or edited later on the Categories page. The dashboard shows a progress bar for every budget with how much is left, and flags categories that are near the limit (80% or more) or over budget.
- Add, list and delete expenses. **Filter** the list by month, a custom date range or all time, and by category, amount range and a search in the notes. All filters combine, and they run on the server.
- Dashboard: total for the month, expense count, budget progress, spending by category (donut chart) and a six-month trend.
- **Split bill:** split a restaurant bill between friends by what each person had. Shared items are divided evenly between the people who shared them, and tax or service charges are split equally or in proportion to what each person ordered. Amounts are whole rupiah and every split adds up exactly. Pick who paid to see who owes them what, save the bill, and copy a summary for the group chat.
- **Receipt scanning:** upload a receipt photo and the total, date and store name are read in the browser with Tesseract.js and filled into the form for you to check before saving.

## Installation

### 1. Install the tools

| Tool | Version | Check |
| --- | --- | --- |
| .NET SDK | 10 | `dotnet --version` |
| Node.js | 22 or newer | `node --version` |
| Docker Desktop | any recent | `docker --version` |
| EF Core CLI | any | `dotnet tool install --global dotnet-ef` |

### 2. Start the database

From the repository root:

```bash
docker compose up -d --wait
```

This starts MySQL 8.4 as the container `expense-db` with the database `cashu` (dev password `rootpass`, port 3306).

### 3. Run the API

```bash
cd cashu-api
dotnet ef migrations add InitialCreate    # only the first time, or after changing the models
dotnet run
```

The API listens on `http://localhost:5254`. On start-up it applies the migrations and retries for about 30 seconds while MySQL finishes booting.

### 4. Run the frontend

```bash
cd cashu-web
npm install
npm run dev
```

Open `http://localhost:5173`, register an account and start adding expenses.

If the API runs on another address, copy `.env.example` to `.env` and change `VITE_API_URL`.

## Using the deployed API

The backend runs on Railway, so you can run just the frontend and skip the local database and API entirely. In `cashu-web`, create a `.env` file that points at the deployed API:

```bash
VITE_API_URL=https://cashu-tracker-production.up.railway.app
```

Then start the frontend as usual:

```bash
cd cashu-web
npm install
npm run dev
```

The deployed API only accepts requests from origins listed in its CORS settings, so `http://localhost:5173` must be one of the `Cors__AllowedOrigins__N` entries (see below) for this to work.

## Receipt scanning

Scanning happens entirely in the browser, so receipt photos are never uploaded to the server. Tesseract.js downloads its engine and English language data from a CDN the first time you scan, so that first scan needs an internet connection. Before recognition, the image is scaled down and converted to high-contrast greyscale, which noticeably improves accuracy.

The text is then parsed for:

- the **total**, from lines such as `TOTAL`, `GRAND TOTAL`, `TOTAL BAYAR` or `JUMLAH` (falling back to the largest number), understanding formats like `125.000`, `1,250,000` and `12.50`
- the **date**, in the formats `dd/mm/yyyy`, `yyyy-mm-dd` and `12 Nov 2026` (including Indonesian month names)
- the **store name**, taken from the top of the receipt

OCR is never perfect, so the form is only pre-filled. Check the values and use "Show the text that was read" to see what Tesseract saw. Straight, well-lit, high-resolution photos work best.

## Tests

```bash
dotnet test
```

The xUnit tests cover registration and login, user data isolation, the category `409 Conflict` rule, the expense filters, budgets and the summary calculation. They use an in-memory database, so no MySQL is needed.

## CI

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests. One job builds the API and runs the tests. The other installs the frontend, lints it and builds it.

## Deployment

The frontend is deployed on [Vercel](https://vercel.com) and the backend on [Railway](https://railway.com). The backend is two services in one project: the ASP.NET Core API and a MySQL database. Railway does not detect .NET automatically, so the API is built from a `Dockerfile` in `cashu-api/`, with the service's root directory set to `/cashu-api`.

### How it fits together

- The API builds in Docker, then runs on the port Railway assigns through the `PORT` variable.
- On start-up the API applies the EF Core migrations, so the empty Railway database is created automatically on the first deploy.
- The API reaches MySQL over Railway's private network, using values from the MySQL service's variables (`MYSQLHOST`, `MYSQLPORT`, `MYSQLDATABASE`, `MYSQLUSER`, `MYSQLPASSWORD`).
- Railway builds and deploys again on every push to `main`.

### Environment variables

Set these on the API service in Railway. The development values in `appsettings.json` are never used in production.

| Variable | Purpose |
| --- | --- |
| `ConnectionStrings__Default` | MySQL connection string, built from the MySQL service's variables (see below) |
| `Jwt__Key` | Secret used to sign JWTs. Use a long random string, at least 32 characters |
| `Cors__AllowedOrigins__0` | Frontend origin allowed to call the API: `https://cashu-tracker.vercel.app` |

Railway's variable references let the connection string follow the database automatically:

```
Server=${{MySQL.MYSQLHOST}};Port=${{MySQL.MYSQLPORT}};Database=${{MySQL.MYSQLDATABASE}};User=${{MySQL.MYSQLUSER}};Password=${{MySQL.MYSQLPASSWORD}}
```

Replace `MySQL` with the name of your MySQL service if it is different. Add more origins as `Cors__AllowedOrigins__1`, `Cors__AllowedOrigins__2` and so on, for example `http://localhost:5173` to run a local frontend against the deployed API. Origins must not have a trailing slash.

### Deploying your own copy

1. Push the repository to GitHub.
2. In Railway, create a new project and add a **MySQL** database.
3. Add a **GitHub repo** service for this repository and set its root directory to `/cashu-api`.
4. Add the environment variables above.
5. Under **Settings > Networking**, generate a public domain for the API.
6. Open the domain and call an endpoint, for example `/api/auth/login`, to confirm it responds. The deploy logs show the migrations running.

### Frontend on Vercel

The frontend is a static Vite build hosted on Vercel at https://cashu-tracker.vercel.app/.

1. Import the GitHub repository in Vercel and set the **Root Directory** to `cashu-web`.
2. Use the Vite preset (build command `npm run build`, output directory `dist`).
3. Add the environment variable `VITE_API_URL` set to the Railway API address.
4. Deploy. Vercel builds again on every push to `main`.

Vite reads `VITE_API_URL` when it builds, so after changing it you need to redeploy the frontend for the change to take effect.

### Troubleshooting

- **API crashes on start:** read the deploy logs. A database error usually means the connection string variable or the MySQL service name is wrong.
- **Browser shows CORS errors:** the frontend's exact origin (scheme, host and port, no trailing slash) is missing from `Cors__AllowedOrigins__0`.
- **Frontend still calls `localhost`:** `VITE_API_URL` is read when Vite starts or builds, so restart `npm run dev` after changing `.env`, or redeploy on Vercel after changing the variable there.
- **Refreshing a page such as `/expenses` on Vercel shows a 404:** the app uses client-side routing, so Vercel needs a `cashu-web/vercel.json` that rewrites every path to `index.html`.

## Project layout

```
cashu-api/       ASP.NET Core API (Controllers, Dtos, Models, Data, Services) and its Dockerfile
Cashu.Tests/     xUnit tests
cashu-web/       React frontend
docker-compose.yml        MySQL for local development
.github/workflows/        CI pipeline
```

## API overview

| Method | Route | Notes |
| --- | --- | --- |
| POST | `/api/auth/register` | `{ email, password }`, returns a JWT |
| POST | `/api/auth/login` | `{ email, password }`, returns a JWT |
| GET, POST | `/api/categories` | `POST` takes `{ name, color, monthlyBudget? }` |
| PUT | `/api/categories/{id}/budget` | `{ monthlyBudget }`, send `null` to remove the budget |
| DELETE | `/api/categories/{id}` | `409` if the category has expenses |
| GET | `/api/expenses` | optional filters: `month` (yyyy-MM), `from` and `to` (yyyy-MM-dd, inclusive), `categoryId`, `minAmount`, `maxAmount`, `search` (part of the note, ignores case). All given filters must match. |
| POST | `/api/expenses` | |
| DELETE | `/api/expenses/{id}` | |
| GET | `/api/summary?month=yyyy-MM` | totals, per-category breakdown, six-month trend and budget progress (`Ok`, `Near` or `Over`) |

All routes except `/api/auth/*` need the header `Authorization: Bearer <token>`.
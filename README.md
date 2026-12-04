# Cashu

A full-stack expense tracker: log expenses (or scan a receipt), organise them into categories, and see where your money goes.

- **Frontend:** React 19, Vite, TypeScript, React Router, Recharts, Tesseract.js
- **Backend:** ASP.NET Core Web API (.NET 10), Entity Framework Core, JWT authentication
- **Database:** MySQL 8.4 in Docker
- **Tests and CI:** xUnit, GitHub Actions

## Features

- Register and log in (JWT). Every user only ever sees their own data. New accounts get five starter categories.
- Categories with colours. Deleting a category that still has expenses is refused with `409 Conflict`.
- Add, list, filter (month and category) and delete expenses.
- Dashboard: total for the month, expense count, spending by category (donut chart) and a six-month trend.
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
cd Cashu.Api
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

The xUnit tests cover registration and login, user data isolation, the category `409 Conflict` rule, month filtering and the summary calculation. They use an in-memory database, so no MySQL is needed.

## CI

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests. One job builds the API and runs the tests. The other installs the frontend, lints it and builds it.

## Project layout

```
Cashu.Api/       ASP.NET Core API (Controllers, Dtos, Models, Data, Services)
Cashu.Tests/     xUnit tests
cashu-web/      React frontend
docker-compose.yml        MySQL
.github/workflows/        CI pipeline
```

## API overview

| Method | Route | Notes |
| --- | --- | --- |
| POST | `/api/auth/register` | `{ email, password }`, returns a JWT |
| POST | `/api/auth/login` | `{ email, password }`, returns a JWT |
| GET, POST | `/api/categories` | |
| DELETE | `/api/categories/{id}` | `409` if the category has expenses |
| GET | `/api/expenses?month=yyyy-MM&categoryId=` | both filters optional |
| POST | `/api/expenses` | |
| DELETE | `/api/expenses/{id}` | |
| GET | `/api/summary?month=yyyy-MM` | totals, per-category breakdown, six-month trend |

All routes except `/api/auth/*` need the header `Authorization: Bearer <token>`.

## Before deploying

The JWT signing key and database password in `appsettings.json` are development values. Override them with environment variables (`Jwt__Key`, `ConnectionStrings__Default`) and set `Cors__AllowedOrigins__0` to your frontend's address.

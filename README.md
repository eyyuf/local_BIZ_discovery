# Ma'ed (ማዕድ) — Ethiopian Dining & Local Discovery Platform

Ma'ed is a full-stack local discovery platform for finding restaurants, cafés, bakeries, traditional kitchens, lounges, and local spots across Ethiopia (Addis Ababa & Bishoftu).

## Tech Stack

- **Backend:** Laravel 12 (PHP 8.2+), PostgreSQL + PostGIS, Laravel Sanctum, Socialite (Google OAuth), Cloudinary, Resend
- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Leaflet + Mapbox
- **Data Pipeline:** Python + Playwright Google Maps crawler (`scripts/scrape_places.py`)

## Repository Structure

```text
local_BIZ_discovery/
├── backend/                     # Modular Laravel API
│   ├── app/Modules/
│   │   ├── Discovery/           # Explore feed, categories, search, bookmarks, proximity
│   │   ├── Identity/            # Auth, Google OAuth, password reset, profiles, admin KYC
│   │   ├── Place/               # Venues, images, menus, hours, claims, verification
│   │   ├── Review/              # Ratings, reviews, owner responses
│   │   └── Social/              # Deals, vouchers, likes
│   ├── database/data/           # Master scraped places dataset (scraped_places.json)
│   └── tests/Feature/           # PHPUnit feature test suite
├── frontend/                    # React + Vite SPA
│   └── src/modules/             # Modular UI matching backend domains
├── scripts/                     # Playwright batch scraper for Google Maps
└── docker-compose.yml           # Postgres, Redis, backend & frontend containers
```

## Getting Started

### Prerequisites

- PHP 8.2+ & Composer
- Node.js 20+ & npm
- PostgreSQL 15+ with the **PostGIS** extension enabled

### 1. Backend Setup

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

Configure `backend/.env` with your PostgreSQL credentials (`DB_CONNECTION=pgsql`), `FRONTEND_URL=http://localhost:5173`, and optional integrations (`RESEND_API_KEY` + `MAIL_MAILER=resend`, `CLOUDINARY_*`, `GOOGLE_*`).

Run migrations, seed categories & sample KYC records, and import the scraped catalog (`database/data/scraped_places.json`):

```bash
php artisan migrate
php artisan db:seed
php artisan places:import-scraped
php artisan serve
```

The API will run at `http://127.0.0.1:8000`.

### 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
```

Set `VITE_MAPBOX_ACCESS_TOKEN` in `frontend/.env` (and `VITE_API_URL` in production builds; local dev proxies `/api` to `http://127.0.0.1:8000`).

```bash
npm run dev
```

The app will run at `http://localhost:5173`.

### 3. Docker Setup (Optional)

```bash
docker compose up --build
```

## Testing & Verification

Backend feature tests run against an isolated `local_biz_discovery_testing` PostgreSQL database configured in `backend/phpunit.xml`:

```bash
cd backend
php artisan test
```

Frontend production build check:

```bash
cd frontend
npm run build
```

## Seeded Demo Accounts

After running `php artisan db:seed`:

- **Admin Portal (`/admin`):** `admin@localspot.et` / `password`
- **Business Owner:** `owner@localspot.et` / `password`

## Data Scraper

New places can be collected from Google Maps using the batch crawler (requires Playwright Chromium):

```bash
python scripts/scrape_places.py --preset bole_cafes --limit 15 --import-now
```

Scraped venues are deduplicated into `backend/database/data/scraped_places.json` and imported directly via `php artisan places:import-scraped`.

# Restaurant POS — frontend-only (Next.js + Dexie, offline-first)

Pakistani-restaurant POS built with **Next.js 15 (App Router, JavaScript/JSX)**, Tailwind CSS v4, Redux Toolkit + RTK Query,
Dexie/IndexedDB, react-hook-form + zod, TanStack Table, Recharts (Dashboard only), Sonner, jsPDF, ExcelJS.
There is **no backend**: RTK Query talks to a local request adapter that reads/writes IndexedDB.

## Run locally
```bash
npm install
npm run dev          # http://localhost:3000
# production + offline/PWA testing:
npm run build && npm start
npm test             # business-logic tests (profit, cash collection, orders, permissions, backup)
```
Open the app and press **Demo Login** (seeds ~100 menu items, 30 tables, ~200 orders, expenses, salaries, …).

Demo accounts (password `Demo@12345`): `admin@`, `cashier@`, `waiter@`, `kitchen@`, `rider@restaurant.demo`.
Sign Up creates a separate, empty **local** restaurant in this browser. These logins are demonstration-only, not security.

## Architecture
```
Page → RTK Query hook → redux/api/baseApi.js → services/requestAdapter.js → services/local/handlers.js
     → services/local/*Service.js (business rules, Dexie transactions) → offline/db.js (IndexedDB)
```
- `src/fakeData/` – demo seed (removable: pages never import it). `src/offline/` – Dexie schema, outbox, sync interface, SW helpers.
- `src/utils/profitHelpers.js`, `financeHelpers.js`, `services/local/financeService.js` – the single profit/cash formulas used everywhere.
- `.env.local`: `NEXT_PUBLIC_DATA_MODE=local|demo|remote` (remote is a stub that reports a config error), `NEXT_PUBLIC_DEMO_VIDEO_URL`.
- To connect a real backend later: implement the `remote` branch in `requestAdapter.js` (same `op`/params contract), auth, and `offline/syncEngine.js`.

## Honest status / limitations
- Verified here: production build passes, all routes return 200, 13 automated tests pass on the data/business layer. **Not verified**: clicking through the UI in a real browser, mobile widths, hydration in the browser, and true offline behaviour — test those after `npm run build && npm start` (the service worker only registers in production).
- Offline caching is a basic service worker (runtime cache + pre-fetch of route HTML/JS). Verify with the spec's offline checklist before relying on it.
- Simplified vs the spec: generic `dataApi.js` instead of one API file per feature; shared component files instead of one per widget; food/category images are placeholders (upload works, stored as small data-URLs); recipe-based stock deduction, salary-receipt/cash-collection-specific print layouts (uses the browser print of the page) and rider/kitchen-station assignment filtering are not implemented.
- Frontend permissions are for demonstration; a real backend must enforce them again.
- Data lives in the browser; export backups from Settings → Offline & Backup.

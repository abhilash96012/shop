# Smart Shop Manager

A complete, mobile-first, offline-first business management application built with **React + TypeScript + Tailwind CSS + Capacitor** for Indian multi-source traders who buy from Amazon, Flipkart, online marketplaces, wholesale markets, local suppliers, and other locations, and sell across multiple areas.

## What's Included (Frontend + Offline-First Ready)
- **Auth & RBAC**: Splash screen, login by mobile/username, forgot password flow, Owner & Employee accounts with granular permissions.
- **Dashboard**: Date filters (Today, Yesterday, This Week, This Month, Custom), financial overview, business KPIs, 4 interactive Recharts graphs, low-stock alerts, overdue payment reminders, recent activity, quick actions.
- **Purchases**: Multi-product orders, all 6 purchase sources, allocated delivery/transport/additional expenses into Weighted Average Cost (WAC), bill upload, confirm/return/cancel with safe stock reversal.
- **Products**: Complete catalogue, image upload, categories, sorting, stock status tabs, most-selling/slow-moving views, per-product purchase & sales history.
- **Inventory**: Real-time stock levels, stock-in/out/damaged/returned/adjustments, complete movement audit log, negative stock protection (owner-overridable).
- **Sales & Invoices**: Multi-product billing, discounts, full/partial/credit payments, printable & downloadable PDF invoices, cancel/return with exact stock reversal.
- **Customers & Suppliers**: Full directories, ledgers, outstanding balances, payment histories.
- **Area-Wise Management**: Revenue, gross profit, customer counts, and pending dues comparison by locality.
- **Payments**: Centralized customer receivables & supplier payables, overdue badges, copyable payment reminders.
- **Expenses**: 8 categories, receipt upload, category breakdown chart, edit/delete with confirmation.
- **Profit & Loss**: Accrual accounting (`Gross Profit = Net Sales − COGS`, `Net Profit = Gross Profit − Expenses`) using Weighted Average Cost — cleanly separated from Cash Flow.
- **Reports & Export**: 10 business reports with date filters, search, **real PDF export**, and **real Excel (.xlsx) export**.
- **Notifications**: Unread counter for low stock, out of stock, overdue receivables, and supplier dues.
- **Offline Storage & Backup**: Full JSON backup/restore, multi-sheet Excel export, Capacitor SQLite schema (`src/database/schema.ts`), honest Local Offline Mode status (no fake cloud sync).

## Demo Credentials (Local Mode Only)
- **Owner**: `owner` / `owner123`
- **Employee**: `ramesh` / `emp123`

## Local Development
```bash
npm install
npm run dev
```

## Build & Verify
```bash
npm run typecheck
npm run build
```

## Android APK Packaging (Capacitor + Android Studio)
1. Build the production web bundle:
   ```bash
   npm run build
   ```
2. Add the Android platform (first time only):
   ```bash
   npx cap add android
   ```
3. Sync web assets & plugins (including `@capacitor-community/sqlite` and `@capacitor/network`):
   ```bash
   npm run cap:sync
   ```
4. Open in Android Studio to generate debug/release APK:
   ```bash
   npm run cap:open
   ```

## Backend Integration Status
- **Local Mode (Active)**: Browser preview uses `localStorage`; native Android uses Capacitor SQLite (`src/database/repository.ts`).
- **Cloud Sync (Not Connected Yet)**: REST endpoint definitions and real sync queue logic live in `src/services/api/apiClient.ts` and `src/services/sync/syncService.ts`. Configure a live **Java Spring Boot + MySQL** base URL in **Settings → Offline & Sync** to activate real synchronization.

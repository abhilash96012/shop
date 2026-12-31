# Planned Backend Architecture: Java Spring Boot + MySQL

This document outlines the backend API contract matching the frontend types (`src/types/models.ts`) and SQLite schema (`src/database/schema.ts`).

## Tech Stack
- **Java 21 + Spring Boot 3.x**
- **Spring Security + JWT** (BCrypt password hashing — never store plaintext passwords)
- **Spring Data JPA / Hibernate**
- **MySQL 8.x**
- **Flyway** for SQL migrations

## REST Endpoints (Aligned with `src/services/api/apiClient.ts`)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Health check used by app before syncing |
| POST | `/api/v1/auth/login` | Username/mobile + password login -> JWT |
| POST | `/api/v1/auth/refresh` | Refresh access token |
| GET/POST/PUT | `/api/v1/products` | Product catalogue CRUD |
| GET/POST/PUT | `/api/v1/suppliers` | Supplier CRUD |
| GET/POST/PUT | `/api/v1/customers` | Customer CRUD |
| GET/POST/PUT | `/api/v1/areas` | Selling areas CRUD |
| GET/POST | `/api/v1/purchases` | Multi-item purchase orders & WAC update |
| GET/POST | `/api/v1/sales` | Multi-item sales invoices & stock deduction |
| GET/POST | `/api/v1/inventory/movements` | Stock audit movements |
| GET/POST | `/api/v1/payments` | Customer & supplier payment ledger |
| GET/POST/DELETE | `/api/v1/expenses` | Business expenses CRUD |
| GET | `/api/v1/reports/profit-loss` | Server-verified accrual P&L report |
| POST | `/api/v1/sync/batch` | Idempotent offline queue push (deduped by client ID) |
| GET | `/api/v1/sync/changes?since=` | Incremental delta pull for multi-device sync |

## Idempotency & Conflict Strategy
- Every record generated offline carries a unique client-generated ID (`PUR-2026-001`, `prod_...`, `sync_...`).
- `/api/v1/sync/batch` must treat duplicate `syncQueue.id` or `entityId` pushes as idempotent no-ops and return `acceptedIds`.
- Use `updated_at` timestamps (ISO-8601 UTC) for optimistic concurrency checks.

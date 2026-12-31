/**
 * Backend-Ready REST API Layer for future Java Spring Boot + MySQL integration.
 *
 * IMPORTANT: No backend server is connected yet in this frontend build.
 * All requests return a structured "BACKEND_NOT_CONFIGURED" error until a live
 * Spring Boot base URL is configured in Settings and verified.
 */

export const API_ENDPOINTS = {
  AUTH_LOGIN: '/api/v1/auth/login',
  AUTH_REFRESH: '/api/v1/auth/refresh',
  PRODUCTS: '/api/v1/products',
  SUPPLIERS: '/api/v1/suppliers',
  CUSTOMERS: '/api/v1/customers',
  AREAS: '/api/v1/areas',
  PURCHASES: '/api/v1/purchases',
  SALES: '/api/v1/sales',
  INVENTORY_MOVEMENTS: '/api/v1/inventory/movements',
  PAYMENTS: '/api/v1/payments',
  EXPENSES: '/api/v1/expenses',
  REPORTS_PNL: '/api/v1/reports/profit-loss',
  SYNC_BATCH: '/api/v1/sync/batch',
  SYNC_PULL: '/api/v1/sync/changes',
  HEALTH: '/api/v1/health',
} as const;

export interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  code?: 'BACKEND_NOT_CONFIGURED' | 'NETWORK_ERROR' | 'HTTP_ERROR';
}

export async function checkBackendHealth(baseUrl: string): Promise<ApiResponse<{ status: string }>> {
  const cleanUrl = baseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    return {
      ok: false,
      status: 0,
      code: 'BACKEND_NOT_CONFIGURED',
      error: 'Spring Boot API URL is not configured. App is running safely in Local Offline Mode.',
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${cleanUrl}${API_ENDPOINTS.HEALTH}`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: 'HTTP_ERROR',
        error: `Backend responded with HTTP ${res.status}`,
      };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      error: 'Unable to reach Spring Boot backend server. Local data remains safe.',
    };
  }
}

export interface SyncBatchPayload {
  deviceId: string;
  clientTimestamp: string;
  items: {
    id: string;
    entityType: string;
    entityId: string;
    action: string;
    createdAt: string;
  }[];
}

export async function pushSyncBatch(
  baseUrl: string,
  payload: SyncBatchPayload,
  authToken?: string
): Promise<ApiResponse<{ acceptedIds: string[]; serverTimestamp: string }>> {
  const cleanUrl = baseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    return {
      ok: false,
      status: 0,
      code: 'BACKEND_NOT_CONFIGURED',
      error:
        'Cloud sync is not active because no Spring Boot REST API server is connected. All pending changes remain safely saved on this device.',
    };
  }

  try {
    const res = await fetch(`${cleanUrl}${API_ENDPOINTS.SYNC_BATCH}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: 'HTTP_ERROR',
        error: `Server rejected sync batch (HTTP ${res.status}). Local records are preserved.`,
      };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      error: 'Network unreachable while syncing. Records stay queued locally for retry.',
    };
  }
}

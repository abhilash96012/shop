import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import type { SyncQueueItem } from '../../types/models';
import { checkBackendHealth, pushSyncBatch } from '../api/apiClient';

export interface SyncAttemptResult {
  success: boolean;
  message: string;
  backendConnected: boolean;
  syncedIds: string[];
  failedIds: string[];
  timestamp: string;
}

export async function getNetworkStatus(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Network.getStatus();
      return status.connected;
    } catch {
      return navigator.onLine;
    }
  }
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

/**
 * Attempts real synchronization ONLY if a live Spring Boot backend URL is configured and reachable.
 * Never simulates fake synchronization success.
 */
export async function attemptRealSync(
  apiBaseUrl: string,
  queue: SyncQueueItem[]
): Promise<SyncAttemptResult> {
  const now = new Date().toISOString();
  const isOnline = await getNetworkStatus();

  if (!isOnline) {
    return {
      success: false,
      backendConnected: false,
      syncedIds: [],
      failedIds: [],
      timestamp: now,
      message: 'Device is offline. All transactions are saved locally and queued for sync.',
    };
  }

  if (!apiBaseUrl || !apiBaseUrl.trim()) {
    return {
      success: false,
      backendConnected: false,
      syncedIds: [],
      failedIds: [],
      timestamp: now,
      message:
        'Backend not connected yet (Local Mode). Configure your Spring Boot REST API URL in Settings to enable real MySQL cloud synchronization. Your data is safely stored on this device.',
    };
  }

  const health = await checkBackendHealth(apiBaseUrl);
  if (!health.ok) {
    return {
      success: false,
      backendConnected: false,
      syncedIds: [],
      failedIds: [],
      timestamp: now,
      message: health.error || 'Could not reach backend server. Local records preserved.',
    };
  }

  const pending = queue.filter((q) => q.status !== 'synced');
  if (pending.length === 0) {
    return {
      success: true,
      backendConnected: true,
      syncedIds: [],
      failedIds: [],
      timestamp: now,
      message: 'Connected to backend. Everything is already up to date.',
    };
  }

  const deviceId =
    localStorage.getItem('ssm_device_id') ||
    (() => {
      const id = `dev_${Date.now().toString(36)}`;
      localStorage.setItem('ssm_device_id', id);
      return id;
    })();

  const res = await pushSyncBatch(apiBaseUrl, {
    deviceId,
    clientTimestamp: now,
    items: pending.map((p) => ({
      id: p.id,
      entityType: p.entityType,
      entityId: p.entityId,
      action: p.action,
      createdAt: p.createdAt,
    })),
  });

  if (!res.ok || !res.data) {
    return {
      success: false,
      backendConnected: true,
      syncedIds: [],
      failedIds: pending.map((p) => p.id),
      timestamp: now,
      message: res.error || 'Sync batch failed. Queued locally for safe retry.',
    };
  }

  return {
    success: true,
    backendConnected: true,
    syncedIds: res.data.acceptedIds,
    failedIds: pending
      .map((p) => p.id)
      .filter((id) => !res.data!.acceptedIds.includes(id)),
    timestamp: res.data.serverTimestamp || now,
    message: `Successfully synced ${res.data.acceptedIds.length} record(s) with server.`,
  };
}

import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { AppDataState } from '../types/models';
import { SQLITE_DATABASE_NAME, SQLITE_SCHEMA_SQL } from './schema';

const DEFAULT_SHOP_ID = 'default';
const DEFAULT_SHOP_KEY = 'smart_shop_manager_live_v1';
const SHOP_REGISTRY_KEY = 'smart_shop_registry_v1';

export type StorageEngine = 'capacitor_sqlite' | 'web_local_storage';

export interface ShopSlot {
  id: string;
  name: string;
  updatedAt: string;
}

interface ShopRegistry {
  activeShopId: string;
  shops: ShopSlot[];
}

function getStorageKeyForShop(shopId: string): string {
  return shopId === DEFAULT_SHOP_ID ? DEFAULT_SHOP_KEY : `smart_shop_manager_shop_${shopId}`;
}

export function loadShopRegistry(): ShopRegistry {
  try {
    const raw = localStorage.getItem(SHOP_REGISTRY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ShopRegistry;
      if (parsed && Array.isArray(parsed.shops) && parsed.shops.length > 0) {
        const activeExists = parsed.shops.some((s) => s.id === parsed.activeShopId);
        return {
          activeShopId: activeExists ? parsed.activeShopId : parsed.shops[0].id,
          shops: parsed.shops,
        };
      }
    }
  } catch {
    // ignore parse error
  }
  return {
    activeShopId: DEFAULT_SHOP_ID,
    shops: [{ id: DEFAULT_SHOP_ID, name: 'My Shop', updatedAt: new Date().toISOString() }],
  };
}

export function saveShopRegistry(registry: ShopRegistry): void {
  try {
    localStorage.setItem(SHOP_REGISTRY_KEY, JSON.stringify(registry));
  } catch {
    // ignore
  }
}

export class LocalDatabaseRepository {
  private sqliteConnection: SQLiteConnection | null = null;
  private db: SQLiteDBConnection | null = null;
  private activeEngine: StorageEngine = 'web_local_storage';
  private initialized = false;

  getEngine(): StorageEngine {
    return this.activeEngine;
  }

  isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  }

  async initialize(): Promise<StorageEngine> {
    if (this.initialized) return this.activeEngine;

    if (Capacitor.isNativePlatform()) {
      try {
        this.sqliteConnection = new SQLiteConnection(CapacitorSQLite);
        const ret = await this.sqliteConnection.checkConnectionsConsistency();
        const isConn = (await this.sqliteConnection.isConnection(SQLITE_DATABASE_NAME, false)).result;
        if (ret.result && isConn) {
          this.db = await this.sqliteConnection.retrieveConnection(SQLITE_DATABASE_NAME, false);
        } else {
          this.db = await this.sqliteConnection.createConnection(
            SQLITE_DATABASE_NAME,
            false,
            'no-encryption',
            1,
            false
          );
        }
        await this.db.open();
        await this.db.execute(SQLITE_SCHEMA_SQL);
        this.activeEngine = 'capacitor_sqlite';
        this.initialized = true;
        return this.activeEngine;
      } catch (err) {
        console.warn('Capacitor SQLite unavailable, falling back to localStorage:', err);
      }
    }

    this.activeEngine = 'web_local_storage';
    this.initialized = true;
    return this.activeEngine;
  }

  async loadState(shopId: string = DEFAULT_SHOP_ID): Promise<AppDataState | null> {
    await this.initialize();
    const key = shopId === DEFAULT_SHOP_ID ? 'primary_state' : `shop_state_${shopId}`;

    if (this.activeEngine === 'capacitor_sqlite' && this.db) {
      try {
        const res = await this.db.query(
          'SELECT json_value FROM app_state_snapshot WHERE key = ?',
          [key]
        );
        if (res.values && res.values.length > 0 && res.values[0].json_value) {
          return JSON.parse(res.values[0].json_value) as AppDataState;
        }
        return null;
      } catch (err) {
        console.error('SQLite load error:', err);
        return null;
      }
    }

    try {
      const raw = localStorage.getItem(getStorageKeyForShop(shopId));
      if (!raw) return null;
      return JSON.parse(raw) as AppDataState;
    } catch (err) {
      console.error('LocalStorage load error:', err);
      return null;
    }
  }

  async saveState(state: AppDataState, shopId: string = DEFAULT_SHOP_ID): Promise<void> {
    await this.initialize();
    const serialized = JSON.stringify(state);
    const now = new Date().toISOString();
    const key = shopId === DEFAULT_SHOP_ID ? 'primary_state' : `shop_state_${shopId}`;

    if (this.activeEngine === 'capacitor_sqlite' && this.db) {
      await this.db.run(
        `INSERT OR REPLACE INTO app_state_snapshot (key, json_value, updated_at) VALUES (?, ?, ?)`,
        [key, serialized, now]
      );
      return;
    }

    try {
      localStorage.setItem(getStorageKeyForShop(shopId), serialized);
    } catch (err) {
      console.error('LocalStorage save error (quota exceeded?):', err);
      throw err;
    }
  }

  async deleteShopState(shopId: string): Promise<void> {
    await this.initialize();
    const key = shopId === DEFAULT_SHOP_ID ? 'primary_state' : `shop_state_${shopId}`;
    if (this.activeEngine === 'capacitor_sqlite' && this.db) {
      await this.db.run('DELETE FROM app_state_snapshot WHERE key = ?', [key]);
      return;
    }
    localStorage.removeItem(getStorageKeyForShop(shopId));
  }

  async clearState(shopId: string = DEFAULT_SHOP_ID): Promise<void> {
    await this.deleteShopState(shopId);
  }
}

export const dbRepository = new LocalDatabaseRepository();

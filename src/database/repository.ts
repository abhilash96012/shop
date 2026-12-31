import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { AppDataState } from '../types/models';
import { SQLITE_DATABASE_NAME, SQLITE_SCHEMA_SQL } from './schema';

const LOCAL_STORAGE_KEY = 'smart_shop_manager_state_v3';

export type StorageEngine = 'capacitor_sqlite' | 'web_local_storage';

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

  async loadState(): Promise<AppDataState | null> {
    await this.initialize();

    if (this.activeEngine === 'capacitor_sqlite' && this.db) {
      try {
        const res = await this.db.query(
          'SELECT json_value FROM app_state_snapshot WHERE key = ?',
          ['primary_state']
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
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AppDataState;
    } catch (err) {
      console.error('LocalStorage load error:', err);
      return null;
    }
  }

  async saveState(state: AppDataState): Promise<void> {
    await this.initialize();
    const serialized = JSON.stringify(state);
    const now = new Date().toISOString();

    if (this.activeEngine === 'capacitor_sqlite' && this.db) {
      await this.db.run(
        `INSERT OR REPLACE INTO app_state_snapshot (key, json_value, updated_at) VALUES (?, ?, ?)`,
        ['primary_state', serialized, now]
      );
      return;
    }

    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
    } catch (err) {
      console.error('LocalStorage save error (quota exceeded?):', err);
      throw err;
    }
  }

  async clearState(): Promise<void> {
    await this.initialize();
    if (this.activeEngine === 'capacitor_sqlite' && this.db) {
      await this.db.run('DELETE FROM app_state_snapshot WHERE key = ?', ['primary_state']);
      return;
    }
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  }
}

export const dbRepository = new LocalDatabaseRepository();

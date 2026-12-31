import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const CFG_URL_KEY = 'smart_shop_supabase_url';
const CFG_ANON_KEY = 'smart_shop_supabase_anon_key';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'device' | 'none';
}

export function getSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envAnon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  if (envUrl && envAnon) {
    return { url: envUrl, anonKey: envAnon, source: 'env' };
  }
  try {
    const devUrl = localStorage.getItem(CFG_URL_KEY)?.trim() || '';
    const devAnon = localStorage.getItem(CFG_ANON_KEY)?.trim() || '';
    if (devUrl && devAnon) {
      return { url: devUrl, anonKey: devAnon, source: 'device' };
    }
  } catch {
    // ignore storage errors
  }
  return { url: '', anonKey: '', source: 'none' };
}

export function saveSupabaseConfig(url: string, anonKey: string) {
  cachedKey = '';
  cachedClient = null;
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) {
    localStorage.removeItem(CFG_URL_KEY);
    localStorage.removeItem(CFG_ANON_KEY);
    return;
  }
  localStorage.setItem(CFG_URL_KEY, cleanUrl);
  localStorage.setItem(CFG_ANON_KEY, cleanKey);
}

let cachedKey = '';
let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) return null;
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === key) return cachedClient;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  cachedKey = key;
  return cachedClient;
}

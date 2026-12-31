import type { AppDataState } from '../../types/models';
import { getSupabaseClient } from './supabaseClient';

export interface CloudResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface CloudUserInfo {
  id: string;
  email: string;
}

export async function getCloudSessionUser(): Promise<CloudUserInfo | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    return { id: data.user.id, email: data.user.email || '' };
  } catch {
    return null;
  }
}

export async function cloudSignUp(email: string, password: string): Promise<CloudResult<CloudUserInfo>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase URL & Anon Key are not configured yet.' };
  const { data, error } = await client.auth.signUp({ email: email.trim(), password });
  if (error) return { ok: false, error: error.message };
  if (!data.user) return { ok: false, error: 'Check your email to confirm your account.' };
  return { ok: true, data: { id: data.user.id, email: data.user.email || email.trim() } };
}

export async function cloudSignIn(email: string, password: string): Promise<CloudResult<CloudUserInfo>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase URL & Anon Key are not configured yet.' };
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) return { ok: false, error: error?.message || 'Sign in failed.' };
  return { ok: true, data: { id: data.user.id, email: data.user.email || email.trim() } };
}

export async function cloudSignOut(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function pushShopStateToCloud(state: AppDataState): Promise<CloudResult<{ updatedAt: string }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase is not connected.' };
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) return { ok: false, error: 'Please sign in to Cloud first.' };

  const now = new Date().toISOString();
  const { error } = await client.from('shop_states').upsert(
    {
      owner_id: userData.user.id,
      shop_name: state.businessProfile.shopName || 'My Shop',
      data: state,
      updated_at: now,
    },
    { onConflict: 'owner_id' }
  );

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: { updatedAt: now } };
}

export async function pullShopStateFromCloud(): Promise<CloudResult<{ state: AppDataState; updatedAt: string }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase is not connected.' };
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) return { ok: false, error: 'Please sign in to Cloud first.' };

  const { data, error } = await client
    .from('shop_states')
    .select('data, updated_at')
    .eq('owner_id', userData.user.id)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!data || !data.data) {
    return { ok: false, error: 'No cloud backup found yet. Tap "Push to Cloud" from your main phone first.' };
  }
  return {
    ok: true,
    data: { state: data.data as AppDataState, updatedAt: String(data.updated_at || new Date().toISOString()) },
  };
}

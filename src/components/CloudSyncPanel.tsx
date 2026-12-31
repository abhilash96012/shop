import React, { useEffect, useState } from 'react';
import { Cloud, CloudDownload, CloudOff, CloudUpload, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  cloudSignIn,
  cloudSignOut,
  cloudSignUp,
  getCloudSessionUser,
  pullShopStateFromCloud,
  pushShopStateToCloud,
  type CloudUserInfo,
} from '../services/supabase/cloudSync';
import { getSupabaseConfig, saveSupabaseConfig } from '../services/supabase/supabaseClient';
import { formatDateTime } from '../utils/format';
import { Badge, Button, ErrorBanner, InputField } from '../components/ui/Primitives';

export const CloudSyncPanel: React.FC = () => {
  const { state, activeShopId, updateSettings, restoreFromBackup, showToast } = useApp();
  const [cfg, setCfg] = useState(() => getSupabaseConfig());
  const [urlInput, setUrlInput] = useState(cfg.url);
  const [anonInput, setAnonInput] = useState(cfg.anonKey);

  const [cloudUser, setCloudUser] = useState<CloudUserInfo | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const isConfigured = Boolean(cfg.url && cfg.anonKey);

  useEffect(() => {
    let active = true;
    if (!isConfigured) {
      setCloudUser(null);
      return;
    }
    getCloudSessionUser().then((u) => {
      if (active) setCloudUser(u);
    });
    return () => {
      active = false;
    };
  }, [isConfigured, cfg.url, cfg.anonKey]);

  const handleSaveConfig = () => {
    setError(null);
    setInfo(null);
    saveSupabaseConfig(urlInput, anonInput);
    const next = getSupabaseConfig();
    setCfg(next);
    if (next.url && next.anonKey) {
      showToast('Supabase keys saved on this device.', 'success');
    } else {
      showToast('Disconnected from Supabase.', 'info');
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid email and password (at least 6 characters).');
      return;
    }
    setBusy(true);
    try {
      const res =
        authMode === 'signup'
          ? await cloudSignUp(email, password)
          : await cloudSignIn(email, password);
      if (!res.ok) {
        setError(res.error || 'Authentication failed.');
      } else if (res.data) {
        setCloudUser(res.data);
        setPassword('');
        setInfo(
          authMode === 'signup'
            ? 'Cloud account created! Tap Push to Cloud to upload your shop data.'
            : 'Signed in to cloud! You can now Push or Pull data.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePush = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await pushShopStateToCloud(state, activeShopId);
      if (!res.ok) {
        setError(res.error || 'Push failed.');
      } else {
        const ts = res.data?.updatedAt || new Date().toISOString();
        updateSettings({ lastSyncedAt: ts });
        setInfo(`Saved to Supabase cloud at ${formatDateTime(ts)}.`);
        showToast('Shop data pushed to cloud!', 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePull = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await pullShopStateFromCloud(activeShopId);
      if (!res.ok || !res.data) {
        setError(res.error || 'Pull failed.');
      } else {
        const restored = restoreFromBackup(res.data.state);
        if (restored.ok) {
          updateSettings({ lastSyncedAt: res.data.updatedAt });
          setInfo(`Loaded cloud data from ${formatDateTime(res.data.updatedAt)}.`);
        } else {
          setError(restored.error || 'Cloud data format invalid.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await cloudSignOut();
      setCloudUser(null);
      setInfo('Signed out of cloud account. Local data stays safe on this device.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Status Banner */}
      <div className={`card-surface p-4 flex items-center justify-between gap-3 ${cloudUser ? 'border-emerald-200 bg-emerald-50/40' : ''}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cloudUser ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
            {cloudUser ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900">
              {cloudUser ? 'Cloud Connected' : isConfigured ? 'Ready — Sign In Needed' : 'Not Connected (Local Only)'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {cloudUser ? cloudUser.email : 'Add your free Supabase Project URL & Anon Key'}
            </div>
          </div>
        </div>
        <Badge tone={cloudUser ? 'green' : isConfigured ? 'amber' : 'slate'}>
          {cloudUser ? 'Live' : 'Offline'}
        </Badge>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
      {info && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 font-medium">
          {info}
        </div>
      )}

      {/* Project Config (hidden if set via .env) */}
      {cfg.source !== 'env' && (
        <div className="card-surface p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">1. Supabase Project Keys</h3>
          <InputField
            label="Project URL"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://your-project.supabase.co"
          />
          <InputField
            label="Anon / Public Key"
            value={anonInput}
            onChange={(e) => setAnonInput(e.target.value)}
            placeholder="Paste public anon key"
          />
          <Button variant="outline" fullWidth onClick={handleSaveConfig}>
            Save & Connect Supabase
          </Button>
          <p className="text-[10.5px] text-slate-500 leading-relaxed">
            Run <strong>supabase/schema.sql</strong> once in your Supabase SQL Editor first. See <strong>supabase/SETUP.md</strong> for exact 3-minute steps.
          </p>
        </div>
      )}

      {/* Auth / Sync Controls */}
      {isConfigured && !cloudUser && (
        <form onSubmit={handleAuth} className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">2. Cloud Account</h3>
            <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${authMode === 'signin' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-500'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${authMode === 'signup' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-500'}`}
              >
                Sign Up
              </button>
            </div>
          </div>
          <InputField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <InputField label="Password (min 6 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
          <Button type="submit" fullWidth loading={busy}>
            {authMode === 'signup' ? 'Create Cloud Account' : 'Sign In to Cloud'}
          </Button>
        </form>
      )}

      {isConfigured && cloudUser && (
        <div className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">Active Shop Sync</span>
            <span className="font-bold text-[#0F2A4A] truncate max-w-[180px]">{state.businessProfile.shopName}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">Last Cloud Sync</span>
            <span className="text-slate-500">{formatDateTime(state.settings.lastSyncedAt)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Button onClick={handlePush} loading={busy}>
              <CloudUpload className="w-4 h-4" /> Push to Cloud
            </Button>
            <Button variant="outline" onClick={handlePull} loading={busy}>
              <CloudDownload className="w-4 h-4" /> Pull from Cloud
            </Button>
          </div>
          <Button variant="ghost" size="sm" fullWidth onClick={handleLogout} disabled={busy}>
            <LogOut className="w-3.5 h-3.5" /> Sign Out of Cloud
          </Button>
        </div>
      )}
    </div>
  );
};

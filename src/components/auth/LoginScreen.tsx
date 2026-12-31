import React, { useEffect, useState } from 'react';
import { ChevronDown, Eye, EyeOff, Lock, Phone, Store, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { cloudSignIn, pullShopStateFromCloud } from '../../services/supabase/cloudSync';
import { getSupabaseConfig, saveSupabaseConfig } from '../../services/supabase/supabaseClient';
import { Button, ErrorBanner } from '../ui/Primitives';
import { SwitchShopModal } from '../SwitchShopModal';

const SAVED_USERNAME_KEY = 'smart_shop_saved_username';

/** Ask Chrome / Android's built-in Password Manager to securely save credentials. */
function promptSaveCredentials(id: string, password: string, name?: string) {
  try {
    const win = window as unknown as {
      PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
    };
    if (win.PasswordCredential && navigator.credentials?.store) {
      const cred = new win.PasswordCredential({
        id: id.trim(),
        password,
        name: name?.trim() || id.trim(),
      });
      navigator.credentials.store(cred).catch(() => {});
    }
  } catch {
    // Browser does not support Credential Management API; standard autofill attributes still apply
  }
}

export const LoginScreen: React.FC = () => {
  const { state, shops, login, setupOwnerAccount, restoreFromBackup } = useApp();
  const [showShopSwitcher, setShowShopSwitcher] = useState(false);
  const [tab, setTab] = useState<'signin' | 'signup'>(() =>
    state.users.length === 0 ? 'signup' : 'signin'
  );

  // Sign In state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Sign Up state
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [username, setUsername] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Optional Supabase config (shown only if signing in with email and env isn't configured)
  const [supaCfg, setSupaCfg] = useState(() => getSupabaseConfig());
  const [supaUrl, setSupaUrl] = useState(supaCfg.url);
  const [supaKey, setSupaKey] = useState(supaCfg.anonKey);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const isEmailInput = identifier.trim().includes('@');
  const needsCloudKeys = isEmailInput && (!supaCfg.url || !supaCfg.anonKey);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SAVED_USERNAME_KEY);
      if (saved) setIdentifier(saved);
    } catch {
      // ignore
    }
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // 1. Try local account first (when users exist on this device)
    if (state.users.length > 0 && !isEmailInput) {
      const res = login(identifier, password);
      if (!res.ok) {
        setError(res.error || 'Wrong username/mobile or password.');
        return;
      }
      try {
        if (rememberMe && identifier.trim()) {
          localStorage.setItem(SAVED_USERNAME_KEY, identifier.trim());
          promptSaveCredentials(identifier, password);
        } else {
          localStorage.removeItem(SAVED_USERNAME_KEY);
        }
      } catch {
        // ignore
      }
      return;
    }

    // 2. If user entered an email, check local match first, then sign in via Supabase Cloud & auto-login
    if (isEmailInput) {
      if (state.users.length > 0) {
        const localRes = login(identifier, password);
        if (localRes.ok) {
          try {
            if (rememberMe) {
              localStorage.setItem(SAVED_USERNAME_KEY, identifier.trim());
              promptSaveCredentials(identifier, password);
            }
          } catch {
            // ignore
          }
          return;
        }
      }
      if (!supaCfg.url || !supaCfg.anonKey) {
        if (!supaUrl.trim() || !supaKey.trim()) {
          setError('Enter your Supabase Project URL and Anon Key to sign in with email.');
          return;
        }
        saveSupabaseConfig(supaUrl, supaKey);
        setSupaCfg(getSupabaseConfig());
      }
      setBusy(true);
      try {
        const res = await cloudSignIn(identifier, password);
        if (!res.ok) {
          const msg = (res.error || '').toLowerCase();
          if (msg.includes('invalid login credentials')) {
            setError(
              'Wrong Cloud email or password. Use the exact email & password from Phone → Settings → Cloud (note: your Shop password and Cloud password can be different!).'
            );
          } else {
            setError(res.error || 'Cloud sign in failed.');
          }
          return;
        }
        const pulled = await pullShopStateFromCloud();
        if (!pulled.ok || !pulled.data) {
          setError(
            pulled.error ||
              'No cloud backup found for this email yet. On your phone, open Settings → Cloud and tap "Save to Cloud".'
          );
          return;
        }
        const restored = restoreFromBackup(pulled.data.state, true);
        if (!restored.ok) {
          setError(restored.error || 'Could not restore shop data.');
          return;
        }
        try {
          if (rememberMe) {
            localStorage.setItem(SAVED_USERNAME_KEY, identifier.trim());
            promptSaveCredentials(identifier, password);
          }
        } catch {
          // ignore
        }
        setIdentifier('');
        setPassword('');
      } finally {
        setBusy(false);
      }
      return;
    }

    // 3. No local account yet and not an email
    setError('No account on this device yet. Tap "Sign Up" to create a new account, or enter your Cloud email.');
  };

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const res = setupOwnerAccount({
      shopName,
      ownerName,
      mobile,
      username,
      password,
    });
    if (!res.ok) {
      setError(res.error || 'Could not create account.');
      return;
    }
    try {
      const savedId = (username.trim() || mobile.replace(/\D/g, '')).toLowerCase();
      localStorage.setItem(SAVED_USERNAME_KEY, savedId);
      promptSaveCredentials(savedId, password, ownerName);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0F2A4A] via-[#13335A] to-[#EEF2F6] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm mx-auto">
        <div className="text-center text-white mb-6">
          <div className="w-16 h-16 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-lg">
            <Store className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Smart Shop</h1>
          <button
            type="button"
            onClick={() => setShowShopSwitcher(true)}
            className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-sky-100 hover:bg-white/20 cursor-pointer"
          >
            <span>{state.users.length > 0 ? state.businessProfile.shopName : 'Switch / Add Shop'}</span>
            {shops.length > 0 && <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-5 sm:p-6">
          {/* Simple Sign In / Sign Up Tabs */}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-2xl mb-5">
            <button
              type="button"
              onClick={() => { setError(null); setTab('signin'); }}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                tab === 'signin' ? 'bg-[#0F2A4A] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setError(null); setTab('signup'); }}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                tab === 'signup' ? 'bg-[#0F2A4A] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          {tab === 'signin' ? (
            <form onSubmit={handleSignIn} method="post" autoComplete="on" className="space-y-3.5">
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Mobile, username, or cloud email"
                  autoComplete="username"
                  className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                  className="w-full h-12 pl-10 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                  aria-label="Toggle password"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {needsCloudKeys && (
                <div className="space-y-2 pt-1">
                  <input
                    type="url"
                    value={supaUrl}
                    onChange={(e) => setSupaUrl(e.target.value)}
                    placeholder="Supabase Project URL"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20"
                  />
                  <input
                    type="text"
                    value={supaKey}
                    onChange={(e) => setSupaKey(e.target.value)}
                    placeholder="Supabase Anon / Public Key"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Remember username on this device</span>
              </label>

              <Button type="submit" fullWidth size="lg" loading={busy}>
                Sign In
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSignUp} method="post" autoComplete="on" className="space-y-3">
              <div className="relative">
                <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-shop"
                  name="organization"
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Shop Name *"
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
              </div>

              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-name"
                  name="name"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Your Name *"
                  autoComplete="name"
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
              </div>

              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-mobile"
                  name="tel"
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit Mobile Number *"
                  autoComplete="tel"
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
              </div>

              <input
                id="setup-username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username (optional)"
                autoComplete="username"
                className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
              />

              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create Password (min 4 chars) *"
                  autoComplete="new-password"
                  className="w-full h-11 pl-10 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 p-1"
                  aria-label="Toggle password"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="setup-confirm-password"
                  name="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm Password *"
                  autoComplete="new-password"
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />
              </div>

              <Button type="submit" fullWidth size="lg">
                Create New Account
              </Button>
            </form>
          )}
        </div>
      </div>
      <SwitchShopModal open={showShopSwitcher} onClose={() => setShowShopSwitcher(false)} />
    </div>
  );
};

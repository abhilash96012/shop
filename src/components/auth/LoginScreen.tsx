import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Phone, Store, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button, ErrorBanner } from '../ui/Primitives';

export const LoginScreen: React.FC = () => {
  const { state, login, setupOwnerAccount } = useApp();
  const isFirstTime = state.users.length === 0;

  // Sign-in state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-time setup state
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [username, setUsername] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState<string | null>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = login(identifier, password);
    if (!res.ok) setError(res.error || 'Login failed');
  };

  const handleSetup = (e: React.FormEvent) => {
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
    if (!res.ok) setError(res.error || 'Could not create account.');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0F2A4A] via-[#13335A] to-[#EEF2F6] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm mx-auto">
        <div className="text-center text-white mb-6">
          <div className="w-16 h-16 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-lg">
            <Store className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Smart Shop</h1>
          <p className="text-xs text-sky-200 mt-1">
            {isFirstTime ? 'Set up your real shop account' : state.businessProfile.shopName}
          </p>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-6">
          {isFirstTime ? (
            <>
              <h2 className="text-lg font-bold text-slate-900 mb-1">Create Owner Account</h2>
              <p className="text-xs text-slate-500 mb-4">
                Starts completely empty with zero sample data.
              </p>

              {error && (
                <div className="mb-3">
                  <ErrorBanner message={error} onDismiss={() => setError(null)} />
                </div>
              )}

              <form onSubmit={handleSetup} className="space-y-3">
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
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
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Your Name *"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                  />
                </div>

                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit Mobile Number *"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                  />
                </div>

                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username (optional — defaults to mobile)"
                  className="w-full h-11 px-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                />

                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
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
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm Password *"
                    autoComplete="new-password"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                  />
                </div>

                <Button type="submit" fullWidth size="lg">
                  Create Account & Start
                </Button>
              </form>
              <p className="text-[10.5px] text-slate-400 text-center mt-3 leading-relaxed">
                Stored on this device only (offline-first). No cloud server is connected yet.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold text-slate-900 mb-1">Sign In</h2>
              <p className="text-xs text-slate-500 mb-5">Enter your mobile number or username</p>

              {error && (
                <div className="mb-4">
                  <ErrorBanner message={error} onDismiss={() => setError(null)} />
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Mobile number or username"
                    autoComplete="username"
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                  />
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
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

                <Button type="submit" fullWidth size="lg">
                  Sign In
                </Button>
              </form>
              <p className="text-[10.5px] text-slate-400 text-center mt-4 leading-relaxed">
                Staff password resets are managed by the owner in Settings → Staff & Rules.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

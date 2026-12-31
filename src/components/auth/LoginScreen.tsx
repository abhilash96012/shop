import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Store, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button, ErrorBanner } from '../ui/Primitives';

export const LoginScreen: React.FC = () => {
  const { login, state } = useApp();
  const [identifier, setIdentifier] = useState('owner');
  const [password, setPassword] = useState('owner123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = login(identifier, password);
    if (!res.ok) setError(res.error || 'Wrong username or password');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0F2A4A] via-[#13335A] to-[#EEF2F6] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm mx-auto">
        <div className="text-center text-white mb-6">
          <div className="w-16 h-16 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-lg">
            <Store className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Smart Shop</h1>
          <p className="text-xs text-sky-200 mt-1">{state.businessProfile.shopName}</p>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-1">Sign In</h2>
          <p className="text-xs text-slate-500 mb-5">Enter your mobile number or username</p>

          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} onDismiss={() => setError(null)} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Username or mobile"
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
              Open My Shop
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => login('owner', 'owner123')}
              className="py-2.5 px-3 rounded-xl bg-[#F2F6FB] hover:bg-[#E6EEF7] text-xs font-bold text-[#0F2A4A] cursor-pointer transition-colors"
            >
              Demo Owner
            </button>
            <button
              type="button"
              onClick={() => login('ramesh', 'emp123')}
              className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
            >
              Demo Staff
            </button>
          </div>
          <p className="text-[10.5px] text-slate-400 text-center mt-2.5">
            owner / owner123 • ramesh / emp123
          </p>
        </div>
      </div>
    </div>
  );
};

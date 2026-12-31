import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Store,
  User,
  Users,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button, ErrorBanner } from '../ui/Primitives';

export const LoginScreen: React.FC = () => {
  const { login, state } = useApp();
  const [identifier, setIdentifier] = useState('owner');
  const [password, setPassword] = useState('owner123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotMobile, setForgotMobile] = useState('');
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = login(identifier, password);
    if (!res.ok) setError(res.error || 'Login failed');
  };

  const quickFill = (role: 'owner' | 'employee') => {
    setError(null);
    if (role === 'owner') {
      setIdentifier('owner');
      setPassword('owner123');
      login('owner', 'owner123');
    } else {
      setIdentifier('ramesh');
      setPassword('emp123');
      login('ramesh', 'emp123');
    }
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotMobile.trim()) {
      setForgotMessage('Enter your registered mobile number or username.');
      return;
    }
    setForgotMessage(
      'In Offline Local Mode, password resets are handled by the Business Owner inside Settings → Employees. Once your Spring Boot backend is connected, OTP / email reset will be activated here.'
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0F2A4A] via-[#13335A] to-[#EEF2F6] flex flex-col justify-between p-4 sm:items-center sm:justify-center">
      <div className="w-full max-w-md mx-auto pt-8 pb-6 sm:pt-4">
        {/* Brand Header */}
        <div className="text-center text-white mb-6">
          <div className="w-16 h-16 rounded-2xl bg-white/12 backdrop-blur border border-white/20 flex items-center justify-center mx-auto mb-3 shadow-xl">
            <Store className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Smart Shop Manager</h1>
          <p className="text-xs text-sky-200 mt-1">{state.businessProfile.shopName} • Business Console</p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-6">
          {mode === 'login' ? (
            <>
              <div className="mb-5">
                <h2 className="text-lg font-bold text-slate-900">Sign In</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Login using your mobile number or username
                </p>
              </div>

              {error && (
                <div className="mb-4">
                  <ErrorBanner message={error} onDismiss={() => setError(null)} />
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mobile Number or Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. 9822012345 or owner"
                      autoComplete="username"
                      className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMessage(null);
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold text-[#1E4D87] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoComplete="current-password"
                      className="w-full h-12 pl-10 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" fullWidth size="lg">
                  Sign In to Dashboard
                </Button>
              </form>

              {/* Quick Demo Role Buttons */}
              <div className="mt-6 pt-5 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5 text-center">
                  Quick Demo Accounts (Local Mode)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => quickFill('owner')}
                    className="flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-[#0F2A4A]/15 bg-[#F2F6FB] hover:bg-[#E6EEF7] transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-5 h-5 text-[#0F2A4A]" />
                    <span className="text-xs font-bold text-[#0F2A4A]">Owner Login</span>
                    <span className="text-[10px] text-slate-500">owner / owner123</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFill('employee')}
                    className="flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Users className="w-5 h-5 text-slate-600" />
                    <span className="text-xs font-bold text-slate-800">Employee Login</span>
                    <span className="text-[10px] text-slate-500">ramesh / emp123</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2A4A] mb-4 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Sign In
              </button>
              <h2 className="text-lg font-bold text-slate-900">Forgot Password</h2>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Request recovery instructions for your account.
              </p>
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Registered Mobile Number or Username
                  </label>
                  <input
                    type="text"
                    value={forgotMobile}
                    onChange={(e) => setForgotMobile(e.target.value)}
                    placeholder="e.g. 9822012345"
                    className="w-full h-12 px-4 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
                  />
                </div>
                <Button type="submit" fullWidth size="lg">
                  Check Recovery Options
                </Button>
              </form>
              {forgotMessage && (
                <div className="mt-4 rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900 leading-relaxed">
                  {forgotMessage}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Honest Architecture Note */}
        <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-600 bg-white/85 backdrop-blur rounded-full px-4 py-2 shadow-sm">
          <WifiOff className="w-3.5 h-3.5 text-[#0F2A4A] shrink-0" />
          <span>Offline-first local demo • Spring Boot API ready (not connected yet)</span>
        </div>
      </div>
    </div>
  );
};

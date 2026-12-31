import React from 'react';
import { Store } from 'lucide-react';

export const SplashScreen: React.FC = () => (
  <div className="min-h-screen bg-[#0F2A4A] flex flex-col items-center justify-center p-6 text-white select-none">
    <div className="w-20 h-20 rounded-3xl bg-white/12 border border-white/20 flex items-center justify-center shadow-xl mb-5 animate-scale-in">
      <Store className="w-10 h-10 text-white" />
    </div>
    <h1 className="text-2xl font-extrabold tracking-tight">Smart Shop</h1>
    <p className="text-xs text-sky-200 mt-1">Simple Shop Manager</p>
  </div>
);

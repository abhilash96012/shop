import React from 'react';
import { Store, TrendingUp } from 'lucide-react';

export const SplashScreen: React.FC = () => (
  <div className="min-h-screen bg-gradient-to-br from-[#09192D] via-[#0F2A4A] to-[#163A66] flex flex-col items-center justify-center p-6 text-white select-none">
    <div className="relative mb-6 animate-scale-in">
      <div className="w-24 h-24 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-2xl">
        <Store className="w-12 h-12 text-white" />
      </div>
      <div className="absolute -bottom-2 -right-2 w-9 h-9 rounded-2xl bg-[#0E9F6E] flex items-center justify-center shadow-lg border-2 border-[#0F2A4A]">
        <TrendingUp className="w-5 h-5 text-white" />
      </div>
    </div>
    <h1 className="text-2xl font-extrabold tracking-tight text-center">Smart Shop Manager</h1>
    <p className="text-sm text-sky-200 mt-1.5 text-center max-w-xs">
      Complete Business Control • Offline-First Android App
    </p>
    <div className="mt-10 flex items-center gap-2">
      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:0ms]" />
      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:150ms]" />
      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:300ms]" />
    </div>
    <p className="text-[11px] text-sky-200/70 absolute bottom-8">
      Initializing local SQLite-ready storage...
    </p>
  </div>
);

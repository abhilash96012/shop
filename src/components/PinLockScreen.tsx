import React, { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { verifyPassword } from '../utils/auth';

export const PinLockScreen: React.FC<{
  shopName: string;
  pinHash: string;
  onUnlock: () => void;
  onForgotPin: () => void;
}> = ({ shopName, pinHash, onUnlock, onForgotPin }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    setError('');
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        if (verifyPassword(next, pinHash)) {
          onUnlock();
        } else {
          setError('Wrong PIN. Try again.');
          setPin('');
        }
      }, 80);
    }
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  return (
    <div className="min-h-dvh bg-[#0F2A4A] text-white flex flex-col items-center justify-center px-6 py-10 select-none">
      <div className="w-full max-w-xs flex flex-col items-center space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-white/10 border border-white/15 flex items-center justify-center">
          <Lock className="w-8 h-8 text-sky-200" />
        </div>

        <div className="text-center space-y-1">
          <h1 className="text-xl font-extrabold tracking-tight">{shopName || 'Smart Shop'}</h1>
          <p className="text-xs text-sky-200 font-medium">Enter 4-digit PIN to unlock</p>
        </div>

        {/* 4 PIN dots */}
        <div className="flex items-center justify-center gap-4 py-1">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all ${
                  filled
                    ? 'bg-emerald-400 border-emerald-400 scale-110'
                    : error
                      ? 'border-red-400'
                      : 'border-sky-200/60'
                }`}
              />
            );
          })}
        </div>

        <div className="h-4 text-xs font-semibold text-red-300 text-center">
          {error}
        </div>

        {/* Mobile numeric keypad */}
        <div className="grid grid-cols-3 gap-3.5 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-16 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-2xl font-bold transition-all cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setError('');
              setPin('');
            }}
            className="h-16 rounded-2xl text-xs font-bold text-sky-200 hover:bg-white/10 active:scale-95 cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-16 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-2xl font-bold transition-all cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete digit"
            className="h-16 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer"
          >
            <Delete className="w-6 h-6 text-sky-200" />
          </button>
        </div>

        <button
          type="button"
          onClick={onForgotPin}
          className="text-xs font-semibold text-sky-200/90 hover:text-white underline pt-2 cursor-pointer"
        >
          Forgot PIN? Sign in with password
        </button>
      </div>
    </div>
  );
};

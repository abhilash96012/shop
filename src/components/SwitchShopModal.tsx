import React, { useState } from 'react';
import { Check, Plus, Store, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button, ConfirmDialog, ErrorBanner, InputField, ModalSheet } from './ui/Primitives';

export const SwitchShopModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { shops, activeShopId, switchShop, createAndSwitchShop, removeShop } = useApp();
  const [newShopName, setNewShopName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await createAndSwitchShop(newShopName);
    if (!res.ok) {
      setError(res.error || 'Could not create shop.');
      return;
    }
    setNewShopName('');
    onClose();
  };

  return (
    <>
      <ModalSheet open={open} onClose={onClose} title="Switch Shop" subtitle="Each shop keeps completely separate data">
        <div className="space-y-4">
          <div className="space-y-2">
            {shops.map((shop) => {
              const isActive = shop.id === activeShopId;
              return (
                <div
                  key={shop.id}
                  onClick={async () => {
                    if (!isActive) {
                      await switchShop(shop.id);
                    }
                    onClose();
                  }}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    isActive
                      ? 'border-[#0F2A4A] bg-[#F2F6FB]'
                      : 'border-slate-200 bg-white hover:border-[#0F2A4A]/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-[#0F2A4A] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Store className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 truncate">{shop.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {isActive ? 'Currently open' : 'Tap to switch'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && (
                      <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                    {shops.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteId(shop.id);
                        }}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                        aria-label="Remove shop"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleCreate} className="pt-3 border-t border-slate-100 space-y-2.5">
            {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
            <InputField
              label="Add Another Shop"
              value={newShopName}
              onChange={(e) => setNewShopName(e.target.value)}
              placeholder="Enter new shop name"
            />
            <Button type="submit" fullWidth>
              <Plus className="w-4 h-4" /> Create & Switch to New Shop
            </Button>
          </form>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteId)}
        danger
        title="Remove Shop?"
        message="This removes the shop and all its local data from this device."
        confirmLabel="Remove"
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            await removeShop(deleteId);
            setDeleteId(null);
          }
        }}
      />
    </>
  );
};

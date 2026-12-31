import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Keyboard } from 'lucide-react';
import { Button, ErrorBanner, ModalSheet } from './ui/Primitives';

export const BarcodeScannerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  title?: string;
}> = ({ open, onClose, onScan, title = 'Scan Barcode / QR' }) => {
  const reactId = useId().replace(/[:]/g, '_');
  const containerId = `barcode_reader_${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setCamError(null);
    setManualCode('');

    let cancelled = false;
    let instance: Html5Qrcode | null = null;

    // Wait a tick so the portal container is mounted in the DOM
    const startTimer = setTimeout(() => {
      if (cancelled) return;
      const el = document.getElementById(containerId);
      if (!el) return;
      instance = new Html5Qrcode(containerId);
      scannerRef.current = instance;

      instance
        .start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 240, height: 150 },
          },
          (decodedText) => {
            if (handledRef.current || cancelled) return;
            const code = decodedText.trim();
            if (!code) return;
            handledRef.current = true;
            // Subtle beep/vibration feedback on mobile
            try {
              navigator.vibrate?.(60);
            } catch {
              // ignore
            }
            const sc = scannerRef.current;
            scannerRef.current = null;
            if (sc) {
              sc.stop()
                .catch(() => {})
                .finally(() => {
                  try {
                    sc.clear();
                  } catch {
                    // ignore
                  }
                  onScan(code);
                  onClose();
                });
            } else {
              onScan(code);
              onClose();
            }
          },
          () => {
            // ignore per-frame decode misses
          }
        )
        .catch((err) => {
          if (cancelled) return;
          setCamError(
            String(err || '').toLowerCase().includes('permission')
              ? 'Camera permission denied. Allow camera access in your browser settings, or type the barcode below.'
              : 'Could not start camera. You can type or scan with a USB reader below.'
          );
        });
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      const sc = scannerRef.current;
      scannerRef.current = null;
      if (sc) {
        sc.stop()
          .catch(() => {})
          .finally(() => {
            try {
              sc.clear();
            } catch {
              // ignore
            }
          });
      }
    };
  }, [open, containerId, onScan, onClose]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    onScan(clean);
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Point camera at the product barcode"
      maxWidthClass="sm:max-w-md"
    >
      <div className="space-y-3.5">
        {camError && <ErrorBanner message={camError} />}

        <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 min-h-[220px] flex flex-col items-center justify-center relative">
          <div id={containerId} className="w-full" />
          {!camError && (
            <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-semibold text-white">
              <Camera className="w-3 h-3" /> Align barcode inside box
            </div>
          )}
        </div>

        <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1">
          <div className="relative flex-1">
            <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or type barcode / SKU manually"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20"
            />
          </div>
          <Button type="submit" size="sm" variant="success">
            Use
          </Button>
        </form>
      </div>
    </ModalSheet>
  );
};

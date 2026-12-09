import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X, Keyboard } from 'lucide-react';

/**
 * Play a short beep using the browser's built-in audio synthesizer (no audio file needed).
 */
function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.1;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Ignore audio errors if blocked
  }
}

export default function BarcodeScannerModal({ isOpen, onClose, onScan, labels }) {
  const [status, setStatus] = useState('starting'); // 'starting' | 'ready' | 'error'
  const [manualCode, setManualCode] = useState('');
  const hasScannedRef = useRef(false);
  const scannerId = 'kirana-barcode-reader';

  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;
    let html5QrCode = null;
    hasScannedRef.current = false;
    setStatus('starting');
    setManualCode('');

    async function startCamera() {
      try {
        html5QrCode = new Html5Qrcode(scannerId);
        await html5QrCode.start(
          { facingMode: 'environment' }, // Rear camera on Android phones
          {
            fps: 10,
            qrbox: { width: 250, height: 140 },
          },
          (decodedText) => {
            // Prevent firing multiple times on consecutive video frames
            if (hasScannedRef.current || cancelled) return;
            hasScannedRef.current = true;
            playScanBeep();
            if (navigator.vibrate) navigator.vibrate(100);
            onScan(decodedText.trim());
            onClose();
          },
          () => {
            // Ignore per-frame "not found" errors while user aims the camera
          }
        );

        if (!cancelled) {
          setStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setStatus('error');
        }
      }
    }

    startCamera();

    // Cleanup camera stream cleanly when modal closes or React StrictMode remounts
    return () => {
      cancelled = true;
      if (html5QrCode) {
        html5QrCode
          .stop()
          .then(() => html5QrCode.clear())
          .catch(() => {
            try {
              html5QrCode.clear();
            } catch {
              // Ignore if already cleared
            }
          });
      }
    };
  }, [isOpen, onClose, onScan]);

  if (!isOpen) return null;

  function handleManualSubmit(e) {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    onScan(cleaned);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-green-700" />
            <h2 className="text-lg font-bold text-slate-900">{labels.scannerTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700 active:bg-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-3 text-sm text-slate-600">{labels.scannerHint}</p>

        <div className="relative overflow-hidden rounded-xl bg-slate-900">
          <div id={scannerId} className="min-h-56 w-full" />
          {status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-sm font-medium text-white">
              {labels.scannerStarting}
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900 p-4 text-center text-sm text-amber-200">
              {labels.scannerError}
            </div>
          )}
        </div>

        {/* Manual entry fallback for damaged barcodes or laptops without rear camera */}
        <form onSubmit={handleManualSubmit} className="mt-4 space-y-2 border-t border-slate-200 pt-3">
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Keyboard className="h-4 w-4" />
            {labels.manualBarcodeLabel}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="8901058851234"
              className="min-h-12 flex-1 rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-12 rounded-xl bg-green-700 px-4 text-sm font-bold text-white active:bg-green-800"
            >
              {labels.useBarcode}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

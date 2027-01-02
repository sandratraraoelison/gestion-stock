'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { Alert } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

interface DetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

type DetectorCtor = new (options?: { formats?: string[] }) => DetectorLike;

/**
 * Scan d'un code-barres avec la caméra de l'appareil.
 * Utilise l'API native BarcodeDetector du navigateur (Chrome Android, Chrome ordinateur).
 * Si elle n'existe pas, la saisie du code à la main reste disponible.
 */
export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const callbackRef = useRef(onDetected);
  callbackRef.current = onDetected;
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [manual, setManual] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let timer: number | undefined;
    let stream: MediaStream | null = null;
    setError(null);
    setReady(false);
    setManual('');

    const stop = () => {
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    const start = async () => {
      const Detector = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
      if (!Detector) {
        setError(t('Le scan par caméra n’est pas disponible sur ce navigateur. Saisissez le code à la main.'));
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t('La caméra n’est pas accessible sur cet appareil. Saisissez le code à la main.'));
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setReady(true);
        const detector = new Detector({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'qr_code'],
        });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes.find((item) => item.rawValue?.trim())?.rawValue?.trim();
            if (raw) {
              callbackRef.current(raw);
              return;
            }
          } catch {
            // Image pas encore prête : nouvel essai au prochain tour.
          }
          if (!cancelled) timer = window.setTimeout(() => void tick(), 250);
        };
        void tick();
      } catch {
        setError(t('Caméra inaccessible. Autorisez l’accès ou saisissez le code à la main.'));
      }
    };

    void start();
    return () => {
      cancelled = true;
      stop();
    };
    // Le texte traduit n'est lu qu'au démarrage : pas de redémarrage au changement de langue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onSubmitManual = (event: FormEvent) => {
    event.preventDefault();
    const code = manual.trim();
    if (code) callbackRef.current(code);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Scanner un code-barres')}
      description={t('Visez le code-barres collé sur le produit.')}
      size="sm"
    >
      <div className="space-y-4">
        {error ? <Alert tone="warning">{error}</Alert> : null}
        {!error ? (
          <div className="relative overflow-hidden rounded-xl bg-slate-900">
            <video ref={videoRef} playsInline muted className="aspect-square w-full object-cover" />
            {!ready ? (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80">
                {t('Ouverture de la caméra…')}
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 rounded bg-red-500/80" />
            )}
          </div>
        ) : null}

        <form onSubmit={onSubmitManual} className="space-y-2">
          <p className="text-xs font-medium text-slate-500">{t('Ou saisissez le code à la main')}</p>
          <div className="flex gap-2">
            <Input
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              placeholder={t('Ex. RIZ-5K')}
              aria-label={t('Code du produit')}
              autoFocus={Boolean(error)}
            />
            <Button type="submit" variant="secondary" disabled={!manual.trim()}>
              <ScanLine className="h-4 w-4" /> {t('Valider')}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

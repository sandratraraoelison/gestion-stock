'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { Alert } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useBarcodeCamera } from '@/lib/hooks/useBarcodeCamera';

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
  const { videoRef, error, ready, start, stop, reset } = useBarcodeCamera(onDetected);
  const [manual, setManual] = useState('');

  useEffect(() => {
    if (!open) {
      reset();
      setManual('');
      return;
    }
    void start();
    return () => {
      stop();
    };
  }, [open, start, stop, reset]);

  const onSubmitManual = (event: FormEvent) => {
    event.preventDefault();
    const code = manual.trim();
    if (code) onDetected(code);
  };

  const errorMessage =
    error === 'no-detector'
      ? t('Le scan par caméra n’est pas disponible sur ce navigateur. Saisissez le code à la main.')
      : error === 'no-camera'
        ? t('La caméra n’est pas accessible sur cet appareil. Saisissez le code à la main.')
        : error === 'camera-blocked'
          ? t('Caméra inaccessible. Autorisez l’accès ou saisissez le code à la main.')
          : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Scanner un code-barres')}
      description={t('Visez le code-barres collé sur le produit.')}
      size="sm"
    >
      <div className="space-y-4">
        {errorMessage ? <Alert tone="warning">{errorMessage}</Alert> : null}
        {!errorMessage ? (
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
              autoFocus={Boolean(errorMessage)}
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
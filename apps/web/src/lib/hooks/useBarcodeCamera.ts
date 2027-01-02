'use client';

import { useCallback, useRef, useState } from 'react';

interface DetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

type DetectorCtor = new (options?: { formats?: string[] }) => DetectorLike;

const FORMATS = ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'qr_code'];

/**
 * Gère l'ouverture de la caméra et la détection de codes-barres.
 * Utilise l'API native BarcodeDetector (Chrome). Retourne les états et
 * fonctions nécessaires à un composant vidéo.
 */
export function useBarcodeCamera(onDetected: (code: string) => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const callbackRef = useRef(onDetected);
  callbackRef.current = onDetected;
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const cancelledRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    cancelledRef.current = true;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = videoRef.current;
    if (video) video.srcObject = null;
  }, []);

  const start = useCallback(async () => {
    cancelledRef.current = false;
    const Detector = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Detector) {
      setError('no-detector');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('no-camera');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setError(null);
      setReady(true);
      const detector = new Detector({ formats: FORMATS });
      const tick = async () => {
        if (cancelledRef.current || !videoRef.current) return;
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
        if (!cancelledRef.current) timerRef.current = window.setTimeout(() => void tick(), 250);
      };
      void tick();
    } catch {
      setError('camera-blocked');
    }
  }, []);

  const reset = useCallback(() => {
    setError(null);
    setReady(false);
    stop();
  }, [stop]);

  return { videoRef, error, ready, start, stop, reset };
}
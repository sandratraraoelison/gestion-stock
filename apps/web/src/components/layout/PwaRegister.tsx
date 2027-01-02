'use client';

import { useEffect } from 'react';
import { initInstallPrompt } from '@/lib/pwa';

/** Enregistre le service worker (cache de l'application, fonctionnement hors ligne). */
export function PwaRegister() {
  useEffect(() => {
    initInstallPrompt();
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Le service worker est un bonus : l'application fonctionne sans lui
        // tant que l'onglet reste ouvert.
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}

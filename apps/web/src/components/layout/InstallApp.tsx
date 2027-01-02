'use client';

import { useEffect, useState } from 'react';
import { Check, Download, HelpCircle, Monitor, Smartphone } from 'lucide-react';
import { useT } from '@/lib/i18n';
import {
  getInstallPrompt,
  initInstallPrompt,
  isIos,
  isStandalone,
  promptInstall,
  subscribeInstallPrompt,
} from '@/lib/pwa';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/** Aide illustrée : installer Duka sur ordinateur et sur téléphone. */
export function InstallHelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const ios = isIos();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Installer l’application')}
      description={t('Duka s’installe depuis le navigateur, comme une vraie application. Aucun magasin d’applications n’est nécessaire.')}
      size="lg"
      footer={<Button onClick={onClose}>{t('Fermer')}</Button>}
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Monitor className="h-4 w-4 text-brand-600" /> {t('Sur ordinateur (Windows, Mac, Linux)')}
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            <li>
              1. {t('Ouvrez Duka dans Chrome ou Edge.')}
            </li>
            <li>
              2. {t('Cliquez sur l’icône d’installation dans la barre d’adresse, ou dans le menu du navigateur :')}{' '}
              <span className="font-medium text-slate-800">{t('« Installer Duka »')}</span>.
            </li>
            <li>
              3. {t('Sur Mac avec Safari : menu Fichier → « Ajouter au Dock ».')}
            </li>
            <li>{t('Une icône Duka apparaît sur le bureau et dans le menu des applications.')}</li>
          </ul>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Smartphone className="h-4 w-4 text-brand-600" /> {t('Sur téléphone (Android, iPhone)')}
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            {ios ? (
              <>
                <li>
                  1. {t('Ouvrez Duka dans Safari.')}
                </li>
                <li>
                  2. {t('Touchez le bouton Partager (le carré avec une flèche).')}
                </li>
                <li>
                  3. {t('Choisissez « Sur l’écran d’accueil », puis « Ajouter ».')}
                </li>
              </>
            ) : (
              <>
                <li>
                  1. {t('Ouvrez Duka dans Chrome.')}
                </li>
                <li>
                  2. {t('Touchez le menu ⋮ en haut à droite.')}
                </li>
                <li>
                  3. {t('Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».')}
                </li>
              </>
            )}
          </ul>
        </div>

        <p className="text-xs leading-relaxed text-slate-500">
          {t('Après la première ouverture en ligne, l’application fonctionne même sans réseau : la caisse et les données restent sur l’appareil, puis se synchronisent au retour de la connexion.')}
        </p>
      </div>
    </Modal>
  );
}

/**
 * Bouton « Installer l'application ». Si le navigateur propose l'installation,
 * il lance la fenêtre native ; sinon il ouvre l'aide pas-à-pas.
 */
export function InstallAppButton({
  variant = 'outline',
  size = 'sm',
  className = '',
}: {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const t = useT();
  const [canInstall, setCanInstall] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    initInstallPrompt();
    setInstalled(isStandalone());
    setCanInstall(Boolean(getInstallPrompt()));
    return subscribeInstallPrompt(() => {
      setInstalled(isStandalone());
      setCanInstall(Boolean(getInstallPrompt()));
    });
  }, []);

  const onClick = async () => {
    if (installed) return;
    if (getInstallPrompt()) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') setHelpOpen(true);
      if (outcome === 'accepted') setInstalled(true);
    } else {
      setHelpOpen(true);
    }
  };

  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={onClick} disabled={installed}>
        {installed ? <Check className="h-4 w-4" /> : canInstall ? <Download className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />}
        {installed ? t('Application installée') : canInstall ? t('Installer l’application') : t('Comment installer ?')}
      </Button>
      <InstallHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}

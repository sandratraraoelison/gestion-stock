'use client';

import { Check, ShieldCheck, X } from 'lucide-react';
import { SellersCard } from '@/components/settings/AccountSettingsCards';
import { Alert } from '@/components/ui/EmptyState';
import { Card, PageHeader, SectionHeader } from '@/components/ui/Card';
import { useAuth } from '@/lib/auth/AuthContext';
import { useT } from '@/lib/i18n';

export default function SellersPage() {
  const t = useT();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';

  if (!isOwner) {
    return (
      <div>
        <PageHeader title={t('Vendeurs')} description={t('Gérez les comptes vendeurs de la boutique.')} />
        <Alert tone="info">{t('Réservé au patron.')}</Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('Vendeurs')}
        description={t('Ajoutez des vendeurs, désactivez un compte ou réinitialisez un mot de passe. Chaque vendeur se connecte avec son propre e-mail.')}
      />

      <div className="space-y-5">
        <SellersCard />

        <Card>
          <SectionHeader
            title={t('Vendeurs et accès')}
            description={t('Ce qu’un vendeur peut faire, et ce qui reste réservé au patron.')}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-700">
                <ShieldCheck className="h-4 w-4" /> {t('Le vendeur peut')}
              </p>
              <ul className="space-y-1.5 text-sm text-slate-600">
                {[
                  'Vendre et encaisser depuis la caisse',
                  'Consulter les ventes, les clients et les crédits',
                  'Encaisser un paiement sur une vente à crédit',
                  'Consulter les produits et le stock en lecture seule',
                  'Voir le tableau de bord',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{t(item)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <X className="h-4 w-4" /> {t('Réservé au patron')}
              </p>
              <ul className="space-y-1.5 text-sm text-slate-600">
                {[
                  'Modifier les produits, les prix et le stock',
                  'Annuler une vente ou faire un retour',
                  'Gérer les achats, l’inventaire et les rapports',
                  'Voir le journal d’audit et la sauvegarde',
                  'Gérer les vendeurs et les points de vente',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{t(item)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

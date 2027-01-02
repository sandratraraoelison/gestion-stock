'use client';

import { ReactNode } from 'react';
import { SaleStatus } from '@gestion/shared';
import { SaleSyncState } from '@/lib/offline/overlay';
import { useT } from '@/lib/i18n';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';

const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/10',
  warning: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/10',
  danger: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/10',
  info: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/10',
  brand: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/10',
};

export function Badge({ tone = 'neutral', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}

const STATUS_LABELS: Record<SaleStatus, { label: string; tone: Tone }> = {
  PAID: { label: 'Payée', tone: 'success' },
  PARTIAL: { label: 'Partielle', tone: 'warning' },
  CREDIT: { label: 'Crédit', tone: 'danger' },
  CANCELLED: { label: 'Annulée', tone: 'neutral' },
};

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  const t = useT();
  const config = STATUS_LABELS[status] ?? { label: status, tone: 'neutral' as Tone };
  return <Badge tone={config.tone}>{t(config.label)}</Badge>;
}

const SYNC_LABELS: Record<SaleSyncState, { label: string; tone: Tone }> = {
  synced: { label: 'Synchronisée', tone: 'neutral' },
  pending: { label: 'En attente', tone: 'info' },
  conflict: { label: 'Conflit', tone: 'danger' },
};

export function SyncStateBadge({ state }: { state: SaleSyncState }) {
  const t = useT();
  if (state === 'synced') return null;
  const config = SYNC_LABELS[state];
  return <Badge tone={config.tone}>{t(config.label)}</Badge>;
}

export function StockBadge({ stockQty, threshold, unit }: { stockQty: number; threshold: number; unit?: string }) {
  const t = useT();
  const suffix = unit ? ` ${unit}` : '';
  if (stockQty <= 0) return <Badge tone="danger">{t('Rupture')}</Badge>;
  if (stockQty <= threshold) return <Badge tone="warning">{t('Stock bas · {qty}', { qty: `${stockQty}${suffix}` })}</Badge>;
  return <Badge tone="success">{t('{qty} en stock', { qty: `${stockQty}${suffix}` })}</Badge>;
}

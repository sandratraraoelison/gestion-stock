'use client';

import { useState } from 'react';
import { AlertTriangle, CloudOff, RefreshCw } from 'lucide-react';
import { useSyncState } from '@/lib/hooks/useSyncState';
import { SyncPanel } from './SyncPanel';

export function SyncBadge() {
  const sync = useSyncState();
  const [open, setOpen] = useState(false);

  let tone = 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100';
  let label = 'À jour';
  let icon = null;

  if (!sync.online) {
    tone = 'bg-slate-100 text-slate-700 hover:bg-slate-200';
    label = sync.pendingCount > 0 ? `Hors ligne · ${sync.pendingCount}` : 'Hors ligne';
    icon = <CloudOff className="h-3.5 w-3.5" />;
  } else if (sync.conflictCount > 0) {
    tone = 'bg-red-50 text-red-700 hover:bg-red-100';
    label = `${sync.conflictCount} conflit${sync.conflictCount > 1 ? 's' : ''}`;
    icon = <AlertTriangle className="h-3.5 w-3.5" />;
  } else if (sync.pendingCount > 0) {
    tone = 'bg-amber-50 text-amber-800 hover:bg-amber-100';
    label = `${sync.pendingCount} en attente`;
    icon = <RefreshCw className={`h-3.5 w-3.5 ${sync.syncing ? 'animate-spin' : ''}`} />;
  } else if (sync.syncing) {
    tone = 'bg-sky-50 text-sky-700';
    label = 'Synchronisation…';
    icon = <RefreshCw className="h-3.5 w-3.5 animate-spin" />;
  } else {
    icon = <span className="h-2 w-2 rounded-full bg-emerald-500" />;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${tone}`}
        title="Voir l’état de la synchronisation"
      >
        {icon}
        <span>{label}</span>
      </button>
      <SyncPanel open={open} onClose={() => setOpen(false)} />
    </>
  );
}

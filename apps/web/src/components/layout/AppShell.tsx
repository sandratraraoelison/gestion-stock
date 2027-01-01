'use client';

import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  ReceiptText,
  Settings,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { useT } from '@/lib/i18n';
import { useSettings } from '@/lib/settings/SettingsContext';
import { LoadingBlock } from '../ui/EmptyState';
import { Logo } from '../Logo';
import { SyncBadge } from './SyncBadge';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  ownerOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Tableau de bord', shortLabel: 'Accueil', icon: LayoutDashboard },
  { href: '/sales/new', label: 'Nouvelle vente', shortLabel: 'Vendre', icon: ShoppingCart },
  { href: '/products', label: 'Produits', shortLabel: 'Produits', icon: Package },
  { href: '/sales', label: 'Ventes', shortLabel: 'Ventes', icon: ReceiptText },
  { href: '/customers', label: 'Clients', shortLabel: 'Clients', icon: Users },
  { href: '/settings', label: 'Paramètres', shortLabel: 'Réglages', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, ready, logout } = useAuth();
  const { settings } = useSettings();
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [showSyncPanel, setShowSyncPanel] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace('/');
  }, [ready, user, router]);

  useEffect(() => {
    setShowSyncPanel(false);
  }, [pathname]);

  // Raccourci clavier : Ctrl/Cmd + K pour ouvrir une nouvelle vente.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        router.push('/sales/new');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingBlock label={t('Ouverture de la boutique…')} />
      </div>
    );
  }

  const shopName = settings.shopName.trim() || user.shopName;
  const isActive = (href: string) => (href === '/sales' ? pathname === '/sales' || /^\/sales\/[^n]/.test(pathname) : pathname === href || pathname.startsWith(`${href}/`));
  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Barre latérale (bureau) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-100 px-5">
          <Link href="/dashboard" aria-label={t('Accueil Duka')}>
            <Logo />
          </Link>
        </div>

        <div className="px-4 pt-5">
          <Link
            href="/sales/new"
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-sm shadow-brand-600/25 transition-colors hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" /> {t('Nouvelle vente')}
            <kbd className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium">Ctrl K</kbd>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label={t('Navigation principale')}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] ${active ? 'text-brand-600' : 'text-slate-400'}`} />
                {t(item.label)}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">
                {shopName} · {t(user.role === 'OWNER' ? 'Patron' : 'Vendeur')}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
              title={t('Se déconnecter')}
              aria-label={t('Se déconnecter')}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* En-tête mobile */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <Link href="/dashboard" aria-label={t('Accueil Duka')}>
          <Logo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          <SyncBadge />
          <Link
            href="/settings"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label={t('Paramètres')}
          >
            <Settings className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={logout}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600"
            aria-label={t('Se déconnecter')}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="lg:pl-64">
        {/* Barre supérieure (bureau) */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-slate-200 bg-white/80 px-8 backdrop-blur lg:flex">
          <p className="text-sm text-slate-500">
            {shopName} <span className="mx-1.5 text-slate-300">/</span>
            <span className="font-medium text-slate-800">{t(user.role === 'OWNER' ? 'Espace patron' : 'Espace vendeur')}</span>
          </p>
          <SyncBadge />
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">{children}</main>
      </div>

      {/* Navigation mobile */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label={t('Navigation mobile')}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium ${
                active ? 'text-brand-700' : 'text-slate-500'
              }`}
            >
              <span className={`flex h-7 w-11 items-center justify-center rounded-full ${active ? 'bg-brand-50' : ''}`}>
                <Icon className="h-[18px] w-[18px]" />
              </span>
              {t(item.shortLabel)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

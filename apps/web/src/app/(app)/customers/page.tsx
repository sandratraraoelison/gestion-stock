'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Phone, Plus, Search, Users } from 'lucide-react';
import { CustomerDto } from '@gestion/shared';
import { CustomerFormModal } from '@/components/customers/CustomerFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { EmptyState, LoadingBlock } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { formatAr } from '@/lib/format';
import { useLiveQuery } from '@/lib/hooks/useLiveQuery';
import { listCustomers } from '@/lib/offline/repository';

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function CustomersPage() {
  const { data: customers, loading } = useLiveQuery<CustomerDto[]>(() => listCustomers());
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const filtered = useMemo(() => {
    const list = customers ?? [];
    const query = search.trim().toLowerCase();
    if (!query) return list;
    return list.filter((customer) =>
      [customer.name, customer.phone ?? '', customer.address ?? ''].some((value) => value.toLowerCase().includes(query)),
    );
  }, [customers, search]);

  const totalCredit = (customers ?? []).reduce((sum, customer) => sum + customer.creditBalance, 0);

  if (loading) return <LoadingBlock label="Chargement des clients…" />;

  return (
    <div>
      <PageHeader
        title="Clients"
        description={customers && customers.length > 0 ? `${customers.length} client(s) · ${formatAr(totalCredit)} de crédit en cours` : 'Fiches clients et suivi des crédits.'}
        action={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" /> Nouveau client
          </Button>
        }
      />

      <div className="mb-5 max-w-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Nom, téléphone, quartier…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
            aria-label="Rechercher un client"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={search ? 'Aucun client trouvé' : 'Aucun client enregistré'}
          description={search ? 'Essayez un autre mot-clé.' : 'Ajoutez un client pour suivre ses crédits et ses ventes.'}
          action={
            !search ? (
              <Button onClick={() => setFormOpen(true)}>
                <Plus className="h-4 w-4" /> Nouveau client
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((customer) => (
            <Link key={customer.id} href={`/customers/${customer.id}`} className="group">
              <Card className="flex items-center gap-4 transition-all group-hover:border-brand-200 group-hover:shadow-md">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                  {initials(customer.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{customer.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                    {customer.phone ? (
                      <>
                        <Phone className="h-3 w-3" /> {customer.phone}
                      </>
                    ) : (
                      'Pas de téléphone'
                    )}
                    {customer.address ? ` · ${customer.address}` : ''}
                  </p>
                </div>
                {customer.creditBalance > 0 ? (
                  <div className="shrink-0 text-right">
                    <Badge tone="warning">Crédit</Badge>
                    <p className="mt-1 text-sm font-semibold text-amber-800">{formatAr(customer.creditBalance)}</p>
                  </div>
                ) : (
                  <Badge tone="success">À jour</Badge>
                )}
              </Card>
            </Link>
          ))}
        </div>
      )}

      <CustomerFormModal open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}

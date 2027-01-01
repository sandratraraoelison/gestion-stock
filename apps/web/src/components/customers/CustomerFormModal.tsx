'use client';

import { FormEvent, useEffect, useState } from 'react';
import { CustomerDto } from '@gestion/shared';
import { useT } from '@/lib/i18n';
import { createCustomerLocal, updateCustomerLocal } from '@/lib/offline/repository';
import { scheduleSync } from '@/lib/offline/sync';
import { Alert } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

export function CustomerFormModal({ open, onClose, customer }: { open: boolean; onClose: () => void; customer?: CustomerDto | null }) {
  const editing = Boolean(customer);
  const t = useT();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(customer?.name ?? '');
    setPhone(customer?.phone ?? '');
    setAddress(customer?.address ?? '');
  }, [open, customer]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const input = { name, phone: phone || null, address: address || null };
      if (customer) await updateCustomerLocal(customer.id, input);
      else await createCustomerLocal(input);
      scheduleSync();
      toast.success(customer ? t('Client modifié.') : t('Client ajouté.'));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? t('Modifier le client') : t('Nouveau client')} size="sm">
      <form id="customer-form" onSubmit={onSubmit} className="space-y-4">
        <Input label={t('Nom du client')} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('Ex. Hanitra Rasoa')} required autoFocus />
        <Input label={t('Téléphone')} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={t('Ex. 034 12 345 67')} inputMode="tel" />
        <Input label={t('Adresse / quartier')} value={address} onChange={(event) => setAddress(event.target.value)} placeholder={t('Ex. Analakely')} />
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          {t('Annuler')}
        </Button>
        <Button type="submit" form="customer-form" loading={saving}>
          {editing ? t('Enregistrer') : t('Créer le client')}
        </Button>
      </div>
    </Modal>
  );
}

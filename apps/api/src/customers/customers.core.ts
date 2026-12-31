import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Customer, Prisma } from '@prisma/client';
import { DomainError } from '../common/errors';

type Tx = Prisma.TransactionClient;

export interface CreateCustomerInput {
  id?: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  createdAt?: string | Date;
}

export interface UpdateCustomerInput {
  id: string;
  name: string;
  phone?: string | null;
  address?: string | null;
}

function cleanText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Injectable()
export class CustomersCore {
  async create(tx: Tx, shopId: string, input: CreateCustomerInput): Promise<Customer> {
    if (!input.name?.trim()) throw new DomainError(400, 'invalid_customer', 'Le nom du client est obligatoire.');
    const now = new Date();
    const createdAt = input.createdAt ? new Date(input.createdAt) : now;
    if (Number.isNaN(createdAt.getTime())) throw new DomainError(400, 'invalid_date', 'Date invalide.');
    return tx.customer.create({
      data: {
        id: input.id ?? randomUUID(),
        shopId,
        name: input.name.trim(),
        phone: cleanText(input.phone),
        address: cleanText(input.address),
        creditBalance: 0,
        createdAt,
        updatedAt: now,
      },
    });
  }

  async update(tx: Tx, shopId: string, input: UpdateCustomerInput): Promise<Customer> {
    if (!input.name?.trim()) throw new DomainError(400, 'invalid_customer', 'Le nom du client est obligatoire.');
    const existing = await tx.customer.findFirst({ where: { id: input.id, shopId } });
    if (!existing) throw new DomainError(404, 'customer_not_found', 'Client introuvable.');
    return tx.customer.update({
      where: { id: existing.id },
      data: {
        name: input.name.trim(),
        phone: cleanText(input.phone),
        address: cleanText(input.address),
        updatedAt: new Date(),
      },
    });
  }
}

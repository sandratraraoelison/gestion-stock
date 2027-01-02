import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PaymentMethod } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { InventoryCore } from '../inventory/inventory.core';
import { PrismaService } from '../prisma/prisma.service';
import { SalesCore } from '../sales/sales.core';

interface DemoProduct {
  name: string;
  sku: string;
  category: string;
  unit: string;
  price: number;
  costPrice: number;
  stockQty: number;
  lowStockThreshold: number;
}

const DEMO_PRODUCTS: DemoProduct[] = [
  { name: 'Riz Makalioka 5 kg', sku: 'RIZ-5K', category: 'Épicerie', unit: 'sac', price: 18500, costPrice: 15000, stockQty: 60, lowStockThreshold: 10 },
  { name: 'Riz ordinaire 1 kg', sku: 'RIZ-1K', category: 'Épicerie', unit: 'sac', price: 3200, costPrice: 2700, stockQty: 120, lowStockThreshold: 20 },
  { name: 'Huile végétale 1 L', sku: 'HUI-1L', category: 'Épicerie', unit: 'bouteille', price: 9500, costPrice: 8200, stockQty: 48, lowStockThreshold: 10 },
  { name: 'Sucre blanc 1 kg', sku: 'SUC-1K', category: 'Épicerie', unit: 'paquet', price: 4800, costPrice: 4100, stockQty: 35, lowStockThreshold: 8 },
  { name: 'Lait concentré sucré', sku: 'LAI-CON', category: 'Épicerie', unit: 'boîte', price: 6500, costPrice: 5600, stockQty: 24, lowStockThreshold: 6 },
  { name: 'Café moulu 250 g', sku: 'CAF-250', category: 'Boissons', unit: 'paquet', price: 7200, costPrice: 6000, stockQty: 4, lowStockThreshold: 5 },
  { name: 'Thé noir 100 g', sku: 'THE-100', category: 'Boissons', unit: 'boîte', price: 4500, costPrice: 3800, stockQty: 15, lowStockThreshold: 5 },
  { name: 'Savon de ménage', sku: 'SAV-MEN', category: 'Hygiène', unit: 'pièce', price: 2500, costPrice: 1900, stockQty: 60, lowStockThreshold: 12 },
  { name: 'Savon de toilette', sku: 'SAV-TOI', category: 'Hygiène', unit: 'pièce', price: 3500, costPrice: 2700, stockQty: 40, lowStockThreshold: 8 },
  { name: 'Dentifrice 100 ml', sku: 'DEN-100', category: 'Hygiène', unit: 'tube', price: 5500, costPrice: 4400, stockQty: 2, lowStockThreshold: 4 },
  { name: 'Eau minérale 1,5 L', sku: 'EAU-15', category: 'Boissons', unit: 'bouteille', price: 2800, costPrice: 2200, stockQty: 72, lowStockThreshold: 15 },
  { name: 'Sodas 1,5 L', sku: 'SOD-15', category: 'Boissons', unit: 'bouteille', price: 5200, costPrice: 4300, stockQty: 30, lowStockThreshold: 6 },
  { name: 'Biscuits 150 g', sku: 'BIS-150', category: 'Épicerie', unit: 'paquet', price: 3000, costPrice: 2300, stockQty: 26, lowStockThreshold: 6 },
  { name: 'Cahier 200 pages', sku: 'CAH-200', category: 'Scolaire', unit: 'pièce', price: 4200, costPrice: 3300, stockQty: 45, lowStockThreshold: 10 },
  { name: 'Stylo bille bleu', sku: 'STY-BLE', category: 'Scolaire', unit: 'pièce', price: 1500, costPrice: 1000, stockQty: 80, lowStockThreshold: 15 },
  { name: 'Piles AA (la paire)', sku: 'PIL-AA', category: 'Maison', unit: 'paire', price: 4500, costPrice: 3500, stockQty: 3, lowStockThreshold: 4 },
  { name: 'Sel fin 1 kg', sku: 'SEL-1K', category: 'Épicerie', unit: 'paquet', price: 1800, costPrice: 1300, stockQty: 50, lowStockThreshold: 10 },
  { name: 'Spaghetti 500 g', sku: 'SPA-500', category: 'Épicerie', unit: 'paquet', price: 3800, costPrice: 3100, stockQty: 22, lowStockThreshold: 5 },
];

export const DEMO_SHOP_NAME = 'Boutique Duka — Démo';
const DEMO_CUSTOMERS = [
  { name: 'Hanitra Rasoa', phone: '034 12 345 67', address: 'Analakely' },
  { name: 'Jean-Marc Rakoto', phone: '032 45 678 90', address: 'Ambohipo' },
  { name: 'Épicerie Tsiky', phone: '033 11 223 34', address: 'Mahamasina' },
];

const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'CASH', 'CASH', 'MOBILE_MONEY'];

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Remplit une boutique de démonstration isolée : produits, clients, historique
 * de ventes sur 7 jours, crédits et paiements partiels.
 */
@Injectable()
export class DemoSeeder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salesCore: SalesCore,
    private readonly inventory: InventoryCore,
  ) {}

  async seed(): Promise<{ shopId: string; user: { id: string; name: string; email: string; role: 'OWNER' | 'SELLER'; shopId: string; passwordHash: string; active: boolean; tokenVersion: number; emailVerifiedAt: Date | null; createdAt: Date }; shop: { id: string; name: string; createdAt: Date } }> {
    const suffix = randomUUID().slice(0, 8);
    const shop = await this.prisma.shop.create({ data: { name: DEMO_SHOP_NAME } });
    const passwordHash = await bcrypt.hash(randomUUID(), 10);
    const user = await this.prisma.user.create({
      data: {
        shopId: shop.id,
        name: 'Patron démo',
        email: `demo-${suffix}@duka.demo`,
        passwordHash,
        role: 'OWNER',
        // Adresse fictive : rien à confirmer.
        emailVerifiedAt: new Date(),
      },
    });

    // Produits + stock initial.
    const products: { id: string; name: string; price: number }[] = [];
    for (const product of DEMO_PRODUCTS) {
      const created = await this.prisma.$transaction((tx) =>
        this.inventory.createProduct(tx, shop.id, { ...product, createdAt: new Date(Date.now() - 30 * 86_400_000) }),
      );
      products.push({ id: created.id, name: created.name, price: created.price });
    }

    // Clients.
    const customers = [];
    for (const customer of DEMO_CUSTOMERS) {
      customers.push(
        await this.prisma.customer.create({
          data: {
            id: randomUUID(),
            shopId: shop.id,
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            createdAt: new Date(Date.now() - 25 * 86_400_000),
          },
        }),
      );
    }

    // Historique de ventes sur 7 jours.
    const now = new Date();
    for (let daysAgo = 6; daysAgo >= 0; daysAgo--) {
      const salesToday = daysAgo === 0 ? 3 : randInt(2, 4);
      for (let i = 0; i < salesToday; i++) {
        const lineCount = randInt(1, 3);
        const chosen = new Map<string, { productId: string; quantity: number; unitPrice: number }>();
        for (let j = 0; j < lineCount; j++) {
          const product = pick(products);
          if (chosen.has(product.id)) continue;
          chosen.set(product.id, {
            productId: product.id,
            quantity: randInt(1, 2),
            unitPrice: product.price,
          });
        }
        const items = Array.from(chosen.values());
        const total = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
        const scenario = Math.random();
        const customer = scenario < 0.45 ? pick(customers) : null;
        let paidAmount = total;
        if (customer && scenario >= 0.8) paidAmount = 0;
        else if (customer && scenario >= 0.65) paidAmount = Math.round(total * 0.5);

        const createdAt = new Date(now.getTime() - daysAgo * 86_400_000);
        createdAt.setUTCHours(randInt(6, 15), randInt(0, 59), 0, 0);
        if (createdAt.getTime() > now.getTime()) createdAt.setTime(now.getTime() - 60_000);

        try {
          await this.prisma.$transaction((tx) =>
            this.salesCore.createSale(tx, shop.id, user.id, {
              customerId: customer?.id ?? null,
              items,
              paidAmount,
              paymentMethod: pick(PAYMENT_METHODS),
              createdAt,
            }),
          );
        } catch {
          // Stock épuisé pour un produit de démo : on ignore cette vente.
        }
      }
    }

    // Quelques règlements partiels de crédits.
    const creditSales = await this.prisma.sale.findMany({
      where: { shopId: shop.id, status: { in: ['CREDIT', 'PARTIAL'] } },
      orderBy: { createdAt: 'asc' },
      take: 3,
    });
    for (const sale of creditSales) {
      const remaining = sale.total - sale.paidAmount;
      const amount = Math.max(1, Math.floor(remaining / 2));
      if (remaining - amount < 0) continue;
      try {
        await this.prisma.$transaction((tx) =>
          this.salesCore.addPayment(tx, shop.id, {
            saleId: sale.id,
            amount,
            method: 'CASH',
            createdAt: new Date(Math.min(now.getTime(), sale.createdAt.getTime() + 3_600_000)),
          }),
        );
      } catch {
        // Paiement de démo ignoré en cas d'incohérence.
      }
    }

    return { shopId: shop.id, user, shop };
  }
}

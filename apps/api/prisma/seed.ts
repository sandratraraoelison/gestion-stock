/**
 * Seed de développement : crée une boutique avec un patron, un vendeur,
 * quelques produits et un client. Le compte de démonstration complet
 * (historique de ventes) est créé par le bouton « Tester sans compte ».
 *
 *   npm run db:seed -w @gestion/api
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const email = 'patron@duka.mg';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('Seed déjà appliqué (patron@duka.mg existe).');
    return;
  }

  const passwordHash = await bcrypt.hash('demo1234', 10);
  const shop = await prisma.shop.create({
    data: {
      name: 'Boutique Duka',
      users: {
        create: [
          { name: 'Patron Duka', email, passwordHash, role: 'OWNER', emailVerifiedAt: new Date() },
          { name: 'Vendeur Duka', email: 'vendeur@duka.mg', passwordHash, role: 'SELLER', emailVerifiedAt: new Date() },
        ],
      },
    },
  });

  const products = [
    { sku: 'RIZ-5K', name: 'Riz Makalioka 5 kg', category: 'Épicerie', unit: 'sac', price: 18500, costPrice: 15000, stockQty: 40, lowStockThreshold: 10 },
    { sku: 'HUI-1L', name: 'Huile végétale 1 L', category: 'Épicerie', unit: 'bouteille', price: 9500, costPrice: 8200, stockQty: 30, lowStockThreshold: 8 },
    { sku: 'SUC-1K', name: 'Sucre blanc 1 kg', category: 'Épicerie', unit: 'paquet', price: 4800, costPrice: 4100, stockQty: 25, lowStockThreshold: 5 },
    { sku: 'SAV-MEN', name: 'Savon de ménage', category: 'Hygiène', unit: 'pièce', price: 2500, costPrice: 1900, stockQty: 50, lowStockThreshold: 10 },
    { sku: 'EAU-15', name: 'Eau minérale 1,5 L', category: 'Boissons', unit: 'bouteille', price: 2800, costPrice: 2200, stockQty: 60, lowStockThreshold: 12 },
    { sku: 'CAH-200', name: 'Cahier 200 pages', category: 'Scolaire', unit: 'pièce', price: 4200, costPrice: 3300, stockQty: 30, lowStockThreshold: 6 },
  ];

  for (const product of products) {
    const created = await prisma.product.create({
      data: { id: crypto.randomUUID(), shopId: shop.id, ...product },
    });
    await prisma.stockMovement.create({
      data: {
        id: crypto.randomUUID(),
        shopId: shop.id,
        productId: created.id,
        type: 'IN',
        quantity: product.stockQty,
        reason: 'Stock initial',
      },
    });
  }

  await prisma.customer.create({
    data: {
      id: crypto.randomUUID(),
      shopId: shop.id,
      name: 'Hanitra Rasoa',
      phone: '034 12 345 67',
      address: 'Analakely',
    },
  });

  console.log('Seed terminé : patron@duka.mg / vendeur@duka.mg — mot de passe : demo1234');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

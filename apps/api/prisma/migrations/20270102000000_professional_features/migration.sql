-- Fonctions professionnelles : fournisseurs et achats, retours et annulations,
-- inventaire, valorisation du stock, mentions légales de la boutique, comptes.

-- Statut « Annulée » pour les ventes.
ALTER TYPE "SaleStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- Statut d'une session d'inventaire.
CREATE TYPE "InventoryStatus" AS ENUM ('OPEN', 'CLOSED');

-- Mentions légales de la boutique (facture PDF).
ALTER TABLE "Shop" ADD COLUMN "address" TEXT;
ALTER TABLE "Shop" ADD COLUMN "phone" TEXT;
ALTER TABLE "Shop" ADD COLUMN "nif" TEXT;
ALTER TABLE "Shop" ADD COLUMN "stat" TEXT;

-- Comptes : désactivation d'un vendeur et réinitialisation du mot de passe.
ALTER TABLE "User" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE "PasswordReset" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PasswordReset_userId_idx" ON "PasswordReset"("userId");
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ventes : annulation et retours.
ALTER TABLE "Sale" ADD COLUMN "returnedTotal" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Sale" ADD COLUMN "cancelReason" TEXT;
ALTER TABLE "Sale" ADD COLUMN "cancelledAt" TIMESTAMP(3);
ALTER TABLE "SaleItem" ADD COLUMN "costPrice" INTEGER;
ALTER TABLE "SaleItem" ADD COLUMN "returnedQty" INTEGER NOT NULL DEFAULT 0;

-- Fournisseurs.
CREATE TABLE "Supplier" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "address" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Supplier_shopId_idx" ON "Supplier"("shopId");
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Achats (bons de réception) et dettes fournisseurs.
CREATE TABLE "Purchase" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "total" INTEGER NOT NULL,
  "paidAmount" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Purchase_shopId_number_key" ON "Purchase"("shopId", "number");
CREATE INDEX "Purchase_shopId_createdAt_idx" ON "Purchase"("shopId", "createdAt");
CREATE INDEX "Purchase_shopId_updatedAt_idx" ON "Purchase"("shopId", "updatedAt");
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PurchaseItem" (
  "id" TEXT NOT NULL,
  "purchaseId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "unit" TEXT NOT NULL DEFAULT 'pièce',
  "quantity" INTEGER NOT NULL,
  "unitCost" INTEGER NOT NULL,
  "lineTotal" INTEGER NOT NULL,
  CONSTRAINT "PurchaseItem_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SupplierPayment" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "purchaseId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "method" "PaymentMethod" NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierPayment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SupplierPayment_shopId_createdAt_idx" ON "SupplierPayment"("shopId", "createdAt");
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Retours et avoirs.
CREATE TABLE "SaleReturn" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "saleId" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "total" INTEGER NOT NULL,
  "reason" TEXT,
  "restocked" BOOLEAN NOT NULL DEFAULT true,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SaleReturn_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SaleReturn_shopId_number_key" ON "SaleReturn"("shopId", "number");
CREATE INDEX "SaleReturn_shopId_saleId_idx" ON "SaleReturn"("shopId", "saleId");
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "SaleReturnItem" (
  "id" TEXT NOT NULL,
  "returnId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "unit" TEXT NOT NULL DEFAULT 'pièce',
  "quantity" INTEGER NOT NULL,
  "unitPrice" INTEGER NOT NULL,
  "lineTotal" INTEGER NOT NULL,
  CONSTRAINT "SaleReturnItem_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "SaleReturnItem" ADD CONSTRAINT "SaleReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "SaleReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Inventaire physique.
CREATE TABLE "InventorySession" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "status" "InventoryStatus" NOT NULL DEFAULT 'OPEN',
  "note" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "InventorySession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InventorySession_shopId_createdAt_idx" ON "InventorySession"("shopId", "createdAt");
ALTER TABLE "InventorySession" ADD CONSTRAINT "InventorySession_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventorySession" ADD CONSTRAINT "InventorySession_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "InventorySessionItem" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "unit" TEXT NOT NULL DEFAULT 'pièce',
  "expectedQty" INTEGER NOT NULL,
  "countedQty" INTEGER,
  CONSTRAINT "InventorySessionItem_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "InventorySessionItem" ADD CONSTRAINT "InventorySessionItem_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "InventorySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

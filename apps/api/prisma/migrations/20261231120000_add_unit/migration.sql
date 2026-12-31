-- Unité de mesure des produits (pièce, kg, litre, paquet…) et copie sur les lignes de vente.
ALTER TABLE "Product" ADD COLUMN "unit" TEXT NOT NULL DEFAULT 'pièce';
ALTER TABLE "SaleItem" ADD COLUMN "unit" TEXT NOT NULL DEFAULT 'pièce';

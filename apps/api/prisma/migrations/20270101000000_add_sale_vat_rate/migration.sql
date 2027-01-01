-- Taux de TVA figé sur chaque vente au moment de l'achat (NULL = TVA non activée).
ALTER TABLE "Sale" ADD COLUMN "vatRate" DOUBLE PRECISION;

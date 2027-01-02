export type Role = 'OWNER' | 'SELLER';

export type SaleStatus = 'PAID' | 'PARTIAL' | 'CREDIT' | 'CANCELLED';

export type PaymentMethod = 'CASH' | 'MOBILE_MONEY' | 'CARD';

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

export type SyncOperationType =
  | 'sale.create'
  | 'payment.create'
  | 'product.create'
  | 'product.update'
  | 'product.delete'
  | 'stock.adjust'
  | 'customer.create'
  | 'customer.update';

export type SyncResultStatus = 'applied' | 'duplicate' | 'conflict' | 'rejected';

export interface SyncConflictDetail {
  code: string;
  message: string;
  /** État du serveur au moment du conflit (ex. produit pour un conflit de version). */
  serverValue?: unknown;
  /** Données complémentaires (ex. stock disponible). */
  data?: Record<string, unknown>;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  shopName: string;
  /** Point de vente actif de la session. */
  shopId?: string;
  /** Points de vente accessibles (le principal d'abord). */
  shopIds?: string[];
  active?: boolean;
  /** Adresse e-mail confirmée par un lien envoyé par e-mail. */
  emailVerified?: boolean;
  /** Vrai quand le serveur peut envoyer des e-mails (vérification possible). */
  verificationEnabled?: boolean;
}

export interface AuthResponse {
  token: string;
  user: UserDto;
}

export interface ShopDto {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  nif: string | null;
  stat: string | null;
}

/** Point de vente (boutique) accessible par le compte connecté. */
export interface ShopPointDto {
  id: string;
  name: string;
  address: string | null;
  /** Point de vente principal du compte (celui de l'utilisateur). */
  isHome: boolean;
}

export interface AuditLogDto {
  id: string;
  userId: string | null;
  userName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface ProductImportRow {
  name: string;
  sku: string;
  category?: string | null;
  unit?: string | null;
  price: number;
  costPrice?: number | null;
  stockQty?: number;
  lowStockThreshold?: number;
}

export interface ProductImportResultDto {
  created: number;
  skipped: string[];
  errors: { line: number; message: string }[];
}

export interface ProductDto {
  id: string;
  name: string;
  sku: string;
  category: string | null;
  /** Unité de mesure du produit (pièce, kg, litre, paquet…). */
  unit: string;
  price: number;
  costPrice: number | null;
  stockQty: number;
  lowStockThreshold: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CustomerDto {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  creditBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaleItemDto {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Prix d'achat du produit au moment de la vente (pour la marge). */
  costPrice?: number | null;
  /** Quantité déjà retournée (avoir). */
  returnedQty?: number;
}

export interface PaymentDto {
  id: string;
  saleId: string;
  customerId: string | null;
  amount: number;
  method: PaymentMethod;
  createdAt: string;
}

export interface SaleReturnItemDto {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface SaleReturnDto {
  id: string;
  number: string;
  saleId: string;
  total: number;
  reason: string | null;
  restocked: boolean;
  createdAt: string;
  items: SaleReturnItemDto[];
}

export interface SaleDto {
  id: string;
  number: string;
  customerId: string | null;
  customerName: string | null;
  userId: string;
  sellerName: string | null;
  total: number;
  paidAmount: number;
  status: SaleStatus;
  note: string | null;
  /** Taux de TVA en pourcentage figé à la vente (null ou absent = pas de TVA). */
  vatRate?: number | null;
  /** Montant déjà retourné (avoirs). */
  returnedTotal?: number;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  returns?: SaleReturnDto[];
  createdAt: string;
  updatedAt: string;
  items: SaleItemDto[];
  payments: PaymentDto[];
}

export interface StockMovementDto {
  id: string;
  productId: string;
  productName?: string | null;
  type: MovementType;
  quantity: number;
  reason: string | null;
  reference: string | null;
  createdAt: string;
}

export interface SupplierDto {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  note: string | null;
  /** Reste à payer au fournisseur (dette). */
  debt: number;
  purchasesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItemDto {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface SupplierPaymentDto {
  id: string;
  purchaseId: string;
  supplierId: string;
  amount: number;
  method: PaymentMethod;
  note: string | null;
  createdAt: string;
}

export interface PurchaseDto {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  total: number;
  paidAmount: number;
  remaining: number;
  note: string | null;
  createdAt: string;
  items: PurchaseItemDto[];
  payments: SupplierPaymentDto[];
}

export type InventoryStatus = 'OPEN' | 'CLOSED';

export interface InventorySessionItemDto {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  expectedQty: number;
  countedQty: number | null;
  /** Écart (compté - théorique), null si non compté. */
  gap: number | null;
}

export interface InventorySessionDto {
  id: string;
  status: InventoryStatus;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
  closedAt: string | null;
  items: InventorySessionItemDto[];
}

export interface DailyPoint {
  date: string;
  total: number;
  count: number;
}

export interface DashboardSummary {
  todaySalesTotal: number;
  todaySalesCount: number;
  todayCollected: number;
  /** Panier moyen des ventes du jour. */
  todayAverageBasket?: number;
  /** Reste à crédit des ventes du jour. */
  todayCredit?: number;
  /** Total des ventes des 7 jours précédant la période affichée. */
  previousWeekTotal?: number;
  totalCredit: number;
  productsCount: number;
  customersCount: number;
  lowStock: ProductDto[];
  recentSales: SaleDto[];
  topProducts: { productId: string; productName: string; quantity: number; revenue: number }[];
  daily: DailyPoint[];
}

export interface PeriodReportDto {
  from: string;
  to: string;
  salesCount: number;
  /** Chiffre d'affaires net des retours. */
  revenue: number;
  /** Coût d'achat des articles vendus (hors retours). */
  cost: number;
  profit: number;
  marginRate: number;
  returnsTotal: number;
  collected: number;
  credit: number;
  daily: { date: string; revenue: number; profit: number; count: number }[];
  topProducts: { productId: string; productName: string; quantity: number; revenue: number; profit: number }[];
  byPaymentMethod: Record<PaymentMethod, number>;
  bySeller: { name: string; count: number; revenue: number }[];
}

export interface StockValuationItemDto {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  stockQty: number;
  costPrice: number | null;
  value: number;
  lowStock: boolean;
}

export interface StockValuationDto {
  totalValue: number;
  totalUnits: number;
  productsCount: number;
  missingCostCount: number;
  lowStockCount: number;
  items: StockValuationItemDto[];
}

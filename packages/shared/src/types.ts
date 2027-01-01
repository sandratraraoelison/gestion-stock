export type Role = 'OWNER' | 'SELLER';

export type SaleStatus = 'PAID' | 'PARTIAL' | 'CREDIT';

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
}

export interface AuthResponse {
  token: string;
  user: UserDto;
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
}

export interface PaymentDto {
  id: string;
  saleId: string;
  customerId: string | null;
  amount: number;
  method: PaymentMethod;
  createdAt: string;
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

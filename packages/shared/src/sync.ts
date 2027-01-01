import {
  CustomerDto,
  PaymentMethod,
  ProductDto,
  SaleDto,
  SaleItemDto,
  SyncConflictDetail,
  SyncOperationType,
  SyncResultStatus,
} from './types';

export interface SaleCreatePayload {
  sale: {
    id: string;
    customerId: string | null;
    items: SaleItemDto[];
    paidAmount: number;
    paymentMethod: PaymentMethod;
    note: string | null;
    vatRate?: number | null;
    createdAt: string;
  };
}

export interface PaymentCreatePayload {
  payment: {
    id: string;
    saleId: string;
    amount: number;
    method: PaymentMethod;
    createdAt: string;
  };
}

export interface ProductCreatePayload {
  product: {
    id: string;
    name: string;
    sku: string;
    category: string | null;
    unit: string;
    price: number;
    costPrice: number | null;
    stockQty: number;
    lowStockThreshold: number;
    createdAt: string;
  };
}

export type ProductUpdatableFields = Pick<
  ProductDto,
  'name' | 'sku' | 'category' | 'unit' | 'price' | 'costPrice' | 'lowStockThreshold'
>;

export interface ProductUpdatePayload {
  productId: string;
  baseVersion: number;
  changes: Partial<ProductUpdatableFields>;
}

export interface ProductDeletePayload {
  productId: string;
}

export interface StockAdjustPayload {
  movement: {
    id: string;
    productId: string;
    delta: number;
    reason: string | null;
    createdAt: string;
  };
}

export interface CustomerCreatePayload {
  customer: {
    id: string;
    name: string;
    phone: string | null;
    address: string | null;
    createdAt: string;
  };
}

export interface CustomerUpdatePayload {
  customer: {
    id: string;
    name: string;
    phone: string | null;
    address: string | null;
  };
}

export type SyncOperation = { id: string; createdAt: string } & (
  | { type: 'sale.create'; payload: SaleCreatePayload }
  | { type: 'payment.create'; payload: PaymentCreatePayload }
  | { type: 'product.create'; payload: ProductCreatePayload }
  | { type: 'product.update'; payload: ProductUpdatePayload }
  | { type: 'product.delete'; payload: ProductDeletePayload }
  | { type: 'stock.adjust'; payload: StockAdjustPayload }
  | { type: 'customer.create'; payload: CustomerCreatePayload }
  | { type: 'customer.update'; payload: CustomerUpdatePayload }
);

export interface SyncResult {
  operationId: string;
  type: SyncOperationType;
  status: SyncResultStatus;
  error?: SyncConflictDetail;
}

export interface ChangesPayload {
  serverTime: string;
  products: ProductDto[];
  customers: CustomerDto[];
  sales: SaleDto[];
}

export interface SyncRequest {
  since: string | null;
  operations: SyncOperation[];
}

export interface SyncResponse {
  results: SyncResult[];
  changes: ChangesPayload;
}

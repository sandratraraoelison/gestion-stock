import type {
  Customer,
  Payment,
  Product,
  Sale,
  SaleItem,
  SaleReturn,
  SaleReturnItem,
  StockMovement,
  User,
} from '@prisma/client';
import {
  CustomerDto,
  PaymentDto,
  ProductDto,
  SaleDto,
  SaleItemDto,
  SaleReturnDto,
  SaleReturnItemDto,
  StockMovementDto,
} from '@gestion/shared';

type DateLike = Date | string;

function iso(value: DateLike): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function productToDto(product: Product): ProductDto {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    category: product.category,
    unit: product.unit,
    price: product.price,
    costPrice: product.costPrice,
    stockQty: product.stockQty,
    lowStockThreshold: product.lowStockThreshold,
    version: product.version,
    createdAt: iso(product.createdAt),
    updatedAt: iso(product.updatedAt),
    deletedAt: product.deletedAt ? iso(product.deletedAt) : null,
  };
}

export function customerToDto(customer: Customer): CustomerDto {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    address: customer.address,
    creditBalance: customer.creditBalance,
    createdAt: iso(customer.createdAt),
    updatedAt: iso(customer.updatedAt),
  };
}

export function saleItemToDto(item: SaleItem): SaleItemDto {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
    costPrice: item.costPrice ?? null,
    returnedQty: item.returnedQty ?? 0,
  };
}

export function paymentToDto(payment: Payment): PaymentDto {
  return {
    id: payment.id,
    saleId: payment.saleId,
    customerId: payment.customerId,
    amount: payment.amount,
    method: payment.method,
    createdAt: iso(payment.createdAt),
  };
}

export function returnItemToDto(item: SaleReturnItem): SaleReturnItemDto {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
  };
}

export function returnToDto(ret: SaleReturn & { items: SaleReturnItem[] }): SaleReturnDto {
  return {
    id: ret.id,
    number: ret.number,
    saleId: ret.saleId,
    total: ret.total,
    reason: ret.reason,
    restocked: ret.restocked,
    createdAt: iso(ret.createdAt),
    items: ret.items.map(returnItemToDto),
  };
}

export type SaleWithRelations = Sale & {
  items: SaleItem[];
  payments: Payment[];
  customer: Customer | null;
  user?: Pick<User, 'name'> | null;
  returns?: (SaleReturn & { items: SaleReturnItem[] })[];
};

export function saleToDto(sale: SaleWithRelations): SaleDto {
  return {
    id: sale.id,
    number: sale.number,
    customerId: sale.customerId,
    customerName: sale.customer?.name ?? null,
    userId: sale.userId,
    sellerName: sale.user?.name ?? null,
    total: sale.total,
    paidAmount: sale.paidAmount,
    status: sale.status,
    note: sale.note,
    vatRate: sale.vatRate ?? null,
    returnedTotal: sale.returnedTotal ?? 0,
    cancelReason: sale.cancelReason ?? null,
    cancelledAt: sale.cancelledAt ? iso(sale.cancelledAt) : null,
    returns: (sale.returns ?? []).map(returnToDto),
    createdAt: iso(sale.createdAt),
    updatedAt: iso(sale.updatedAt),
    items: sale.items.map(saleItemToDto),
    payments: sale.payments.map(paymentToDto),
  };
}

export function movementToDto(movement: StockMovement & { product?: Pick<Product, 'name'> | null }): StockMovementDto {
  return {
    id: movement.id,
    productId: movement.productId,
    productName: movement.product?.name ?? null,
    type: movement.type,
    quantity: movement.quantity,
    reason: movement.reason,
    reference: movement.reference,
    createdAt: iso(movement.createdAt),
  };
}

export const saleInclude = {
  items: { orderBy: { productName: 'asc' as const } },
  payments: { orderBy: { createdAt: 'asc' as const } },
  customer: true,
  user: { select: { name: true } },
  returns: { include: { items: true }, orderBy: { createdAt: 'asc' as const } },
} as const;

import {
  AuditLogDto,
  AuthResponse,
  InventorySessionDto,
  PeriodReportDto,
  ProductImportResultDto,
  PurchaseDto,
  SaleDto,
  ShopDto,
  ShopPointDto,
  StockValuationDto,
  SupplierDto,
  SyncRequest,
  SyncResponse,
  UserDto,
} from '@gestion/shared';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const STORAGE_KEY = 'duka.auth';
// L'API gratuite (Render) peut mettre 30 à 60 s à se réveiller après une période d'inactivité.
const REQUEST_TIMEOUT_MS = 45_000;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly body?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let currentToken: string | null = null;

export function setApiToken(token: string | null): void {
  currentToken = token;
}

export function getApiToken(): string | null {
  return currentToken;
}

/**
 * Profil utilisateur gardé sur l'appareil (pour l'affichage hors ligne).
 * Le jeton n'est plus écrit dans le navigateur : la session vit dans un cookie
 * httpOnly posé par l'API, illisible par le JavaScript de la page.
 */
export function loadStoredUser(): UserDto | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: UserDto; token?: string };
    if (!parsed?.user) return null;
    // Ancien format : le jeton est retiré du stockage local.
    if (parsed.token) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ user: parsed.user }));
    return parsed.user;
  } catch {
    return null;
  }
}

/** Garde le profil utilisateur sur l'appareil, sans toucher au jeton en mémoire. */
export function storeUser(user: UserDto): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ user }));
}

/**
 * Enregistre la session : profil en stockage local, jeton en mémoire seulement.
 * Le jeton sert de repli (en-tête Authorization) pour les navigateurs qui
 * bloquent le cookie de session entre deux domaines.
 */
export function storeAuth(auth: AuthResponse): void {
  storeUser(auth.user);
  setApiToken(auth.token ?? null);
}

export function clearStoredAuth(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
  setApiToken(null);
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, signal } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && currentToken) headers.Authorization = `Bearer ${currentToken}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
      // Envoie le cookie de session httpOnly posé par l'API.
      credentials: 'include',
    });
  } catch {
    if (signal?.aborted) throw new ApiError(0, 'aborted', 'Requête annulée.');
    throw new ApiError(
      0,
      'network_error',
      'Serveur injoignable ou en cours de réveil. Vos données restent sur cet appareil : réessayez dans quelques secondes.',
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onExternalAbort);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const raw = payload.message;
    const rawText = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.filter((item) => typeof item === 'string').join(' ') : '';
    const message = cleanErrorMessage(response.status, rawText);
    const code = typeof payload.code === 'string' ? payload.code : `http_${response.status}`;
    if (response.status === 401 && auth && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('duka:unauthorized'));
    }
    throw new ApiError(response.status, code, message, payload);
  }
  // Réponse 200 sans JSON (page d'erreur d'un intermédiaire, service worker…) : message clair.
  if (text && data === null) {
    throw new ApiError(response.status, 'invalid_response', 'Réponse illisible du serveur. Réessayez dans un instant.');
  }
  return data as T;
}

/** Message d'erreur lisible : jamais de message technique brut (HTML, « Internal server error »…). */
export function cleanErrorMessage(status: number, raw: string): string {
  const message = raw.trim();
  if (
    message &&
    !/^(internal server error|bad gateway|service unavailable|gateway timeout|not found|forbidden|unauthorized)$/i.test(message) &&
    message.length <= 300 &&
    !message.startsWith('<!')
  ) {
    return message;
  }
  if (status === 0) return 'Serveur injoignable. Vérifiez votre connexion puis réessayez.';
  if (status === 400) return 'Les informations envoyées sont incorrectes. Vérifiez les champs puis réessayez.';
  if (status === 401) return 'Session expirée ou identifiants incorrects. Reconnectez-vous.';
  if (status === 403) return 'Vous n’avez pas le droit de faire cette action.';
  if (status === 404) return 'Élément introuvable. Il a peut-être été supprimé.';
  if (status === 409) return 'Conflit : les données ont changé entre-temps. Rechargez la page puis réessayez.';
  if (status === 413) return 'Fichier trop volumineux pour le serveur.';
  if (status === 429) return 'Trop de tentatives. Patientez un instant puis réessayez.';
  if (status === 502 || status === 503 || status === 504) {
    return 'Le serveur est momentanément indisponible. Vos données restent sur cet appareil : réessayez dans quelques secondes.';
  }
  if (status >= 500) return `Le serveur a rencontré un problème (erreur ${status}). Réessayez dans un instant.`;
  return `Une erreur est survenue (erreur ${status}). Réessayez.`;
}

/** Texte d'erreur prêt à afficher, quel que soit l'objet reçu. */
export function errorMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
  if (error instanceof ApiError) return cleanErrorMessage(error.status, error.message);
  if (error instanceof Error && error.message) return cleanErrorMessage(500, error.message);
  return fallback;
}

export const authApi = {
  login: (email: string, password: string) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', auth: false, body: { email, password } }),
  register: (input: { name: string; email: string; password: string; shopName: string }) =>
    apiFetch<AuthResponse>('/auth/register', { method: 'POST', auth: false, body: input }),
  demo: () => apiFetch<AuthResponse>('/auth/demo', { method: 'POST', auth: false }),
  me: () => apiFetch<AuthResponse['user']>('/auth/me'),
  forgotPassword: (email: string) =>
    apiFetch<{ emailConfigured: boolean }>('/auth/forgot-password', { method: 'POST', auth: false, body: { email } }),
  resetPassword: (token: string, password: string) =>
    apiFetch<{ ok: true }>('/auth/reset-password', { method: 'POST', auth: false, body: { token, password } }),
  logout: () => apiFetch<{ ok: true }>('/auth/logout', { method: 'POST', auth: false }),
  verifyEmail: (token: string) =>
    apiFetch<{ ok: true }>('/auth/verify-email', { method: 'POST', auth: false, body: { token } }),
  resendVerification: () => apiFetch<{ sent: boolean }>('/auth/resend-verification', { method: 'POST' }),
  changePassword: async (currentPassword: string, newPassword: string) => {
    const auth = await apiFetch<AuthResponse>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    // Toutes les autres sessions sont révoquées : on garde la nouvelle session renvoyée.
    storeAuth(auth);
    return { ok: true as const };
  },
  users: () => apiFetch<UserDto[]>('/auth/users'),
  createSeller: (input: { name: string; email: string; password: string }) =>
    apiFetch<UserDto>('/auth/users', { method: 'POST', body: input }),
  setUserActive: (id: string, active: boolean) =>
    apiFetch<UserDto>(`/auth/users/${id}`, { method: 'PATCH', body: { active } }),
  setUserShops: (id: string, shopIds: string[]) =>
    apiFetch<UserDto>(`/auth/users/${id}/shops`, { method: 'PUT', body: { shopIds } }),
  resetUserPassword: (id: string, password: string) =>
    apiFetch<UserDto>(`/auth/users/${id}/reset-password`, { method: 'POST', body: { password } }),
  points: () => apiFetch<ShopPointDto[]>('/auth/points'),
  createPoint: (input: { name: string; address?: string | null }) =>
    apiFetch<ShopPointDto>('/auth/points', { method: 'POST', body: input }),
  switchShop: (shopId: string) =>
    apiFetch<AuthResponse>('/auth/switch-shop', { method: 'POST', body: { shopId } }),
};

export const productsApi = {
  importRows: (rows: {
    name: string;
    sku: string;
    category?: string | null;
    unit?: string | null;
    price: number;
    costPrice?: number | null;
    stockQty?: number;
    lowStockThreshold?: number;
  }[]) => apiFetch<ProductImportResultDto>('/products/import', { method: 'POST', body: { rows } }),
};

export const auditApi = {
  list: (filters: { action?: string; search?: string; from?: string; to?: string } = {}) => {
    const params = new URLSearchParams();
    if (filters.action) params.set('action', filters.action);
    if (filters.search) params.set('search', filters.search);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    const query = params.toString();
    return apiFetch<AuditLogDto[]>(`/audit${query ? `?${query}` : ''}`);
  },
};

export const backupApi = {
  download: () => downloadFile('/backup', `sauvegarde-duka-${new Date().toISOString().slice(0, 10)}.json`, 'La sauvegarde n’a pas pu être générée.'),
  restore: (backup: unknown) =>
    apiFetch<Record<string, number>>('/backup/restore', { method: 'POST', body: { backup } }),
};

export const shopApi = {
  get: () => apiFetch<ShopDto>('/shop'),
  update: (input: Partial<Pick<ShopDto, 'name' | 'address' | 'phone' | 'nif' | 'stat'>>) =>
    apiFetch<ShopDto>('/shop', { method: 'PATCH', body: input }),
};

export const suppliersApi = {
  list: () => apiFetch<SupplierDto[]>('/suppliers'),
  create: (input: { name: string; phone?: string | null; address?: string | null; note?: string | null }) =>
    apiFetch<SupplierDto>('/suppliers', { method: 'POST', body: input }),
  update: (
    id: string,
    input: { name: string; phone?: string | null; address?: string | null; note?: string | null },
  ) => apiFetch<SupplierDto>(`/suppliers/${id}`, { method: 'PATCH', body: input }),
};

export const purchasesApi = {
  list: () => apiFetch<PurchaseDto[]>('/purchases'),
  create: (input: {
    supplierId: string;
    items: { productId: string; quantity: number; unitCost: number }[];
    paidAmount?: number;
    paymentMethod?: 'CASH' | 'MOBILE_MONEY' | 'CARD';
    note?: string;
  }) => apiFetch<PurchaseDto>('/purchases', { method: 'POST', body: input }),
  addPayment: (id: string, input: { amount: number; method: 'CASH' | 'MOBILE_MONEY' | 'CARD'; note?: string }) =>
    apiFetch<PurchaseDto>(`/purchases/${id}/payments`, { method: 'POST', body: input }),
};

export const inventoryApi = {
  list: () => apiFetch<InventorySessionDto[]>('/inventory-sessions'),
  create: (note?: string) => apiFetch<InventorySessionDto>('/inventory-sessions', { method: 'POST', body: { note } }),
  updateCounts: (id: string, items: { productId: string; countedQty: number | null }[]) =>
    apiFetch<InventorySessionDto>(`/inventory-sessions/${id}/items`, { method: 'PATCH', body: { items } }),
  close: (id: string) => apiFetch<InventorySessionDto>(`/inventory-sessions/${id}/close`, { method: 'POST' }),
  remove: (id: string) => apiFetch<{ ok: true }>(`/inventory-sessions/${id}`, { method: 'DELETE' }),
};

export const reportsApi = {
  period: (from: string, to: string, tzOffset: number) =>
    apiFetch<PeriodReportDto>(`/reports/period?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&tzOffset=${tzOffset}`),
  stock: () => apiFetch<StockValuationDto>('/reports/stock'),
  downloadSalesCsv: (from: string, to: string) =>
    downloadFile(
      `/reports/sales.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      `ventes-${from.slice(0, 10)}.csv`,
      'L’export CSV n’a pas pu être généré.',
    ),
};

export const salesApi = {
  cancel: (id: string, reason?: string) =>
    apiFetch<SaleDto>(`/sales/${id}/cancel`, { method: 'POST', body: { reason } }),
  createReturn: (id: string, input: { items: { saleItemId: string; quantity: number }[]; reason?: string; restock?: boolean }) =>
    apiFetch<SaleDto>(`/sales/${id}/returns`, { method: 'POST', body: input }),
  downloadCreditNote: (returnId: string, number: string) =>
    downloadFile(`/sales/returns/${returnId}/pdf`, `avoir-${number}.pdf`, 'L’avoir PDF n’a pas pu être généré.'),
};

export const syncApi = {
  push: (request: SyncRequest) => apiFetch<SyncResponse>('/sync', { method: 'POST', body: request }),
};

/** Télécharge un fichier protégé (PDF, CSV) depuis l'API. */
export async function downloadFile(path: string, filename: string, fallbackError: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (currentToken) headers.Authorization = `Bearer ${currentToken}`;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { headers, cache: 'no-store', credentials: 'include' });
  } catch {
    throw new ApiError(0, 'network_error', 'Impossible de joindre le serveur. Réessayez dans quelques secondes.');
  }
  if (!response.ok) {
    let detail = '';
    try {
      const parsed = JSON.parse(await response.text()) as { message?: unknown };
      detail = typeof parsed.message === 'string' ? parsed.message : Array.isArray(parsed.message) ? parsed.message.join(' ') : '';
    } catch {
      detail = '';
    }
    throw new ApiError(response.status, 'download_error', detail ? cleanErrorMessage(response.status, detail) : fallbackError);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Télécharge la facture PDF d'une vente (nécessite d'être en ligne et la vente synchronisée). */
export async function downloadInvoice(saleId: string, filename: string): Promise<void> {
  return downloadFile(`/sales/${saleId}/invoice`, filename, 'La facture n’a pas pu être générée.');
}

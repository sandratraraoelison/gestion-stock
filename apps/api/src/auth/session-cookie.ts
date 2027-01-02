import { Request, Response } from 'express';

/** Cookie de session : inaccessible au JavaScript de la page (protection contre le vol par XSS). */
export const SESSION_COOKIE = 'duka_session';
/** Durée alignée sur celle du jeton JWT (7 jours). */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isSecure(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
}

function baseOptions(req: Request) {
  const secure = isSecure(req);
  // Le front (Vercel) et l'API (Render) sont sur deux domaines : SameSite=None exige Secure.
  // En local (http://localhost), le cookie reste SameSite=Lax.
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api',
  };
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...baseOptions(req), maxAge: SESSION_TTL_MS });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE, baseOptions(req));
}

/** Lit la valeur d'un cookie dans l'en-tête `Cookie`. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

import { Role } from '@gestion/shared';

export interface AuthUser {
  userId: string;
  shopId: string;
  role: Role;
  name: string;
}

export interface JwtPayload {
  sub: string;
  shopId: string;
  role: Role;
  name: string;
  /** Version du jeton : un changement de mot de passe ou une désactivation la fait avancer. */
  tv?: number;
}

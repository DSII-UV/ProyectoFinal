import type { Request } from 'express';

export const ROLES = ['HUESPED', 'RECEPCIONISTA', 'ADMINISTRADOR'] as const;
export type Rol = (typeof ROLES)[number];

export interface JwtPayload {
  sub: number;
  email: string;
  role: Rol;
}

export type AuthenticatedRequest = Request & { user: JwtPayload };

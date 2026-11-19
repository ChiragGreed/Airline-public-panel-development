import type { Identity } from '@calling-app/contracts';
/** A verified primary factor and server-owned email/assignments, never browser claims. */
export type PasswordPrincipal = Omit<Identity, 'expiresAt'> & { email: string };
export interface PasswordIdentityProvider {
  verifyPassword(email: string, password: string): Promise<PasswordPrincipal | null>;
}

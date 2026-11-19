import type { Identity } from '@calling-app/contracts';
/** Implement only against an approved identity contract; never trust browser claims. */
export interface IdentityAuthAdapter {
  authenticate(token: string): Promise<Identity>;
  revokeSession(sessionId: string): Promise<void>;
}

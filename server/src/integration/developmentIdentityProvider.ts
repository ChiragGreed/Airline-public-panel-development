import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { userRoleSchema } from '@calling-app/contracts';
import { verifyPassword } from '../utils/password.js';
import type { PasswordIdentityProvider, PasswordPrincipal } from './passwordIdentityProvider.js';

export const developmentUserSchema = z.strictObject({
  userId: z.uuid(), email: z.email().max(254).transform((email) => email.toLowerCase()),
  displayName: z.string().min(1).max(100), role: userRoleSchema,
  airlineUserId: z.string().min(1).max(100).optional(),
  authorizedReceiverIds: z.array(z.string().min(1).max(128)).max(100),
  assignedReceiverId: z.string().min(1).max(128).optional(),
  salt: z.string().regex(/^[a-f0-9]{32}$/),
  passwordHash: z.string().regex(/^[a-f0-9]{128}$/),
  disabled: z.boolean().default(false),
}).superRefine((user, context) => {
  if (user.role === 'RECEIVER' && (!user.assignedReceiverId || !user.authorizedReceiverIds.includes(user.assignedReceiverId))) {
    context.addIssue({ code: 'custom', message: 'Receiver requires an authorized receiver assignment' });
  }
});
export const developmentUsersSchema = z.array(developmentUserSchema).max(1000).superRefine((users, context) => {
  const airlineIds = users.flatMap((user) => user.airlineUserId ? [user.airlineUserId] : []);
  if (new Set(users.map((user) => user.email)).size !== users.length || new Set(users.map((user) => user.userId)).size !== users.length || new Set(airlineIds).size !== airlineIds.length) {
    context.addIssue({ code: 'custom', message: 'Duplicate identities are not allowed' });
  }
});
export type DevelopmentUser = z.infer<typeof developmentUserSchema>;

export class DevelopmentIdentityProvider implements PasswordIdentityProvider {
  private users: DevelopmentUser[];
  private readonly dummySalt = randomBytes(16).toString('hex');
  private activeVerifications = 0;
  constructor(users: DevelopmentUser[], nodeEnv: string) {
    if (nodeEnv === 'production') throw new Error('Development identity provider forbidden in production');
    this.users = developmentUsersSchema.parse(users);
  }
  static async fromFile(path: string, nodeEnv: string) {
    return new DevelopmentIdentityProvider(developmentUsersSchema.parse(JSON.parse(await readFile(path, 'utf8'))), nodeEnv);
  }
  replaceUsers(users: DevelopmentUser[]) { this.users = developmentUsersSchema.parse(users); }
  callerForAirlineUser(airlineUserId: string): PasswordPrincipal | null {
    const user = this.users.find((record) => record.airlineUserId === airlineUserId && record.role === 'CALLER' && !record.disabled);
    if (!user) return null;
    return { userId: user.userId, displayName: user.displayName, role: 'CALLER', authorizedReceiverIds: [...user.authorizedReceiverIds], email: user.email };
  }
  async verifyPassword(email: string, password: string): Promise<PasswordPrincipal | null> {
    if (this.activeVerifications >= 2) throw new Error('IDENTITY_CAPACITY');
    this.activeVerifications++;
    try {
      const original = this.users.find((record) => record.email === email.toLowerCase());
      const valid = await verifyPassword(password, original?.salt ?? this.dummySalt, original?.passwordHash ?? '0'.repeat(128));
      // Account administration can replace records while scrypt is running.
      const user = original && this.users.find((record) => record.userId === original.userId && record.email === original.email);
      if (!user || user.disabled || !valid || user.passwordHash !== original?.passwordHash || user.salt !== original?.salt) return null;
      const { userId, displayName, role, authorizedReceiverIds, assignedReceiverId } = user;
      return { userId, displayName, role, authorizedReceiverIds, email: user.email, ...(assignedReceiverId ? { assignedReceiverId } : {}) };
    } finally {
      this.activeVerifications--;
    }
  }
}


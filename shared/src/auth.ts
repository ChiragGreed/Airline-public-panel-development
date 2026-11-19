import { z } from 'zod';
import { userRoleSchema } from './index.js';
export const loginSchema = z.strictObject({
  email: z.email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});
export const challengeRequestSchema = z.strictObject({ challengeId: z.uuid() });
export const verifyOtpSchema = challengeRequestSchema.extend({ code: z.string().regex(/^\d{6}$/) });
export const authIdentitySchema = z.strictObject({
  userId: z.string(), displayName: z.string(), role: userRoleSchema,
  authorizedReceiverIds: z.array(z.string()), assignedReceiverId: z.string().optional(),
  expiresAt: z.number(),
});
export type AuthIdentity = z.infer<typeof authIdentitySchema>;
export const loginChallengeSchema = z.strictObject({
  challengeId: z.uuid(), maskedEmail: z.string(), expiresAt: z.number(), resendAfter: z.number(),
  developmentCode: z.string().regex(/^\d{6}$/).optional(),
});
export type LoginChallenge = z.infer<typeof loginChallengeSchema>;
export const authStatusSchema = z.strictObject({
  enabled: z.boolean(),
  emailDelivery: z.enum(['database', 'mailtrap', 'smtp', 'unconfigured']),
  airlineEnabled: z.boolean().optional(),
  staffEnabled: z.boolean().optional(),
});

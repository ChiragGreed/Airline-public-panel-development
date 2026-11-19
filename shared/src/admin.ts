import { z } from 'zod';
import { requestSchema, userRoleSchema } from './index.js';
const name = z.string().trim().min(1).max(100);
export const locationSchema = z.strictObject({ locationId: z.uuid(), name, address: z.string().trim().max(250) });
export const deskSchema = z.strictObject({ receiverEndpointId: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/), locationId: z.uuid(), name });
export const locationInputSchema = requestSchema.extend({ name, address: z.string().trim().max(250).default('') });
export const deskInputSchema = requestSchema.extend(deskSchema.shape);
export const userInputSchema = requestSchema.extend({
  email: z.email().max(254).transform((value) => value.toLowerCase()), displayName: name,
  password: z.string().min(12).max(128), role: z.enum(['CALLER', 'RECEIVER']),
  airlineUserId: z.string().trim().min(1).max(100).optional(),
  authorizedReceiverIds: z.array(deskSchema.shape.receiverEndpointId).min(1).max(100),
  assignedReceiverId: deskSchema.shape.receiverEndpointId.optional(),
}).superRefine((value, context) => {
  if (new Set(value.authorizedReceiverIds).size !== value.authorizedReceiverIds.length ||
    (value.role === 'CALLER' && value.assignedReceiverId !== undefined) ||
    (value.role === 'RECEIVER' && (!value.assignedReceiverId || value.authorizedReceiverIds.length !== 1 || value.authorizedReceiverIds[0] !== value.assignedReceiverId)) ||
    (value.role === 'RECEIVER' && value.airlineUserId !== undefined)) context.addIssue({ code: 'custom', message: 'Invalid receiver permissions' });
});
export const accountStatusSchema = requestSchema.extend({ disabled: z.boolean() });
export const accountSchema = z.strictObject({ userId: z.uuid(), email: z.email(), displayName: name, role: userRoleSchema, airlineUserId: z.string().optional(), authorizedReceiverIds: z.array(z.string()), assignedReceiverId: z.string().optional(), disabled: z.boolean() });
export const directorySchema = z.strictObject({ locations: z.array(locationSchema), desks: z.array(deskSchema), users: z.array(accountSchema) });
export type Directory = z.infer<typeof directorySchema>;
export type Location = z.infer<typeof locationSchema>;
export type Desk = z.infer<typeof deskSchema>;

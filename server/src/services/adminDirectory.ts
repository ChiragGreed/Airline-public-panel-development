import { readFile, writeFile, rename, mkdir, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { z } from 'zod';
import { locationSchema, deskSchema, type Directory, type Location, type Desk, type userInputSchema } from '@calling-app/contracts/admin';
import { developmentUsersSchema, type DevelopmentUser, type DevelopmentIdentityProvider } from '../integration/developmentIdentityProvider.js';
import { hashPassword } from '../utils/password.js';
import { AuthError } from './authError.js';
const storeSchema = z.strictObject({ locations: z.array(locationSchema).max(200), desks: z.array(deskSchema).max(1000) }).superRefine((store, ctx) => {
  if (new Set(store.locations.map((item) => item.locationId)).size !== store.locations.length || new Set(store.desks.map((item) => item.receiverEndpointId)).size !== store.desks.length || store.desks.some((item) => !store.locations.some((location) => location.locationId === item.locationId))) ctx.addIssue({ code: 'custom', message: 'Invalid directory relationships' });
});
async function save(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + '.' + randomUUID() + '.tmp';
  try { await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); await rename(temporary, path); }
  finally { await unlink(temporary).catch(() => {}); }
}
const publicUser = (user: DevelopmentUser) => { const { userId, email, displayName, role, airlineUserId, authorizedReceiverIds, assignedReceiverId, disabled } = user; return { userId, email, displayName, role, ...(airlineUserId ? { airlineUserId } : {}), authorizedReceiverIds: [...authorizedReceiverIds], ...(assignedReceiverId ? { assignedReceiverId } : {}), disabled }; };
export class AdminDirectory {
  private chain: Promise<unknown> = Promise.resolve();
  private pending = 0;
  private cache = new Map<string, { fingerprint: string; expiresAt: number; result: Promise<unknown> }>();
  private constructor(private file: string, private usersFile: string, private provider: DevelopmentIdentityProvider, private users: DevelopmentUser[], private store: z.infer<typeof storeSchema>) {}
  static async load(file: string, usersFile: string, provider: DevelopmentIdentityProvider, nodeEnv: string) {
    if (nodeEnv === 'production') throw new Error('Local account administration forbidden in production');
    const users = developmentUsersSchema.parse(JSON.parse(await readFile(usersFile, 'utf8')));
    let store: z.infer<typeof storeSchema>;
    try { store = storeSchema.parse(JSON.parse(await readFile(file, 'utf8'))); }
    catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw new Error('Invalid admin directory', { cause: error });
      const locationId = randomUUID();
      store = storeSchema.parse({ locations: [{ locationId, name: 'Default location', address: '' }], desks: [...new Set(users.flatMap((item) => item.authorizedReceiverIds))].map((receiverEndpointId, index) => ({ receiverEndpointId, locationId, name: 'Receiver desk ' + (index + 1) })) });
      await save(file, store);
    }
    return new AdminDirectory(file, usersFile, provider, users, store);
  }
  snapshot(): Directory { return { ...structuredClone(this.store), users: this.users.map(publicUser) }; }
  locationDesks(locationId: string): string[] {
    if (!this.store.locations.some(location => location.locationId === locationId)) throw new AuthError(404, 'LOCATION_NOT_FOUND', 'Location not found.');
    return this.store.desks.filter(desk => desk.locationId === locationId).map(desk => desk.receiverEndpointId);
  }
  locationForDesk(id: string) { return this.store.desks.find(desk => desk.receiverEndpointId === id)?.locationId; }
  routingLocations() { return structuredClone(this.store.locations); }
  labels(id: string) { const desk = this.store.desks.find((item) => item.receiverEndpointId === id); const location = desk && this.store.locations.find((item) => item.locationId === desk.locationId); return desk && location ? { deskName: desk.name, locationName: location.name } : {}; }
  execute<T>(actorId: string, requestId: string, operation: string, input: unknown, action: () => Promise<T>): Promise<T> {
    const now = Date.now(); for (const [id, entry] of this.cache) if (entry.expiresAt <= now) this.cache.delete(id);
    const key = actorId + ':' + requestId; const fingerprint = createHash('sha256').update(operation + JSON.stringify(input)).digest('hex');
    const existing = this.cache.get(key);
    if (existing) { if (existing.fingerprint !== fingerprint) throw new AuthError(409, 'REQUEST_ID_REUSED', 'Request ID was reused for different input.'); return existing.result as Promise<T>; }
    if (this.pending >= 10 || this.cache.size >= 1000) throw new AuthError(429, 'ADMIN_CAPACITY', 'Too many administration requests.');
    this.pending++;
    const result = this.chain.then(action); this.chain = result.catch(() => {});
    this.cache.set(key, { fingerprint, result, expiresAt: now + 60000 });
    void result.catch(() => { this.cache.delete(key); }).finally(() => { this.pending--; });
    return result;
  }
  async putLocation(input: { name: string; address: string }, id?: string) {
    if (id && !this.store.locations.some((item) => item.locationId === id)) throw new AuthError(404, 'NOT_FOUND', 'Location not found.');
    if (this.store.locations.some((item) => item.locationId !== id && item.name.toLowerCase() === input.name.toLowerCase())) throw new AuthError(409, 'DUPLICATE_LOCATION', 'A location with that name already exists.');
    const location: Location = { locationId: id ?? randomUUID(), ...input };
    const next = storeSchema.parse({ ...this.store, locations: id ? this.store.locations.map((item) => item.locationId === id ? location : item) : [...this.store.locations, location] });
    await save(this.file, next); this.store = next; return location;
  }
  async putDesk(desk: Desk, update = false) {
    if (!this.store.locations.some((item) => item.locationId === desk.locationId)) throw new AuthError(400, 'INVALID_LOCATION', 'Choose an existing location.');
    const exists = this.store.desks.some((item) => item.receiverEndpointId === desk.receiverEndpointId);
    if (exists !== update) throw new AuthError(exists ? 409 : 404, 'INVALID_DESK', exists ? 'Desk ID already exists.' : 'Desk not found.');
    const next = storeSchema.parse({ ...this.store, desks: update ? this.store.desks.map((item) => item.receiverEndpointId === desk.receiverEndpointId ? desk : item) : [...this.store.desks, desk] });
    await save(this.file, next); this.store = next; return desk;
  }
  async remove(kind: 'locations' | 'desks', id: string) {
    if (kind === 'locations' ? !this.store.locations.some((item) => item.locationId === id) : !this.store.desks.some((item) => item.receiverEndpointId === id)) throw new AuthError(404, 'NOT_FOUND', 'Item not found.');
    if (kind === 'locations' ? this.store.desks.some((item) => item.locationId === id) : this.users.some((item) => item.authorizedReceiverIds.includes(id) || item.assignedReceiverId === id)) throw new AuthError(409, 'ITEM_IN_USE', 'Remove its assignments before deleting this item.');
    const next = storeSchema.parse(kind === 'locations' ? { ...this.store, locations: this.store.locations.filter((item) => item.locationId !== id) } : { ...this.store, desks: this.store.desks.filter((item) => item.receiverEndpointId !== id) });
    await save(this.file, next); this.store = next;
  }
  async createUser(input: z.infer<typeof userInputSchema>) {
    if (this.users.some((item) => item.email === input.email)) throw new AuthError(409, 'DUPLICATE_EMAIL', 'An account with that email already exists.');
    if (input.authorizedReceiverIds.some((id) => !this.store.desks.some((item) => item.receiverEndpointId === id))) throw new AuthError(400, 'INVALID_DESK', 'Choose existing receiver desks.');
    if (input.role === 'RECEIVER' && this.users.some((item) => !item.disabled && item.role === 'RECEIVER' && item.assignedReceiverId === input.assignedReceiverId)) throw new AuthError(409, 'DESK_ASSIGNED', 'This desk already has an active receiver account.');
    const { password } = input;
    if (input.airlineUserId && this.users.some((item) => item.airlineUserId === input.airlineUserId)) throw new AuthError(409, 'DUPLICATE_AIRLINE_USER', 'That Airline Panel account is already mapped.');
    const fields = { email: input.email, displayName: input.displayName, role: input.role, ...(input.airlineUserId ? { airlineUserId: input.airlineUserId } : {}), authorizedReceiverIds: input.authorizedReceiverIds, ...(input.assignedReceiverId ? { assignedReceiverId: input.assignedReceiverId } : {}) };
    const users = developmentUsersSchema.parse([...this.users, { ...fields, userId: randomUUID(), ...await hashPassword(password) }]);
    await save(this.usersFile, users); this.users = users; this.provider.replaceUsers(users); return publicUser(users.at(-1)!);
  }
  async updateCallerPermissions(id: string, authorizedReceiverIds: string[]) {
    const user = this.users.find(item => item.userId === id);
    if (!user) throw new AuthError(404, 'NOT_FOUND', 'Account not found.');
    if (user.role !== 'CALLER') throw new AuthError(403, 'FORBIDDEN', 'Only caller desk permissions can be edited here.');
    if (new Set(authorizedReceiverIds).size !== authorizedReceiverIds.length || authorizedReceiverIds.some(desk => !this.store.desks.some(item => item.receiverEndpointId === desk))) throw new AuthError(400, 'INVALID_DESK', 'Choose existing receiver desks once each.');
    const users = developmentUsersSchema.parse(this.users.map(item => item.userId === id ? { ...item, authorizedReceiverIds: [...authorizedReceiverIds] } : item));
    await save(this.usersFile, users); this.users = users; this.provider.replaceUsers(users); return publicUser(users.find(item => item.userId === id)!);
  }
  async status(id: string, disabled: boolean) {
    const user = this.users.find((item) => item.userId === id);
    if (!user) throw new AuthError(404, 'NOT_FOUND', 'Account not found.');
    if (user.role === 'ADMIN') throw new AuthError(403, 'FORBIDDEN', 'Administrator accounts cannot be changed here.');
    if (!disabled && user.role === 'RECEIVER' && this.users.some((item) => item.userId !== id && !item.disabled && item.assignedReceiverId === user.assignedReceiverId)) throw new AuthError(409, 'DESK_ASSIGNED', 'This desk already has an active receiver account.');
    const users = developmentUsersSchema.parse(this.users.map((item) => item.userId === id ? { ...item, disabled } : item));
    await save(this.usersFile, users); this.users = users; this.provider.replaceUsers(users); return publicUser(users.find((item) => item.userId === id)!);
  }
}

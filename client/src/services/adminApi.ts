import { z } from 'zod';
import { directorySchema, locationSchema, deskSchema, accountSchema, type Directory } from '@calling-app/contracts/admin';
import { apiPath } from './appPath';
async function send<T>(path: string, schema: z.ZodType<T>, method = 'GET', data?: object): Promise<T> {
  const response = await fetch(apiPath('/api/admin/' + path), { method, credentials: 'same-origin', ...(data ? { headers: { 'Content-Type': 'application/json', 'X-Calling-App-Request': '1' }, body: JSON.stringify({ ...data, requestId: crypto.randomUUID() }) } : {}) });
  if (!response.ok) {
    const failure = z.object({ error: z.object({ message: z.string() }) }).safeParse(await response.json().catch(() => null));
    throw new Error(failure.success ? failure.data.error.message : 'Administration request failed.');
  }
  return schema.parse(response.status === 204 ? undefined : await response.json());
}
export const adminApi = {
  directory: (): Promise<Directory> => send('directory', directorySchema),
  location: (input: { name: string; address: string }, id?: string) => send('locations' + (id ? '/' + id : ''), locationSchema, id ? 'PATCH' : 'POST', input),
  desk: (input: { receiverEndpointId: string; locationId: string; name: string }, update = false) => send('desks' + (update ? '/' + encodeURIComponent(input.receiverEndpointId) : ''), deskSchema, update ? 'PATCH' : 'POST', input),
  remove: (kind: 'locations' | 'desks', id: string) => send(kind + '/' + encodeURIComponent(id), z.undefined(), 'DELETE', {}),
  user: (input: { email: string; displayName: string; password: string; role: 'CALLER' | 'RECEIVER'; airlineUserId?: string; authorizedReceiverIds: string[]; assignedReceiverId?: string }) => send('users', accountSchema, 'POST', input),
  callerPermissions: (id: string, authorizedReceiverIds: string[]) => send('users/' + id + '/permissions', accountSchema, 'PATCH', { authorizedReceiverIds }),
  status: (id: string, disabled: boolean) => send('users/' + id, accountSchema, 'PATCH', { disabled }),
};

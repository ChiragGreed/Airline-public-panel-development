import { describe, expect, it } from 'vitest';
import { initiateSchema, candidateSchema, callStateSchema } from '../src/index.js';
const requestId = '67d6d7eb-93d2-4e5f-a941-f295054d16d0';
describe('signaling boundary schemas', () => {
  it('rejects client-supplied sender identity', () => {
    expect(initiateSchema.safeParse({ requestId, locationId: requestId, callerId: 'forged' }).success).toBe(false);
  });
  it('accepts a valid call request', () => {
    expect(initiateSchema.parse({ requestId, locationId: requestId }).locationId).toBe(requestId);
  });
  it('rejects direct receiver routing and client role claims', () => {
    expect(initiateSchema.safeParse({ requestId, receiverEndpointId: 'receiver-1' }).success).toBe(false);
    expect(initiateSchema.safeParse({ requestId, locationId: requestId, receiverEndpointId: 'receiver-1' }).success).toBe(false);
    expect(initiateSchema.safeParse({ requestId, locationId: requestId, role: 'RECEIVER' }).success).toBe(false);
  });
  it('rejects negative negotiation generations', () => {
    expect(candidateSchema.safeParse({ requestId, callId: requestId, generation: -1, candidate: null }).success).toBe(false);
  });
  it('rejects unrecognized call states', () => {
    expect(callStateSchema.safeParse('JOINED').success).toBe(false);
  });
});

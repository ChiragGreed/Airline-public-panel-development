import { z } from 'zod';
import { apiPath } from './appPath';

export const baggageSchema = z.object({
  uniqid: z.union([z.string(), z.number()]).optional(), tagNumber: z.string().optional(), passengerName: z.string().optional(),
  terminal: z.string().optional(), flightType: z.string().optional(), flightInfo: z.string().optional(),
  destination: z.string().optional(), sequenceNo: z.union([z.string(), z.number()]).optional(), seatNo: z.string().optional(), departure: z.string().optional(),
  physicalCheckLocationId: z.union([z.string(), z.number()]).nullable().optional(),
  physicalCheckLocationName: z.string().nullable().optional(),
  vrLocationId: z.union([z.string(), z.number()]).nullable().optional(),
}).passthrough();
export type BaggageDetails = z.infer<typeof baggageSchema>;
export async function scanBagtag(tagNumber: string): Promise<BaggageDetails> {
  const response = await fetch(apiPath('/api/airline/scanBagtag'), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Calling-App-Request': '1' }, body: JSON.stringify({ tagNumber }) });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
    throw new Error(failure.success ? failure.data.error.message : 'Bag tag lookup failed.');
  }
  const baggage = baggageSchema.safeParse(payload);
  if (!baggage.success) throw new Error('Airline Panel returned baggage data in an unsupported format.');
  return baggage.data;
}
export const airlineCallResultSchema = z.object({
  bagtag: z.union([z.string(), z.number()]),
  formSaved: z.literal(true),
  callId: z.union([z.string(), z.number()]).optional(),
  notificationCreated: z.boolean().optional(),
});
export type AirlineCallResult = z.infer<typeof airlineCallResultSchema>;
export async function submitAirlineForm(form: FormData): Promise<AirlineCallResult> {
  const response = await fetch(apiPath('/api/airline/form'), { method: 'POST', credentials: 'same-origin', headers: { 'X-Calling-App-Request': '1' }, body: form });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
    throw new Error(failure.success ? failure.data.error.message : 'Airline form submission failed.');
  }
  return airlineCallResultSchema.parse(payload);
}

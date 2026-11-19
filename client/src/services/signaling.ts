import type { Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@calling-app/contracts';
export type Signaling = Socket<ServerToClientEvents, ClientToServerEvents>;
export function request<K extends keyof ClientToServerEvents>(socket: Signaling, event: K, payload: Parameters<ClientToServerEvents[K]>[0]): Promise<Parameters<Parameters<ClientToServerEvents[K]>[1]>[0]> {
  // Retry once with the same request ID; server deduplicates within this connection.
  return new Promise((resolve, reject) => {
    let attempts = 0; let done = false; let timer: ReturnType<typeof setTimeout>;
    const disconnect = () => { if (done) return; done = true; clearTimeout(timer); socket.off('disconnect', disconnect); reject(new Error('Signaling is reconnecting.')); };
    socket.once('disconnect', disconnect);
    const emit = socket.emit.bind(socket) as (name: K, body: Parameters<ClientToServerEvents[K]>[0], ack: (result: Ack<unknown>) => void) => void;
    const send = () => {
      if (done) return;
      if (!socket.connected) { disconnect(); return; }
      attempts++;
      timer = setTimeout(() => { if (attempts < 2) send(); else { done = true; socket.off('disconnect', disconnect); reject(new Error('Signaling request timed out.')); } }, 4000);
      emit(event, payload, (response) => { if (done) return; done = true; clearTimeout(timer); socket.off('disconnect', disconnect); resolve(response as Parameters<Parameters<ClientToServerEvents[K]>[1]>[0]); });
    };
    send();
  });
}

import { io, type Socket } from 'socket.io-client';

/** Creates a dedicated socket. Host pages and controller pages each own one. */
export function createSocket(): Socket {
  const url = import.meta.env.VITE_SERVER_URL || undefined; // same origin by default (Vite proxies in dev)
  return io(url, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
  });
}

export function call<T = any>(socket: Socket, event: string, payload: unknown, timeoutMs = 6000): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(event, payload, (err: Error | null, res: any) => {
      if (err) return reject(new Error('The server did not respond. Check your connection.'));
      if (!res?.ok) return reject(new Error(res?.error ?? 'Something went wrong'));
      resolve(res as T);
    });
  });
}

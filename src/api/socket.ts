import { io, type Socket } from 'socket.io-client';
import { SERVER_URL } from '@/api';

// Jedno real-time spojenie na prihlaseneho pouzivatela
let socket: Socket | null = null;

export function connectSocket(token: string): Socket {
  socket?.disconnect();
  socket = io(SERVER_URL, { auth: { token } });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

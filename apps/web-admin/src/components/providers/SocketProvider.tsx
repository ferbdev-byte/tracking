'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getToken } from '@/lib/auth';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({ socket: null, isConnected: false });

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Get correct token from admin_jwt_token storage
    const token = getToken();
    
    // Fallback to API URL or localhost
    const socketUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    
    const socketInstance = io(socketUrl, {
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      autoConnect: !!token,
    });

    setSocket(socketInstance);

    socketInstance.on('connect', () => {
      setIsConnected(true);
      const transportName = socketInstance.io?.engine?.transport?.name || 'unknown';
      console.log('[SocketProvider] Socket connected via', transportName);

      // Listen to upgrade safely once engine is initialized
      socketInstance.io?.engine?.on('upgrade', (transport: any) => {
        console.log('[SocketProvider] Transport upgraded to', transport.name);
      });
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
      console.log('[SocketProvider] Socket disconnected');
    });

    // Listen to auth events to connect/disconnect socket dynamically
    const handleAuthChange = () => {
      const currentToken = getToken();
      if (currentToken) {
        socketInstance.auth = { token: currentToken };
        if (!socketInstance.connected) {
          socketInstance.connect();
        }
      } else {
        socketInstance.disconnect();
        setIsConnected(false);
      }
    };

    window.addEventListener('auth-account-changed', handleAuthChange);
    window.addEventListener('auth-logout', handleAuthChange);

    return () => {
      window.removeEventListener('auth-account-changed', handleAuthChange);
      window.removeEventListener('auth-logout', handleAuthChange);
      socketInstance.disconnect();
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};

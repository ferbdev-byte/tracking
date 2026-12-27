'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getToken } from '@/lib/auth';
import { refreshKept } from '@/lib/operationalCache';

// kept reads that follow attendance and check-ins (dashboard, its staff list, daily and weekly reports)
const KEPT_OPERATIONS = ['/api/v1/admin/dashboard', '/api/v1/admin/employees', '/api/v1/reports', '/api/v1/admin/reports/summary'];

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
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
      console.log('[SocketProvider] Socket disconnected');
    });

    // B255: the server says figures changed, so the reads kept for the sections are read again in the background and the next
    // visit shows current figures at once (lib/operationalCache refreshKept, one pass a few seconds after the first message)
    socketInstance.on('accounting_activity', () => refreshKept('/api/v1/accounting/'));
    const operationsChanged = () => KEPT_OPERATIONS.forEach((pattern) => refreshKept(pattern, 15_000));
    socketInstance.on('new_activity', operationsChanged);
    socketInstance.on('new_checkin', operationsChanged);

    // Listen to auth events to connect/disconnect socket dynamically
    const handleAuthChange = () => {
      const currentToken = getToken();
      if (currentToken) {
        if (socketInstance.connected || socketInstance.active || (socketInstance as any).connecting) {
          socketInstance.disconnect();
        }
        socketInstance.auth = { token: currentToken };
        socketInstance.connect();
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
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};

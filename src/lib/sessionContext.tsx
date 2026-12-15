import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { callEdgeFunction } from './storageProvider';
import { SessionInfo } from '../types/platform';

interface SessionContextValue {
  token: string | null;
  session: SessionInfo;
  unlockAdmin: (password: string) => Promise<void>;
  unlockContributor: (code: string) => Promise<void>;
  unlockWorkshop: (workshopId: string, code: string) => Promise<void>;
  unlockFolder: (folderId: string, code: string) => Promise<void>;
  replaceSession: (nextToken: string, nextSession: SessionInfo) => void;
  syncSessionFromServer: (nextSession: SessionInfo | null, refreshedToken?: string | null) => void;
  signOut: () => void;
}

const DEFAULT_SESSION: SessionInfo = {
  role: 'public',
  unlockedWorkshops: [],
  unlockedFolders: [],
  exp: 0,
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  // Held strictly in React memory (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionInfo>(DEFAULT_SESSION);

  const unlockAdmin = useCallback(
    async (password: string) => {
      const res = await callEdgeFunction<{ token: string; session: SessionInfo }>(
        'auth-session',
        { action: 'unlock_admin', password },
        token,
      );
      setToken(res.token);
      setSession(res.session);
    },
    [token],
  );

  const unlockContributor = useCallback(
    async (code: string) => {
      const res = await callEdgeFunction<{ token: string; session: SessionInfo }>(
        'auth-session',
        { action: 'unlock_contributor', code },
        token,
      );
      setToken(res.token);
      setSession(res.session);
    },
    [token],
  );

  const unlockWorkshop = useCallback(
    async (workshopId: string, code: string) => {
      const res = await callEdgeFunction<{ token: string; session: SessionInfo }>(
        'auth-session',
        { action: 'unlock_workshop', workshopId, code },
        token,
      );
      setToken(res.token);
      setSession(res.session);
    },
    [token],
  );

  const unlockFolder = useCallback(
    async (folderId: string, code: string) => {
      const res = await callEdgeFunction<{ token: string; session: SessionInfo }>(
        'auth-session',
        { action: 'unlock_folder', folderId, code },
        token,
      );
      setToken(res.token);
      setSession(res.session);
    },
    [token],
  );

  const replaceSession = useCallback((nextToken: string, nextSession: SessionInfo) => {
    setToken(nextToken);
    setSession({
      role: nextSession.role,
      unlockedWorkshops: Array.isArray(nextSession.unlockedWorkshops)
        ? nextSession.unlockedWorkshops
        : [],
      unlockedFolders: Array.isArray(nextSession.unlockedFolders)
        ? nextSession.unlockedFolders
        : [],
      exp: nextSession.exp,
    });
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setSession(DEFAULT_SESSION);
  }, []);

  const syncSessionFromServer = useCallback(
    (nextSession: SessionInfo | null, refreshedToken?: string | null) => {
      if (!nextSession || nextSession.role === 'public') {
        setToken(null);
        setSession(DEFAULT_SESSION);
        return;
      }
      if (refreshedToken) {
        setToken(refreshedToken);
      }
      setSession({
        role: nextSession.role,
        unlockedWorkshops: Array.isArray(nextSession.unlockedWorkshops)
          ? nextSession.unlockedWorkshops
          : [],
        unlockedFolders: Array.isArray(nextSession.unlockedFolders)
          ? nextSession.unlockedFolders
          : [],
        exp: nextSession.exp,
      });
    },
    [],
  );

  useEffect(() => {
    const onInvalidated = () => {
      setToken(null);
      setSession(DEFAULT_SESSION);
    };
    window.addEventListener('collective-session-invalidated', onInvalidated);
    return () => window.removeEventListener('collective-session-invalidated', onInvalidated);
  }, []);

  return (
    <SessionContext.Provider
      value={{
        token,
        session,
        unlockAdmin,
        unlockContributor,
        unlockWorkshop,
        unlockFolder,
        replaceSession,
        syncSessionFromServer,
        signOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useCollectiveSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useCollectiveSession must be used inside SessionProvider');
  return ctx;
}

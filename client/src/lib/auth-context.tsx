import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from "react";
import { router } from "expo-router";
import { AuthUser, getMe, savePushToken, deletePushToken } from "../api/auth";
import { setUnauthorizedHandler } from "../api/client";
import { getToken, setToken, setUser, clearAuth, getUser } from "./auth-storage";
import { connectSocket, disconnectSocket } from "./socket";
import { registerForPushNotificationsAsync } from "./push";

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  // The signed-in user's own photo. Derived from the server-backed
  // `user.avatar` so it stays in sync everywhere (and is visible cross-device).
  avatarUri: string | null;
  signIn: (token: string, user: AuthUser) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setLocalUser: (user: AuthUser) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(null);
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Last Expo push token we registered, so we can unregister it on sign-out.
  const pushTokenRef = useRef<string | null>(null);

  // Register this device for push and store the token on the backend.
  // Best-effort: silently no-ops when push isn't available (Expo Go, denied).
  const registerPush = useCallback(async () => {
    try {
      const pushToken = await registerForPushNotificationsAsync();
      if (pushToken) {
        pushTokenRef.current = pushToken;
        await savePushToken(pushToken);
      }
    } catch {
      // ignore — push simply won't work until the next successful login
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const storedToken = await getToken();
        const storedUser = await getUser();
        if (storedToken && storedUser) {
          setTokenState(storedToken);
          setUserState(storedUser);
          // Open the real-time connection for the restored session.
          connectSocket(storedToken);
          // Revalidate against server silently
          const { user: freshUser } = await getMe();
          setUserState(freshUser);
          await setUser(freshUser);
          void registerPush();
        }
      } catch {
        // Token invalid or expired — clear storage
        await clearAuth();
      } finally {
        setLoading(false);
      }
    })();
  }, [registerPush]);

  // Callbacks are memoized so that consumers using them in useEffect /
  // useFocusEffect dependency arrays don't trigger infinite re-render loops.
  const signIn = useCallback(
    async (newToken: string, newUser: AuthUser) => {
      await setToken(newToken);
      await setUser(newUser);
      setTokenState(newToken);
      setUserState(newUser);
      // Open the real-time connection + register for push for the new session.
      connectSocket(newToken);
      void registerPush();
    },
    [registerPush]
  );

  const signOut = useCallback(async () => {
    // Unregister this device's push token first, while the JWT is still valid.
    // Null the ref up front so a 401-triggered re-entry can't loop.
    const pushToken = pushTokenRef.current;
    pushTokenRef.current = null;
    if (pushToken) {
      try {
        await deletePushToken(pushToken);
      } catch {
        // best-effort — token will also be pruned server-side if it's stale
      }
    }
    // Tear down the real-time connection before clearing the session.
    disconnectSocket();
    await clearAuth();
    setTokenState(null);
    setUserState(null);
  }, []);

  // When the API client sees a 401 on an authenticated request (expired or
  // revoked token), force a sign-out and bounce back to the welcome screen.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void signOut();
      router.replace("/(auth)/welcome");
    });
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  const refreshUser = useCallback(async () => {
    try {
      const { user: freshUser } = await getMe();
      setUserState(freshUser);
      await setUser(freshUser);
    } catch {
      // ignore; an expired token will be caught on next protected call
    }
  }, []);

  const setLocalUser = useCallback(async (next: AuthUser) => {
    setUserState(next);
    await setUser(next);
  }, []);

  // The owner's photo now lives on the server-backed user object, so it's just
  // a derived value — no device-local store, and it's the same photo other
  // users see. Updating the profile (setLocalUser) refreshes it everywhere.
  const avatarUri = user?.avatar ?? null;

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      avatarUri,
      signIn,
      signOut,
      refreshUser,
      setLocalUser,
    }),
    [
      token,
      user,
      loading,
      avatarUri,
      signIn,
      signOut,
      refreshUser,
      setLocalUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

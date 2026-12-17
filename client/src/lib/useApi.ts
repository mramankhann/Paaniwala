import { useCallback, useEffect, useRef, useState } from "react";

interface UseApiOptions {
  /** Poll interval in ms. 0 disables polling. */
  intervalMs?: number;
  /** If false, the effect won't auto-run on mount (useful for manual triggers). */
  enabled?: boolean;
}

interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

/**
 * Generic fetch + optional polling hook.
 *
 * The `fetcher` MUST be a stable reference (wrap with useCallback) when
 * polling is enabled, otherwise the interval restarts on every render.
 */
export function useApi<T>(
  fetcher: () => Promise<T>,
  { intervalMs = 0, enabled = true }: UseApiOptions = {}
): UseApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<Error | null>(null);

  // Track whether the component is mounted so that fetches that resolve
  // after unmount don't write to state.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(async () => {
    try {
      const result = await fetcher();
      if (!mountedRef.current) return;
      setData(result);
      setError(null);
    } catch (e: any) {
      if (!mountedRef.current) return;
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    run();
    if (intervalMs > 0) {
      const id = setInterval(run, intervalMs);
      return () => clearInterval(id);
    }
    return undefined;
  }, [run, intervalMs, enabled]);

  return { data, loading, error, refetch: run };
}

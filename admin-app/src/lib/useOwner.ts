import { useCallback, useEffect, useRef, useState } from 'react';
import { ownerGet } from '@/lib/api';

interface State<T> { path: string | null; data: T | null; error: string | null }

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

/**
 * Loads an owner API path and reloads when the path changes. While a new path loads,
 * the previous data stays on screen (no flash); pull-to-refresh uses `refresh`.
 */
export function useOwner<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ path: null, data: null, error: null });
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(path);

  useEffect(() => {
    current.current = path;
  }, [path]);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    ownerGet<T>(path).then(
      (data) => { if (alive) setState({ path, data, error: null }); },
      (err) => { if (alive) setState((s) => ({ path, data: s.path === path ? s.data : null, error: message(err) })); },
    );
    return () => { alive = false; };
  }, [path, attempt]);

  const refresh = useCallback(async () => {
    if (!path) return;
    setRefreshing(true);
    try {
      const data = await ownerGet<T>(path);
      if (current.current === path) setState({ path, data, error: null });
    } catch (err) {
      if (current.current === path) setState((s) => ({ ...s, error: message(err) }));
    } finally {
      setRefreshing(false);
    }
  }, [path]);

  const reload = useCallback(() => {
    setState((s) => ({ ...s, path: null, error: null }));
    setAttempt((n) => n + 1);
  }, []);

  return {
    data: state.data,
    error: state.path === path ? state.error : null,
    loading: Boolean(path) && state.path !== path,
    refreshing,
    refresh,
    reload,
  };
}

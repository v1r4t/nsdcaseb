import { useCallback, useEffect, useState } from 'react';
import type { DependencyList } from 'react';

export interface AsyncState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

/**
 * Minimal read helper for the window apps. The loader is called on mount and
 * whenever `deps` change; a stale response never overwrites a newer one.
 */
export function useAsync<T>(load: () => Promise<T>, deps: DependencyList = []): AsyncState<T> {
  const [state, setState] = useState<Omit<AsyncState<T>, 'reload'>>({
    data: null,
    error: null,
    loading: true,
  });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setState((current) => ({ data: current.data, error: null, loading: true }));

    load()
      .then((data) => {
        if (active) setState({ data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (active) setState({ data: null, error, loading: false });
      });

    return () => {
      active = false;
    };
    // The caller owns the identity of `load`; `deps` is the fetch key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  return { ...state, reload };
}

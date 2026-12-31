'use client';

import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { subscribeLocalChange } from '../offline/events';

/**
 * Lit la base locale et se met à jour dès qu'une mutation locale ou une
 * synchronisation la modifie.
 */
export function useLiveQuery<T>(
  loader: () => Promise<T>,
  deps: DependencyList = [],
): { data: T | null; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const sequence = useRef(0);

  const run = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const value = await loaderRef.current();
      if (current === sequence.current) {
        setData(value);
        setLoading(false);
      }
    } catch {
      if (current === sequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void run();
    const unsubscribe = subscribeLocalChange(() => {
      void run();
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps]);

  return { data, loading, reload: run };
}

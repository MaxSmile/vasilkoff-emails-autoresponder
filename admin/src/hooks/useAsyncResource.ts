import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../lib/format';

export function useAsyncResource<T>(loader: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setData(await loaderRef.current());
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, setData, loading, error, reload };
}

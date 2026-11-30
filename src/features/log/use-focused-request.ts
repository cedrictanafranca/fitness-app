import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Only the focused route may finish a picker, decode, or lookup. */
export function useFocusedRequest(routeKey: string) {
  const scope = useRef<{controller: AbortController; routeKey: string} | null>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  // The same screen instance can receive a different capture target.
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    scope.current = { controller, routeKey };
    pending.current = false;
    setBusy(false);
    return () => {
      controller.abort();
      scope.current = null;
    };
  }, [routeKey]));

  async function run(action: (signal: AbortSignal) => Promise<void>, onError: (error: unknown) => void) {
    const signal = scope.current?.routeKey === routeKey ? scope.current.controller.signal : undefined;
    if (!signal || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action(signal);
    } catch (error) {
      if (!signal.aborted) onError(error);
    } finally {
      if (!signal.aborted) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  return { busy, run };
}

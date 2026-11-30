import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Only the focused route may finish a picker, decode, or lookup. */
export function useFocusedRequest(routeKey: string) {
  const scope = useRef<{ routeKey: string; request?: AbortController } | null>(null);
  const [busy, setBusy] = useState(false);
  // The same screen instance can receive a different capture target.
  useFocusEffect(useCallback(() => {
    const focused: NonNullable<typeof scope.current> = { routeKey };
    scope.current = focused;
    setBusy(false);
    return () => {
      focused.request?.abort();
      if (scope.current === focused) scope.current = null;
    };
  }, [routeKey]));

  function cancel() {
    const focused = scope.current;
    if (focused?.routeKey !== routeKey || !focused.request) return;
    const request = focused.request;
    focused.request = undefined;
    request.abort();
    setBusy(false);
  }

  async function run(action: (signal: AbortSignal) => Promise<void>, onError: (error: unknown) => void) {
    const focused = scope.current;
    if (focused?.routeKey !== routeKey || focused.request) return;
    const request = new AbortController();
    const { signal } = request;
    focused.request = request;
    setBusy(true);
    try {
      await action(signal);
    } catch (error) {
      if (!signal.aborted) onError(error);
    } finally {
      if (scope.current === focused && focused.request === request) {
        focused.request = undefined;
        setBusy(false);
      }
    }
  }
  return { busy, cancel, run };
}

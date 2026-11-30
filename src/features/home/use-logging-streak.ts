import { loggingStreak } from '@/core/progress/stats';
import { listMealDates } from '@/data/db';
import { useLiveQuery } from '@/data/use-live-query';

/** Consecutive days with a logged meal, ending today or yesterday. */
export function useLoggingStreak(today:string): number {
  const { data } = useLiveQuery(
    async () => loggingStreak(await listMealDates(), today),
    ['meals'], [today]
  );
  return data ?? 0;
}

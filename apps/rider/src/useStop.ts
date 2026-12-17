import { useLocalSearchParams } from 'expo-router';
import { findStop, type Route, type Stop } from './day';
import { useRun } from './run';

/** The stop named in the address, from the saved day, so it opens without a connection. */
export function useStop(): { id: string; route: Route | null; stop: Stop | null; ready: boolean } {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { day } = useRun();
  const found = day ? findStop(day.routes, id) : null;
  return { id, route: found?.route ?? null, stop: found?.stop ?? null, ready: day !== null };
}

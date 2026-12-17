import { loadHome, type HomeStop } from '../src/client';
import { NothingToTrack, Tracking } from '../src/tracking';
import { Screen, useLoad, useWords } from '../src/ui';

/** The delivery on its way, or the next one today, or the last one that arrived. */
export function stopToTrack(stops: readonly HomeStop[]): HomeStop | undefined {
  return stops.find((stop) => stop.status === 'OUT') ?? stops.find((stop) => stop.status === 'SCHEDULED') ?? stops.findLast((stop) => stop.status === 'DELIVERED') ?? stops[0];
}

export default function TrackScreen() {
  const { w } = useWords();
  const { data, error } = useLoad('home', loadHome);
  if (!data) {
    return <Screen tab="track" top title={w('cust.tab.track')} error={error} loading>{null}</Screen>;
  }
  const stop = stopToTrack(data.today);
  return stop ? <Tracking key={stop.id} id={stop.id} top /> : <NothingToTrack />;
}

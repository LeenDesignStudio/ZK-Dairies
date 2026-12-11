import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_COLORS, streetStyle } from '@zk/shared';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { HomePin, RiderPin, type TrackPoint } from './track-map.shared';

export type { TrackPoint } from './track-map.shared';

type Spot = { x: number; y: number } | null;

/**
 * Web build of the tracking map. Native phones use Apple or Google Maps; the browser draws the
 * same design-coloured vector map as the ops dashboard. Pins are the same React views as on phones.
 */
export function TrackMap({ rider, home, initials, height }: { rider: TrackPoint | null; home: TrackPoint | null; initials: string; height: number }) {
  const host = useRef<HTMLElement | null>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [spots, setSpots] = useState<{ rider: Spot; home: Spot }>({ rider: null, home: null });
  const first = useRef(rider ?? home);

  useEffect(() => {
    let active = true;
    let built: MapLibreMap | null = null;
    void (async () => {
      const lib = await import('maplibre-gl');
      lib.setWorkerUrl('/maplibre-gl-worker.mjs');
      const node = host.current;
      if (!active || !node) {
        return;
      }
      const start = first.current ?? { lat: 31.5204, lng: 74.3587 };
      const instance = new lib.Map({
        container: node,
        style: streetStyle as unknown as StyleSpecification,
        center: [start.lng, start.lat],
        zoom: 15,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      instance.touchZoomRotate.disableRotation();
      built = instance;
      instance.on('load', () => {
        instance.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        if (active) {
          setMap(instance);
        }
      });
    })();
    return () => {
      active = false;
      built?.remove();
    };
  }, []);

  // Keep the pins over their places as the map moves.
  useEffect(() => {
    if (!map) {
      return;
    }
    const place = () => {
      const at = (point: TrackPoint | null): Spot => {
        if (!point) {
          return null;
        }
        const projected = map.project([point.lng, point.lat]);
        return { x: projected.x, y: projected.y };
      };
      setSpots({ rider: at(rider), home: at(home) });
    };
    place();
    map.on('move', place);
    return () => {
      map.off('move', place);
    };
  }, [map, rider?.lat, rider?.lng, home?.lat, home?.lng]);

  // Show both the rider and home.
  useEffect(() => {
    const points = [rider, home].filter((point): point is TrackPoint => point !== null);
    if (!map || points.length === 0) {
      return;
    }
    if (points.length === 1) {
      map.easeTo({ center: [points[0]!.lng, points[0]!.lat] });
      return;
    }
    const west = Math.min(...points.map((point) => point.lng));
    const east = Math.max(...points.map((point) => point.lng));
    const south = Math.min(...points.map((point) => point.lat));
    const north = Math.max(...points.map((point) => point.lat));
    map.fitBounds([[west, south], [east, north]], { padding: { top: 90, right: 60, bottom: 60, left: 60 }, maxZoom: 16 });
  }, [map, rider?.lat, rider?.lng, home?.lat, home?.lng]);

  return (
    <View style={{ height, width: '100%', backgroundColor: MAP_COLORS.land, overflow: 'hidden' }}>
      <View
        ref={(node) => {
          // On the web a View is a real element, which is what MapLibre draws into.
          host.current = node as unknown as HTMLElement | null;
        }}
        style={{ width: '100%', height: '100%' }}
      />
      {spots.home ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: spots.home.x - 17, top: spots.home.y - 17 }}>
          <HomePin />
        </View>
      ) : null}
      {spots.rider ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: spots.rider.x - 18, top: spots.rider.y - 18 }}>
          <RiderPin initials={initials} />
        </View>
      ) : null}
    </View>
  );
}

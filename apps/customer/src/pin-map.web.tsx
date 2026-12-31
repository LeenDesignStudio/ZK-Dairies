import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_COLORS, streetStyle } from '@zk/shared';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { CentrePin, type PinMapProps } from './pin-map.shared';

/** Web build of the pin map. See pin-map.tsx for phones. */
export function PinMap({ at, onMove, height }: PinMapProps) {
  const host = useRef<HTMLElement | null>(null);
  const start = useRef(at);
  const moved = useRef(onMove);
  moved.current = onMove;
  const live = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    let active = true;
    let map: MapLibreMap | null = null;
    void import('maplibre-gl').then((lib) => {
      if (!active || !host.current) {
        return;
      }
      lib.setWorkerUrl('/maplibre-gl-worker.mjs');
      const instance = new lib.Map({
        container: host.current,
        style: streetStyle as unknown as StyleSpecification,
        center: [start.current.lng, start.current.lat],
        zoom: 15,
        minZoom: 9,
        // Only Lahore: deliveries are only there.
        maxBounds: [[73.85, 31.05], [74.75, 31.9]],
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      map = instance;
      live.current = instance;
      instance.touchZoomRotate.disableRotation();
      instance.on('moveend', () => {
        const centre = instance.getCenter();
        moved.current({ lat: centre.lat, lng: centre.lng });
      });
    });
    return () => {
      active = false;
      live.current = null;
      map?.remove();
    };
  }, []);

  // Follow a point set from outside, such as a searched address. Dragging already matches the centre, so it does not move.
  useEffect(() => {
    const instance = live.current;
    if (!instance) {
      return;
    }
    const centre = instance.getCenter();
    if (Math.abs(centre.lat - at.lat) > 0.00002 || Math.abs(centre.lng - at.lng) > 0.00002) {
      instance.flyTo({ center: [at.lng, at.lat], zoom: Math.max(instance.getZoom(), 16), speed: 1.6 });
    }
  }, [at.lat, at.lng]);

  return (
    <View style={{ height, width: '100%', borderRadius: 16, overflow: 'hidden', backgroundColor: MAP_COLORS.land }}>
      <View
        ref={(node) => {
          host.current = node as unknown as HTMLElement | null;
        }}
        style={{ width: '100%', height: '100%' }}
      />
      <CentrePin />
    </View>
  );
}

'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MapLibreMap, Marker as MapLibreMarker, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { streetStyle } from '@zk/shared';

const START_ZOOM = 13;

export type MapPoint = { lat: number; lng: number };
export type RiderTone = 'onTime' | 'late' | 'offline';
export type MapRider = { id: string; lat: number; lng: number; initials: string; tone: RiderTone; title: string };
export type MapZone = { id: string; name: string; points: MapPoint[]; tone?: 'zone' | 'late' };

/** Colours from the design: zone green, late amber, offline grey. */
export const TONE = {
  onTime: '#15803D',
  late: '#B45309',
  offline: '#66766E',
} as const;

const ZONE = { fill: 'rgba(0,128,58,0.10)', line: '#00803A', text: '#0A4026' };
const DRAFT = { fill: 'rgba(245,158,11,0.12)', line: '#B45309', text: '#78350F' };

type Geometry =
  | { type: 'Point'; coordinates: number[] }
  | { type: 'LineString'; coordinates: number[][] }
  | { type: 'Polygon'; coordinates: number[][][] };
type Feature = { type: 'Feature'; properties: { tone: string }; geometry: Geometry };

function inside(point: MapPoint, ring: MapPoint[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i] as MapPoint;
    const b = ring[j] as MapPoint;
    if (a.lat > point.lat !== b.lat > point.lat && point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng) {
      hit = !hit;
    }
  }
  return hit;
}

function edgeDistance(point: MapPoint, ring: MapPoint[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[j] as MapPoint;
    const b = ring[i] as MapPoint;
    const dx = b.lng - a.lng;
    const dy = b.lat - a.lat;
    const t = Math.max(0, Math.min(1, ((point.lng - a.lng) * dx + (point.lat - a.lat) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(point.lng - (a.lng + t * dx), point.lat - (a.lat + t * dy)));
  }
  return best;
}

/** A spot well inside the shape for its name. Real outlines are irregular, so a corner of the box can fall outside. */
function labelPoint(points: MapPoint[]): MapPoint {
  const south = Math.min(...points.map((point) => point.lat));
  const north = Math.max(...points.map((point) => point.lat));
  const west = Math.min(...points.map((point) => point.lng));
  const east = Math.max(...points.map((point) => point.lng));
  let best: { point: MapPoint; distance: number } | null = null;
  const steps = 24;
  if (points.length >= 3) {
    for (let row = 1; row < steps; row += 1) {
      for (let col = 1; col < steps; col += 1) {
        const point = { lat: south + ((north - south) * row) / steps, lng: west + ((east - west) * col) / steps };
        if (inside(point, points)) {
          const distance = edgeDistance(point, points);
          if (!best || distance > best.distance) {
            best = { point, distance };
          }
        }
      }
    }
  }
  return best?.point ?? { lat: (south + north) / 2, lng: (west + east) / 2 };
}

function ring(points: MapPoint[]): number[][] {
  const coords = points.map((point) => [point.lng, point.lat]);
  return [...coords, coords[0] as number[]];
}

/**
 * A live vector street map in the design's style. Drag to pan, scroll or pinch to zoom.
 * Overlays passed as children (buttons, legend) sit on top of the map.
 */
export function StreetMap({
  center,
  zones = [],
  draft,
  riders = [],
  onPick,
  onMoveCorner,
  className = '',
  fitKey = '',
  fitToDraft = false,
  children,
}: {
  center: MapPoint;
  zones?: MapZone[];
  draft?: { label: string; points: MapPoint[] } | null;
  riders?: MapRider[];
  onPick?: (point: MapPoint) => void;
  /** Given, the corners of the draft can be dragged. */
  onMoveCorner?: (index: number, point: MapPoint) => void;
  className?: string;
  /** Change it to zoom to the shown zones and riders again, for example after a filter. */
  fitKey?: string;
  /** Open on the shape being edited instead of on every zone. */
  fitToDraft?: boolean;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ lib: typeof import('maplibre-gl'); map: MapLibreMap } | null>(null);
  const pickRef = useRef(onPick);
  const moveRef = useRef(onMoveCorner);
  const canMove = onMoveCorner !== undefined;
  const startRef = useRef(center);
  // What the view was last fitted to, and whether the user has since moved the map themselves.
  const fittedTo = useRef('');
  const userMoved = useRef(false);
  const pins = useRef<MapLibreMarker[]>([]);
  pickRef.current = onPick;
  moveRef.current = onMoveCorner;

  useEffect(() => {
    fittedTo.current = '';
    userMoved.current = false;
  }, [fitKey]);

  // Build the map once. MapLibre needs the browser, so it loads here rather than at import time.
  useEffect(() => {
    let active = true;
    let built: MapLibreMap | null = null;
    void (async () => {
      const lib = await import('maplibre-gl');
      // MapLibre's background worker, copied into public/ by scripts/copy-map-worker.mjs.
      lib.setWorkerUrl('/maplibre-gl-worker.mjs');
      if (!active || !host.current) {
        return;
      }
      const instance = new lib.Map({
        container: host.current,
        style: streetStyle as unknown as StyleSpecification,
        center: [startRef.current.lng, startRef.current.lat],
        zoom: START_ZOOM,
        minZoom: 5,
        maxZoom: 19,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      instance.touchZoomRotate.disableRotation();
      built = instance;
      instance.on('click', (event) => pickRef.current?.({ lat: event.lngLat.lat, lng: event.lngLat.lng }));
      const moved = (event: { originalEvent?: unknown }) => {
        if (event.originalEvent) {
          userMoved.current = true;
        }
      };
      instance.on('dragstart', moved);
      instance.on('zoomstart', moved);
      // Keep the map credit folded into its small (i) button, as the design shows no text there.
      instance.once('load', () => instance.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
      // Zones and riders show as soon as the map can draw, even when the street tiles do not arrive.
      instance.once('style.load', () => {
        if (!active) {
          return;
        }
        instance.addSource('zones', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        instance.addSource('draft', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        const fill = ['match', ['get', 'tone'], 'late', DRAFT.fill, 'draft', DRAFT.fill, ZONE.fill] as never;
        const line = ['match', ['get', 'tone'], 'late', DRAFT.line, 'draft', DRAFT.line, ZONE.line] as never;
        instance.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': fill } });
        instance.addLayer({ id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': line, 'line-width': 1 } });
        instance.addLayer({ id: 'draft-fill', type: 'fill', source: 'draft', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': DRAFT.fill } });
        instance.addLayer({ id: 'draft-line', type: 'line', source: 'draft', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': DRAFT.line, 'line-width': 1 } });
        instance.addLayer({
          id: 'draft-corner',
          type: 'circle',
          source: 'draft',
          filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-radius': 5, 'circle-color': '#FFFFFF', 'circle-stroke-color': DRAFT.line, 'circle-stroke-width': 2 },
        });
        setMap({ lib, map: instance });
      });
    })();
    return () => {
      active = false;
      built?.remove();
    };
  }, []);

  // Follow the requested center without changing the zoom the user picked.
  useEffect(() => {
    map?.map.easeTo({ center: [center.lng, center.lat] });
  }, [map, center.lat, center.lng]);

  useEffect(() => {
    const node = map?.map.getCanvas();
    if (node) {
      node.style.cursor = onPick ? 'crosshair' : '';
    }
  }, [map, onPick]);

  // Zones, the zone being drawn, labels and rider pins.
  useEffect(() => {
    if (!map) {
      return;
    }
    const { lib, map: instance } = map;
    const shown = zones.filter((zone) => zone.points.length >= 3);
    const zoneFeatures: Feature[] = shown.map((zone) => ({
      type: 'Feature',
      properties: { tone: zone.tone ?? 'zone' },
      geometry: { type: 'Polygon', coordinates: [ring(zone.points)] },
    }));
    (instance.getSource('zones') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: zoneFeatures });

    const draftPoints = draft?.points ?? [];
    const draftFeatures: Feature[] = draftPoints.map((point) => ({
      type: 'Feature',
      properties: { tone: 'draft' },
      geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
    }));
    if (draftPoints.length >= 3) {
      draftFeatures.push({ type: 'Feature', properties: { tone: 'draft' }, geometry: { type: 'Polygon', coordinates: [ring(draftPoints)] } });
    } else if (draftPoints.length === 2) {
      draftFeatures.push({ type: 'Feature', properties: { tone: 'draft' }, geometry: { type: 'LineString', coordinates: draftPoints.map((point) => [point.lng, point.lat]) } });
    }
    (instance.getSource('draft') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: draftFeatures });

    for (const pin of pins.current) {
      pin.remove();
    }
    pins.current = [];

    const label = (points: MapPoint[], text: string, color: string) => {
      const at = labelPoint(points);
      const element = document.createElement('p');
      element.className = 'pointer-events-none whitespace-nowrap text-xs font-bold [text-shadow:0_0_3px_#fff,0_0_3px_#fff]';
      element.style.color = color;
      element.textContent = text;
      pins.current.push(new lib.Marker({ element, anchor: 'center' }).setLngLat([at.lng, at.lat]).addTo(instance));
    };
    for (const zone of shown) {
      label(zone.points, zone.name, zone.tone === 'late' ? DRAFT.text : ZONE.text);
    }
    if (draft && draftPoints.length > 0 && draft.label) {
      label(draftPoints, draft.label, DRAFT.text);
    }

    if (canMove) {
      for (const [index, point] of draftPoints.entries()) {
        const element = document.createElement('div');
        element.className = 'size-4 cursor-grab rounded-full border-2 bg-white';
        element.style.borderColor = DRAFT.line;
        element.dataset.corner = String(index);
        // A click that ends a drag must not add a corner underneath.
        element.addEventListener('click', (event) => event.stopPropagation());
        const pin = new lib.Marker({ element, anchor: 'center', draggable: true }).setLngLat([point.lng, point.lat]).addTo(instance);
        pin.on('dragend', () => moveRef.current?.(index, pin.getLngLat()));
        pins.current.push(pin);
      }
    }

    for (const rider of riders) {
      const element = document.createElement('div');
      element.className = 'flex size-[30px] items-center justify-center rounded-full border-[3px] border-white text-[10px] font-bold text-white shadow-[0_1px_3px_rgba(14,34,24,0.25)]';
      element.style.backgroundColor = TONE[rider.tone];
      element.textContent = rider.initials;
      element.title = rider.title;
      pins.current.push(new lib.Marker({ element, anchor: 'center' }).setLngLat([rider.lng, rider.lat]).addTo(instance));
    }

    // Zoom so every zone and rider is on screen, again whenever a zone or rider appears, until the user moves the map.
    // A shape being drawn or edited only sets the view when the page opens on it.
    const fitFor = fitToDraft ? (draftPoints.length >= 3 ? `draft-${fitKey}` : '') : [...shown.map((zone) => zone.id), ...riders.map((rider) => rider.id)].join(',');
    if (!userMoved.current && fitFor !== '' && fitFor !== fittedTo.current) {
      fittedTo.current = fitFor;
      const bounds = new lib.LngLatBounds();
      for (const point of fitToDraft ? draftPoints : [...shown.flatMap((zone) => zone.points), ...riders]) {
        bounds.extend([point.lng, point.lat]);
      }
      instance.fitBounds(bounds, { padding: 48, maxZoom: 15 });
    }
  }, [map, zones, draft, riders, fitKey, canMove, fitToDraft]);

  return (
    <div className={`relative isolate overflow-hidden rounded-[14px] bg-[#E6EEEA] ${className}`}>
      <div ref={host} className="h-full w-full" />
      {children}
    </div>
  );
}

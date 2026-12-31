'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MapLibreMap, Marker as MapLibreMarker, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { streetStyle } from '@zk/shared';

const START_ZOOM = 13;
/** The map stays on Lahore and the land around it; deliveries are only in Lahore. */
const LAHORE_VIEW: [[number, number], [number, number]] = [[73.85, 31.05], [74.75, 31.9]];

export type MapPoint = { lat: number; lng: number };
export type RiderTone = 'onTime' | 'late' | 'offline';
export type MapRider = { id: string; lat: number; lng: number; initials: string; tone: RiderTone; title: string };
export type MapZone = { id: string; name: string; points: MapPoint[]; holes?: MapPoint[][]; tone?: 'zone' | 'late' };

/** With more zones than this, names show only for the zone that is selected or under the pointer. */
const ALL_LABELS_UP_TO = 8;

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
type Feature = { type: 'Feature'; properties: { tone: string; id?: string; area?: number }; geometry: Geometry };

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
function labelPoint(points: MapPoint[], holes: MapPoint[][] = []): MapPoint {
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
        if (inside(point, points) && !holes.some((hole) => inside(point, hole))) {
          const distance = Math.min(edgeDistance(point, points), ...holes.map((hole) => edgeDistance(point, hole)));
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

function plainArea(points: MapPoint[]): number {
  let sum = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i] as MapPoint;
    const b = points[j] as MapPoint;
    sum += b.lng * a.lat - a.lng * b.lat;
  }
  return Math.abs(sum) / 2;
}

function zoneArea(zone: MapZone): number {
  return (zone.holes ?? []).reduce((area, hole) => area - plainArea(hole), plainArea(zone.points));
}

function nameTag(text: string, color: string, strong: boolean): HTMLElement {
  const element = document.createElement('p');
  element.className = strong
    ? 'pointer-events-none whitespace-nowrap rounded-md bg-white/95 px-2 py-0.5 text-xs font-bold shadow-[0_1px_3px_rgba(14,34,24,0.25)]'
    : 'pointer-events-none whitespace-nowrap text-xs font-bold [text-shadow:0_0_3px_#fff,0_0_3px_#fff]';
  element.style.color = color;
  element.textContent = text;
  return element;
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
  selectedZoneId = null,
  onSelectZone,
  focus = null,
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
  /** The zone shown highlighted, with its name, and zoomed to when it changes. */
  selectedZoneId?: string | null;
  /** Given (and no onPick), clicking a zone selects it and clicking outside every zone clears it. */
  onSelectZone?: (id: string | null) => void;
  /** Flies in close to this point whenever it changes, for example after an address search. */
  focus?: (MapPoint & { zoom?: number }) | null;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ lib: typeof import('maplibre-gl'); map: MapLibreMap } | null>(null);
  const pickRef = useRef(onPick);
  const selectRef = useRef(onSelectZone);
  const zonesRef = useRef<MapZone[]>(zones);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoverPin = useRef<MapLibreMarker | null>(null);
  const moveRef = useRef(onMoveCorner);
  const canMove = onMoveCorner !== undefined;
  const startRef = useRef(center);
  // What the view was last fitted to, and whether the user has since moved the map themselves.
  const fittedTo = useRef('');
  const userMoved = useRef(false);
  const pins = useRef<MapLibreMarker[]>([]);
  pickRef.current = onPick;
  selectRef.current = onSelectZone;
  zonesRef.current = zones;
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
        minZoom: 9,
        maxZoom: 19,
        maxBounds: LAHORE_VIEW,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      instance.touchZoomRotate.disableRotation();
      built = instance;
      // The smallest zone under the pointer, the same rule the API uses to place an address.
      const zoneUnder = (point: { x: number; y: number }): string | null => {
        if (!instance.getLayer('zone-fill')) {
          return null;
        }
        const hits = instance.queryRenderedFeatures([point.x, point.y], { layers: ['zone-fill'] });
        let best: { id: string; area: number } | null = null;
        for (const hit of hits) {
          const id = hit.properties.id as unknown;
          const area = Number(hit.properties.area);
          if (typeof id === 'string' && (!best || area < best.area)) {
            best = { id, area };
          }
        }
        return best?.id ?? null;
      };
      instance.on('click', (event) => {
        if (pickRef.current) {
          pickRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng });
          return;
        }
        selectRef.current?.(zoneUnder(event.point));
      });
      instance.on('mousemove', (event) => {
        const id = zoneUnder(event.point);
        setHovered((current) => (current === id ? current : id));
        if (!pickRef.current) {
          instance.getCanvas().style.cursor = id && selectRef.current ? 'pointer' : '';
        }
      });
      instance.on('mouseout', () => setHovered(null));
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
        const none = ['==', ['get', 'id'], ''] as never;
        instance.addLayer({ id: 'zone-hover', type: 'fill', source: 'zones', filter: none, paint: { 'fill-color': 'rgba(0,128,58,0.12)' } });
        instance.addLayer({ id: 'zone-selected', type: 'fill', source: 'zones', filter: none, paint: { 'fill-color': 'rgba(0,128,58,0.22)' } });
        instance.addLayer({ id: 'zone-selected-line', type: 'line', source: 'zones', filter: none, paint: { 'line-color': ZONE.line, 'line-width': 2.5 } });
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
    // Wider zones first, so a neighbourhood draws on top of the area around it.
    const zoneFeatures: Feature[] = shown
      .map((zone) => ({ zone, area: zoneArea(zone) }))
      .sort((left, right) => right.area - left.area)
      .map(({ zone, area }) => ({
        type: 'Feature',
        properties: { tone: zone.tone ?? 'zone', id: zone.id, area },
        geometry: { type: 'Polygon', coordinates: [ring(zone.points), ...(zone.holes ?? []).filter((hole) => hole.length >= 3).map(ring)] },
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

    const label = (points: MapPoint[], text: string, color: string, holes: MapPoint[][] = [], strong = false) => {
      const at = labelPoint(points, holes);
      pins.current.push(new lib.Marker({ element: nameTag(text, color, strong), anchor: 'center' }).setLngLat([at.lng, at.lat]).addTo(instance));
    };
    // Every name only while there are a few zones; with many, the selected one (and the one under the pointer) is named.
    for (const zone of shown) {
      if (shown.length <= ALL_LABELS_UP_TO || zone.id === selectedZoneId) {
        label(zone.points, zone.name, zone.tone === 'late' ? DRAFT.text : ZONE.text, zone.holes, zone.id === selectedZoneId);
      }
    }
    const pick = ['==', ['get', 'id'], selectedZoneId ?? ''] as never;
    if (instance.getLayer('zone-selected')) {
      instance.setFilter('zone-selected', pick);
      instance.setFilter('zone-selected-line', pick);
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
    const selected = shown.find((zone) => zone.id === selectedZoneId);
    const fitFor = fitToDraft
      ? draftPoints.length >= 3
        ? `draft-${fitKey}`
        : ''
      : selected
        ? `selected-${selected.id}`
        : [...shown.map((zone) => zone.id), ...riders.map((rider) => rider.id)].join(',');
    // Picking a zone always zooms to it, even after the user moved the map.
    if ((!userMoved.current || selected) && fitFor !== '' && fitFor !== fittedTo.current) {
      fittedTo.current = fitFor;
      const bounds = new lib.LngLatBounds();
      for (const point of fitToDraft ? draftPoints : selected ? selected.points : [...shown.flatMap((zone) => zone.points), ...riders]) {
        bounds.extend([point.lng, point.lat]);
      }
      instance.fitBounds(bounds, { padding: 48, maxZoom: 15 });
    }
  }, [map, zones, draft, riders, fitKey, canMove, fitToDraft, selectedZoneId]);

  // Runs after the fit above, so a searched address wins over zooming out to its zone.
  useEffect(() => {
    if (map && focus) {
      userMoved.current = true;
      map.map.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom ?? 16, speed: 1.6 });
    }
  }, [map, focus]);

  // The zone under the pointer: a light highlight and its name.
  useEffect(() => {
    if (!map) {
      return;
    }
    const { lib, map: instance } = map;
    hoverPin.current?.remove();
    hoverPin.current = null;
    const zone = hovered && hovered !== selectedZoneId ? zonesRef.current.find((row) => row.id === hovered) : undefined;
    if (instance.getLayer('zone-hover')) {
      instance.setFilter('zone-hover', ['==', ['get', 'id'], zone?.id ?? ''] as never);
    }
    if (zone && zone.points.length >= 3 && zonesRef.current.length > ALL_LABELS_UP_TO) {
      const at = labelPoint(zone.points, zone.holes);
      hoverPin.current = new lib.Marker({ element: nameTag(zone.name, ZONE.text, true), anchor: 'center' }).setLngLat([at.lng, at.lat]).addTo(instance);
    }
  }, [map, hovered, selectedZoneId, zones]);

  return (
    <div className={`relative isolate overflow-hidden rounded-[14px] bg-[#E6EEEA] ${className}`}>
      <div ref={host} className="h-full w-full" />
      {children}
    </div>
  );
}

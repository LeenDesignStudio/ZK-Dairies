'use client';

import { pointFromTile, tileOf } from '@zk/shared';
import { useEffect, useRef, useState } from 'react';

const ZOOM = 13;
const TILE = 256;

type Point = { lat: number; lng: number };
type Marker = { id: string; lat: number; lng: number; label: string };
type Shape = { id: string; name: string; points: Point[] };

export function StreetMap({
  call,
  center,
  points = [],
  markers = [],
  shapes = [],
  onPick,
}: {
  call: (path: string, init?: RequestInit) => Promise<Response>;
  center: Point;
  points?: Point[];
  markers?: Marker[];
  shapes?: Shape[];
  onPick?: (point: Point) => void;
}) {
  const board = useRef<HTMLButtonElement>(null);
  const [origin, setOrigin] = useState(center);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [credit, setCredit] = useState('');
  const [boardWidth, setBoardWidth] = useState(TILE * 3);
  const tile = tileOf(origin.lat, origin.lng, ZOOM);
  const startX = Math.floor(tile.x) - 1;
  const startY = Math.floor(tile.y) - 1;

  useEffect(() => {
    let active = true;
    const created: string[] = [];
    void (async () => {
      const info = await call('/ops/map');
      const body: unknown = await info.json().catch(() => null);
      if (active && typeof body === 'object' && body !== null && 'attribution' in body && typeof body.attribution === 'string') {
        setCredit(body.attribution);
      }
      const next: Record<string, string> = {};
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          const response = await call(`/ops/map-tiles/${ZOOM}/${startX + col}/${startY + row}`);
          if (!response.ok) {
            continue;
          }
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          created.push(url);
          next[`${col}-${row}`] = url;
        }
      }
      if (active) {
        setUrls(next);
      }
    })();
    return () => {
      active = false;
      for (const url of created) {
        URL.revokeObjectURL(url);
      }
    };
  }, [call, startX, startY]);

  useEffect(() => {
    setOrigin({ lat: center.lat, lng: center.lng });
  }, [center.lat, center.lng]);

  useEffect(() => {
    const node = board.current;
    if (!node) {
      return;
    }
    const measure = () => setBoardWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale = boardWidth / (TILE * 3);

  function place(point: Point): { left: number; top: number } {
    const at = tileOf(point.lat, point.lng, ZOOM);
    return { left: (at.x - startX) * TILE, top: (at.y - startY) * TILE };
  }

  return (
    <div className="grid gap-2">
      <button
        ref={board}
        type="button"
        className="relative aspect-square w-full max-w-[768px] overflow-hidden rounded-2xl border border-[#E2E9E5] bg-[#EAF5EE] text-start"
        onClick={(event) => {
          if (!onPick) {
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          const scaleX = rect.width / (TILE * 3);
          const scaleY = rect.height / (TILE * 3);
          const px = (event.clientX - rect.left) / scaleX;
          const py = (event.clientY - rect.top) / scaleY;
          onPick(pointFromTile(startX + px / TILE, startY + py / TILE, ZOOM));
        }}
      >
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: TILE * 3, height: TILE * 3, transform: `scale(${scale})` }}>
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => {
              const url = urls[`${col}-${row}`];
              return url ? (
                // The tile is a map image, not a content picture.
                <img key={`${col}-${row}`} alt="" className="absolute size-[256px] max-w-none" style={{ left: col * TILE, top: row * TILE }} src={url} />
              ) : null;
            }),
          )}
          <svg className="pointer-events-none absolute inset-0" width={TILE * 3} height={TILE * 3} aria-hidden="true">
            {shapes.map((shape) => {
              const placed = shape.points.map((point) => place(point));
              if (placed.length < 3) {
                return null;
              }
              const left = placed.reduce((sum, point) => sum + point.left, 0) / placed.length;
              const top = placed.reduce((sum, point) => sum + point.top, 0) / placed.length;
              return (
                <g key={shape.id}>
                  <polygon points={placed.map((point) => `${point.left},${point.top}`).join(' ')} fill="rgba(0,128,58,0.28)" stroke="#00803A" strokeWidth="2" />
                  <text x={left} y={top} textAnchor="middle" fill="#0E2218" fontSize="14" fontWeight="600">{shape.name}</text>
                </g>
              );
            })}
            {points.length > 1 ? (
              <polyline points={points.map((point) => { const at = place(point); return `${at.left},${at.top}`; }).join(' ')} fill="none" stroke="#C56A1A" strokeWidth="2" />
            ) : null}
          </svg>
          {points.map((point, index) => {
            const at = place(point);
            return <span key={`${point.lat}-${point.lng}-${index}`} className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00803A]" style={{ left: at.left, top: at.top }} />;
          })}
          {markers.map((marker) => {
            const at = place(marker);
            return (
              <span key={marker.id} className="absolute -translate-x-1/2 -translate-y-full rounded-md bg-[#0A4026] px-2 py-1 text-xs text-white" style={{ left: at.left, top: at.top }}>
                {marker.label}
              </span>
            );
          })}
        </div>
      </button>
      <div className="flex gap-2">
        <button type="button" className="rounded-lg border border-[#E2E9E5] bg-white px-3 py-1 text-sm" onClick={() => setOrigin((current) => ({ ...current, lat: current.lat + 0.01 }))}>N</button>
        <button type="button" className="rounded-lg border border-[#E2E9E5] bg-white px-3 py-1 text-sm" onClick={() => setOrigin((current) => ({ ...current, lat: current.lat - 0.01 }))}>S</button>
        <button type="button" className="rounded-lg border border-[#E2E9E5] bg-white px-3 py-1 text-sm" onClick={() => setOrigin((current) => ({ ...current, lng: current.lng - 0.01 }))}>W</button>
        <button type="button" className="rounded-lg border border-[#E2E9E5] bg-white px-3 py-1 text-sm" onClick={() => setOrigin((current) => ({ ...current, lng: current.lng + 0.01 }))}>E</button>
      </div>
      <p className="text-xs text-[#4A5A52]">{credit}</p>
    </div>
  );
}

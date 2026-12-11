/**
 * Vector street style in the design's palette: mint land, white roads,
 * soft green parks. Drawn by the browser from OpenStreetMap vector data,
 * so there are no map pictures.
 */
export const MAP_COLORS = {
  land: '#E6EEEA',
  park: '#D5E8D4',
  water: '#D2E4E8',
  building: '#DCE6E1',
  road: '#FFFFFF',
  label: '#96A49D',
} as const;

const TILES = 'https://tiles.openfreemap.org/planet';

const majorRoads = ['motorway', 'trunk', 'primary'];
const midRoads = ['secondary', 'tertiary'];

/** A MapLibre style object. Typed loosely so this package needs no map library. */
export const streetStyle = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    streets: {
      type: 'vector',
      url: TILES,
      attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
    },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': MAP_COLORS.land } },
    {
      id: 'park',
      type: 'fill',
      source: 'streets',
      'source-layer': 'park',
      paint: { 'fill-color': MAP_COLORS.park },
    },
    {
      id: 'green',
      type: 'fill',
      source: 'streets',
      'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]],
      paint: { 'fill-color': MAP_COLORS.park, 'fill-opacity': 0.7 },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'streets',
      'source-layer': 'water',
      paint: { 'fill-color': MAP_COLORS.water },
    },
    {
      id: 'building',
      type: 'fill',
      source: 'streets',
      'source-layer': 'building',
      minzoom: 15,
      paint: { 'fill-color': MAP_COLORS.building },
    },
    {
      id: 'road-minor',
      type: 'line',
      source: 'streets',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'street', 'residential']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.road,
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.5, 14, 2, 16, 6, 18, 14],
      },
    },
    {
      id: 'road-mid',
      type: 'line',
      source: 'streets',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', midRoads]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.road,
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 10, 1, 13, 4, 16, 12, 18, 24],
      },
    },
    {
      id: 'road-major',
      type: 'line',
      source: 'streets',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', majorRoads]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.road,
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 1.5, 13, 7, 16, 18, 18, 32],
      },
    },
    {
      id: 'road-name',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'transportation_name',
      minzoom: 14,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
      },
      paint: { 'text-color': MAP_COLORS.label, 'text-halo-color': MAP_COLORS.road, 'text-halo-width': 1 },
    },
  ],
} as const;

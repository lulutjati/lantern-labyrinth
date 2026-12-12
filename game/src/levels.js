// levels.js — the five depths of the labyrinth, shallow to sunken.
// Each depth is bigger, darker and hungrier than the last: more keys to
// fetch before the gate opens, more sentinels on patrol, less spare oil.

export const LEVELS = [
  {
    name: 'Mossgate', subtitle: 'where the ivy still remembers the sun',
    cols: 15, rows: 11, braid: 0.10, keys: 0, sentinels: 0,
    oil: 100, oilDrain: 0.55, gems: 6, flasks: 3, flares: 2, chalk: 6,
    parSeconds: 75,
    palette: {
      floor: '#1d2b22', floorAlt: '#223527', wall: '#3f6b4a', wallTop: '#5d9468',
      fog: '#060a07', accent: '#ffd166', glow: '#ffe9a8', ink: '#eaf5ec',
    },
  },
  {
    name: 'Emberdeep', subtitle: 'warm stone, and something pacing in it',
    cols: 19, rows: 13, braid: 0.09, keys: 1, sentinels: 1,
    oil: 100, oilDrain: 0.62, gems: 8, flasks: 4, flares: 2, chalk: 6,
    parSeconds: 110,
    palette: {
      floor: '#2b1d18', floorAlt: '#35231c', wall: '#7a4632', wallTop: '#a8663f',
      fog: '#0a0605', accent: '#ffb454', glow: '#ffd9a0', ink: '#fdf0e4',
    },
  },
  {
    name: 'Frostvault', subtitle: 'your breath charts the corridors',
    cols: 23, rows: 15, braid: 0.08, keys: 1, sentinels: 2,
    oil: 100, oilDrain: 0.70, gems: 10, flasks: 4, flares: 3, chalk: 8,
    parSeconds: 150,
    palette: {
      floor: '#16222e', floorAlt: '#1b2a3a', wall: '#3d637f', wallTop: '#6395b5',
      fog: '#05090e', accent: '#8fe3ff', glow: '#d8f6ff', ink: '#eaf7ff',
    },
  },
  {
    name: 'Violet Hollow', subtitle: 'the dark here has opinions',
    cols: 27, rows: 17, braid: 0.07, keys: 2, sentinels: 3,
    oil: 100, oilDrain: 0.78, gems: 12, flasks: 5, flares: 3, chalk: 8,
    parSeconds: 195,
    palette: {
      floor: '#211a33', floorAlt: '#281f40', wall: '#55407e', wallTop: '#7d5fb0',
      fog: '#080610', accent: '#e0aaff', glow: '#f3d9ff', ink: '#f4ecff',
    },
  },
  {
    name: 'The Sunken Crown', subtitle: 'one last door, and the way out beyond it',
    cols: 31, rows: 19, braid: 0.06, keys: 2, sentinels: 4,
    oil: 100, oilDrain: 0.86, gems: 14, flasks: 6, flares: 4, chalk: 10,
    parSeconds: 250,
    palette: {
      floor: '#26221a', floorAlt: '#2e2a20', wall: '#77683f', wallTop: '#a8935c',
      fog: '#0a0906', accent: '#ffe066', glow: '#fff3b0', ink: '#fffbe8',
    },
  },
];

export function levelByIndex(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}

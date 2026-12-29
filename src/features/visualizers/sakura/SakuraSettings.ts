export const shots = [
  'Wide',
  'Cinema',
  'Reflection',
  'Orbit',
  'Blossom',
  'Through petals',
  'Lantern',
  'Under tree',
  'Aerial',
  'Boat',
] as const;
export const skies = ['Clear', 'Mist', 'Rain', 'Downpour', 'Snow'] as const;
export const presets = [
  'Midnight Sakura',
  'Sakura Rain',
  'Golden Memories',
  'Silent Spring',
  'Festival of Lights',
  'Dreamscape',
  'Winter Sakura',
  'Crimson Autumn',
  'Celestial Lake',
  'After the Rain',
] as const;
export type Options = {
  preset: (typeof presets)[number];
  camera: (typeof shots)[number];
  weather: (typeof skies)[number];
  moon: number;
  wildlife: boolean;
  village: boolean;
  lakeside: boolean;
  festival: boolean;
  events: boolean;
  lyrics: boolean;
  shafts: boolean;
  storms: boolean;
  gestures: boolean;
  wind: number;
};
const base: Options = {
  preset: presets[0],
  camera: 'Wide',
  weather: 'Clear',
  moon: 1,
  wildlife: true,
  village: true,
  lakeside: false,
  festival: false,
  events: true,
  lyrics: true,
  shafts: true,
  storms: true,
  gestures: true,
  wind: 1,
};
const overrides: Partial<Options>[] = [
  {},
  { weather: 'Rain', camera: 'Reflection' },
  { camera: 'Cinema', lakeside: true },
  { events: false, storms: false, village: false, wind: 0.35 },
  { festival: true, camera: 'Boat' },
  { weather: 'Mist', camera: 'Orbit', moon: 0.56 },
  { weather: 'Snow', wind: 0.48 },
  { camera: 'Cinema', wind: 1.3 },
  { moon: 0.32, camera: 'Reflection' },
  { weather: 'Mist', wind: 0.65, lakeside: true },
];
const key = 'sonora.sakura.7';
function read(slot: string): Options {
  const options = { ...base };
  try {
    const data = JSON.parse(localStorage.getItem(slot) || '{}');
    for (const k of Object.keys(base) as (keyof Options)[]) {
      if (typeof data[k] === 'boolean' && typeof base[k] === 'boolean')
        Object.assign(options, { [k]: data[k] });
    }
    if (shots.includes(data.camera)) options.camera = data.camera;
    if (presets.includes(data.preset)) options.preset = data.preset;
    if (skies.includes(data.weather)) options.weather = data.weather;
    if (Number.isFinite(data.moon)) options.moon = Math.max(0, Math.min(1, data.moon));
    if (Number.isFinite(data.wind)) options.wind = Math.max(0, Math.min(2, data.wind));
  } catch {
    /* Session defaults for blocked storage. */
  }
  return options;
}
let options = read(key);
const listeners = new Set<() => void>();
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const settings = () => options;
export function save(slot = key + '.favourite', mode?: string) {
  try {
    localStorage.setItem(slot, JSON.stringify({ ...options, mode }));
    return true;
  } catch {
    return false;
  }
}
export function patch(change: Partial<Options>) {
  options = { ...options, ...change };
  save(key);
  listeners.forEach((fn) => fn());
}
export function recall() {
  try {
    const raw = localStorage.getItem(key + '.favourite');
    if (!raw) return null;
    const { mode } = JSON.parse(raw);
    patch(read(key + '.favourite'));
    return mode === 'day' || mode === 'night' ? (mode as 'day' | 'night') : 'auto';
  } catch {
    return null;
  }
}
export function applyPreset(preset: Options['preset']) {
  patch({
    ...base,
    ...overrides[presets.indexOf(preset)],
    preset,
    lyrics: options.lyrics,
    gestures: options.gestures,
  });
}
export const interaction = {
  yaw: 0,
  pitch: 0,
  gust: 0,
  light: 0,
  lyric: 0,
  event: '',
  wallpaper: false,
};

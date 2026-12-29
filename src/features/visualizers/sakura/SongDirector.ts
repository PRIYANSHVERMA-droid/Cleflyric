export type Section = 'idle' | 'intro' | 'verse' | 'build' | 'chorus' | 'bridge' | 'outro';
interface Line {
  text: string;
  startMs: number;
}
type Range = [number, number];
const refrains = new Map<string, Range[]>();

// Require two successive matching lines separated by at least 16 seconds.
// Keep only times, scoped to the currently mounted lyrics.
export function markRefrains(id: string, lines: readonly Line[]) {
  const pairs = new Map<string, number[]>();
  const ranges: Range[] = [];
  const keys = lines.map((l) => l.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  for (let i = 0; i + 1 < lines.length; ++i) {
    if (!keys[i] || !keys[i + 1] || lines[i + 1].startMs - lines[i].startMs > 12000) continue;
    const pair = keys[i] + ' ' + keys[i + 1];
    const list = pairs.get(pair) ?? [];
    list.push(i);
    pairs.set(pair, list);
  }
  for (const group of pairs.values()) {
    if (lines[group[group.length - 1]].startMs - lines[group[0]].startMs < 16000) continue;
    for (const i of group) {
      const start = lines[i].startMs;
      ranges.push([
        start,
        Math.min(start + 14000, lines[i + 2]?.startMs ?? lines[i + 1].startMs + 4000),
      ]);
    }
  }
  refrains.set(id, ranges);
  return () => {
    if (refrains.get(id) === ranges) refrains.delete(id);
  };
}

export class SongDirector {
  section: Section = 'idle';
  pulse = 0;
  swell = 0;
  bloom = 0;
  downbeat = false;
  private t = -1;
  private quick = 0;
  private slow = 0;
  private hold = 0;
  private cooldown = 0;
  private count = 0;
  private gap = 1;
  private track?: string;

  update(
    dt: number,
    id: string | undefined,
    ms: number,
    duration: number,
    active: boolean,
    live: boolean,
    hit: boolean,
    bar: boolean,
    energy: number,
    bass: number
  ) {
    const reset = this.track !== id || Math.abs(ms - this.t) > 1800 || ms < this.t - 350;
    this.downbeat = false;
    if (reset || !active) {
      this.track = id;
      this.count = this.hold = this.cooldown = this.pulse = this.swell = this.bloom = 0;
      this.section = 'idle';
      this.quick = this.slow = energy;
      this.gap = 1;
    }
    this.t = ms;
    if (!active) return;
    this.quick += (energy - this.quick) * (1 - Math.exp(-dt * 1.2));
    this.slow += (energy - this.slow) * (1 - Math.exp(-dt * 0.085));
    this.gap += dt;
    this.pulse *= Math.exp(-dt * 4);
    this.bloom *= Math.exp(-dt * 0.36);
    this.hold -= dt;
    this.cooldown -= dt;
    if (hit && this.gap > 0.23 && (!live || energy > 0.035)) {
      this.downbeat = live ? this.count++ % 4 === 0 : bar;
      this.pulse = (0.35 + 0.65 * bass) * (this.downbeat ? 1 : 0.65);
      this.gap = 0;
    }
    const t = duration > 0 ? ms / duration : 0;
    const ranges = refrains.get(id ?? '');
    const refrain = ranges?.some(([a, b]) => ms >= a && ms < b);
    const build = ranges?.some(([a]) => ms >= a - 5500 && ms < a);
    const lift = this.quick - this.slow;
    if (refrain || (live && lift > 0.135 && this.quick > 0.42 && ms > 9000)) this.hold = 5;
    const previous = this.section;
    this.section =
      t > 0.947
        ? 'outro'
        : this.hold > 0
          ? 'chorus'
          : build || (live && lift > 0.07)
            ? 'build'
            : ms < Math.min(11000, duration * 0.085 || 9000)
              ? 'intro'
              : t > 0.61 && t < 0.76 && (!live || lift < -0.04)
                ? 'bridge'
                : !live && !ranges?.length && ((t > 0.26 && t < 0.38) || (t > 0.77 && t < 0.91))
                  ? 'chorus'
                  : 'verse';
    const goal = { intro: 0.12, verse: 0.32, build: 0.72, chorus: 1, bridge: 0.18, outro: 0 }[
      this.section
    ];
    this.swell += (goal - this.swell) * (1 - Math.exp(-dt * 0.65));
    if (!reset && this.section === 'chorus' && previous !== 'chorus' && this.cooldown <= 0) {
      this.bloom = 1;
      this.cooldown = 18;
    }
  }
}

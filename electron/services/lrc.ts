export interface LyricLine {
  timeMs: number | null;
  text: string;
  wordTimings?: { startsMs: number[]; endMs?: number };
}

function millis(tag: RegExpMatchArray): number {
  return Number(tag[1]) * 60000 + Number(tag[2]) * 1000 + Number((tag[3] ?? '').padEnd(3, '0'));
}

// Enhanced LRC tags precede a word or syllable. Keep only the first cue
// in a word, and keep the optional closing timestamp separate.
function readWords(raw: string, lineMs: number) {
  const marks = new Map<number, number>();
  let text = '';
  let cursor = 0;
  for (const tag of raw.matchAll(/<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g)) {
    text += raw.slice(cursor, tag.index);
    marks.set(text.trimEnd().length, millis(tag));
    cursor = tag.index + tag[0].length;
  }
  text += raw.slice(cursor);
  const starts: number[] = [];
  if (marks.size) {
    for (const token of text.matchAll(/\S+/g)) {
      const at = marks.get(text.slice(0, token.index).trimEnd().length) ?? (starts.length ? NaN : lineMs);
      if (!Number.isFinite(at) || at < lineMs || at <= (starts.at(-1) ?? -1)) {
        return { text: text.trim() };
      }
      starts.push(at);
    }
  }
  const end = marks.get(text.trimEnd().length);
  return { text: text.trim(), starts, end };
}

export function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const offset = Number(lrcText.match(/^\[offset:\s*([+-]?\d+)\s*\]/im)?.[1]) || 0;
  for (const raw of lrcText.split(/\r?\n/)) {
    const tags = [...raw.matchAll(regex)];
    if (!tags.length) continue;
    const first = millis(tags[0]);
    const { text, starts, end } = readWords(raw.replace(regex, ''), first);
    if (!text) continue;
    for (const tag of tags) {
      const base = millis(tag) - offset;
      const line: LyricLine = { timeMs: Math.max(0, base), text };
      if (starts?.length) {
        const startsMs = starts.map((ms) => Math.max(0, ms - first + base));
        if (startsMs.every((ms, i) => i === 0 || ms > startsMs[i - 1])) {
          line.wordTimings = { startsMs };
          if (end !== undefined && end > starts[starts.length - 1]) {
            line.wordTimings.endMs = end - first + base;
          }
        }
      }
      lines.push(line);
    }
  }
  lines.sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0));
  const normalized: LyricLine[] = [];
  for (const line of lines) {
    const previous = normalized.at(-1);
    if (previous && previous.timeMs === line.timeMs) {
      if (previous.text !== line.text) {
        previous.text += ' ' + line.text;
        delete previous.wordTimings;
      }
    } else {
      normalized.push(line);
    }
  }
  return normalized;
}

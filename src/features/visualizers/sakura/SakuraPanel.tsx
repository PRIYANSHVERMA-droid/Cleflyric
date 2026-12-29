import { useEffect, useState, useSyncExternalStore } from 'react';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import { capture, record } from './SakuraInput';
import {
  applyPreset,
  interaction,
  patch,
  presets,
  recall,
  save,
  settings,
  shots,
  skies,
  subscribe,
  type Options,
} from './SakuraSettings';

const css = `
[data-sakura-wallpaper] main:has(.visual-engine-canvas) > :first-child ~ * { visibility:hidden!important; pointer-events:none!important }
[data-sakura-wallpaper] main:has(.visual-engine-canvas) > :first-child ~ * * { pointer-events:none!important }
.sakura-tools{position:absolute;right:20px;bottom:48px;z-index:20;pointer-events:auto;text-align:left;width:min(324px,94%);max-height:calc(100% - 56px);overflow:auto;overscroll-behavior:contain;padding:16px;color:#f6f1ed;background:rgba(9,19,35,.93);border:1px solid #f5d9e12e;border-radius:18px;box-shadow:0 14px 46px #02091766;backdrop-filter:blur(22px);font:13px/1.4 system-ui;scrollbar-width:thin;scrollbar-color:#f3d4cd55 transparent}
.sakura-tools header,.sakura-tools label,.sakura-tools footer {display:flex;align-items:center;justify-content:space-between;gap:8px}
.sakura-tools h3{font:500 24px Georgia,serif;color:#fff0e8;margin:0}
.sakura-tools label{margin:6px 0;min-height:23px}
.sakura-tools hr{border:0;border-top:1px solid #ffffff21;margin:12px 0}
.sakura-tools select,.sakura-tools button{color:#f4e7de;background:#ffffff0d;border:1px solid #ffffff24;border-radius:9px;cursor:pointer;padding:6px 8px;font-size:12px}
.sakura-tools select{width:62%;background:#223045}
.sakura-tools button:hover,.sakura-tools button:focus-visible{background:#643c51}
.sakura-tools input{accent-color:#f0b4bf;cursor:pointer}
.sakura-tools input[type=range]{width:59%}
.sakura-tools button:disabled{opacity:.45;cursor:default}
.sakura-tools p{font-size:11px;line-height:1.5;color:#bcc6d3;margin:7px 0}
.sakura-tools footer{flex-wrap:wrap;margin-top:7px;justify-content:flex-start;gap:5px}
.sakura-tools .sakura-switches{display:grid;grid-template-columns:1fr 1fr;gap:0 19px}
.sakura-tools .sakura-switches label{font-size:12px;margin:1px 0;cursor:pointer}
`;
const features = {
  lakeside: 'Lakeside',
  wildlife: 'Wildlife',
  village: 'Village',
  festival: 'Lanterns',
  shafts: 'Light shafts',
  storms: 'Petal storms',
  events: 'Rare events',
  gestures: 'Mouse effects',
  lyrics: 'Lyrics',
};
export function SakuraPanel({ day }: { day: boolean }) {
  const opt = useSyncExternalStore(subscribe, settings);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('View');
  const [note, setNote] = useState('');
  const [recording, setRecording] = useState(false);
  const [canStop, setCanStop] = useState(false);
  const mode = useCleflyricStore((s) => s.sakuraTimeOverride);
  const setTime = useCleflyricStore((s) => s.setSakuraTimeOverride);
  const sync = useCleflyricStore((s) => s.beatSync);
  const beat = useCleflyricStore((s) => s.setBeatSync);
  const reduced = useCleflyricStore((s) => s.settings.reducedMotion);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  function preset(name: Options['preset']) {
    applyPreset(name);
    setTime(
      ['Golden Memories', 'Silent Spring', 'Winter Sakura', 'Crimson Autumn', 'After the Rain'].includes(
        name
      )
        ? 'day'
        : 'night'
    );
    interaction.yaw = interaction.pitch = 0;
  }
  function film() {
    if (recording) {
      if (capture.recorder?.state === 'recording') capture.recorder.stop();
      return;
    }
    if (
      record(
        (ok) => {
          setCanStop(false);
          setRecording(false);
          setNote(ok ? 'Clip ready · WebM' : 'No frames recorded.');
        },
        () => setCanStop(true)
      )
    ) {
      setRecording(true);
      setNote('Recording the scene only, without audio.');
    } else setNote('Video capture unavailable.');
  }
  return (
    <>
      <style>{css}</style>
      <button
        type="button"
        data-sakura-panel=""
        aria-expanded={open}
        aria-label="Scene settings"
        style={{
          position: 'absolute',
          right: 194,
          bottom: 12,
          pointerEvents: 'auto',
          fontSize: 11,
          letterSpacing: '.045em',
          borderRadius: 22,
          border: '1px solid #b3acb355',
          padding: '4px 12px',
          cursor: 'pointer',
          background: day ? '#f8ede7bf' : '#08172abf',
          color: day ? '#41182c' : '#f6dfd6',
        }}
        onClick={() => setOpen(!open)}
      >
        {recording ? '● REC' : 'Scene'}
      </button>
      {open && (
        <div role="dialog" aria-label="Sakura scene" data-sakura-panel="" className="sakura-tools">
          <header>
            <h3>Stillwater</h3>
            <button onClick={() => setOpen(false)} aria-label="Close settings">
              Close
            </button>
          </header>
          <footer>
            {['View', 'Effects', 'Capture'].map((name) => (
              <button
                key={name}
                style={{ flex: 1, backgroundColor: name === tab ? '#853f55' : undefined }}
                aria-pressed={name === tab}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </footer>
          {tab === 'View' && (
            <>
              <p>Drag to reframe. Click the lake or the stone lantern.</p>
              <label>
                Preset
                <select
                  aria-label="Preset"
                  value={opt.preset}
                  onChange={(e) => preset(e.target.value as Options['preset'])}
                >
                  {presets.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Camera
                <select
                  aria-label="Camera"
                  value={opt.camera}
                  onChange={(e) => patch({ camera: e.target.value as Options['camera'] })}
                >
                  {shots.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Weather
                <select
                  aria-label="Weather"
                  value={opt.weather}
                  onChange={(e) => patch({ weather: e.target.value as Options['weather'] })}
                >
                  {skies.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Moon phase
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".02"
                  value={opt.moon}
                  onChange={(e) => patch({ moon: e.target.valueAsNumber })}
                />
              </label>
              <label>
                Wind
                <input
                  type="range"
                  min="0"
                  max="2"
                  step=".05"
                  value={opt.wind}
                  onChange={(e) => patch({ wind: e.target.valueAsNumber })}
                />
              </label>
              <footer>
                <button
                  onClick={() => {
                    interaction.yaw = interaction.pitch = 0;
                    patch({ camera: 'Wide' });
                  }}
                >
                  Reset view
                </button>
                <button
                  onClick={() =>
                    setNote(save(undefined, mode) ? 'Saved on this device.' : 'Storage unavailable.')
                  }
                >
                  Save scene
                </button>
                <button
                  onClick={() => {
                    const saved = recall();
                    if (saved) setTime(saved);
                    setNote(saved ? 'Scene restored.' : 'Save a scene first.');
                  }}
                >
                  Recall
                </button>
              </footer>
              <p role="status">{note}</p>
            </>
          )}
          {tab === 'Effects' && (
            <>
              <label>
                Beat sync
                <input type="checkbox" checked={sync} onChange={(e) => beat(e.target.checked)} />
              </label>
              <div className="sakura-switches">
                {(Object.keys(features) as (keyof typeof features)[]).map((k) => (
                  <label key={k}>
                    {features[k]}
                    <input
                      type="checkbox"
                      checked={opt[k]}
                      onChange={(e) =>
                        patch(
                          k === 'lakeside' && e.target.checked
                            ? { village: true, lakeside: true }
                            : { [k]: e.target.checked }
                        )
                      }
                    />
                  </label>
                ))}
              </div>
              <hr />
              {reduced ? (
                <p>Reduced motion is on. Camera drift, bursts and gestures are paused.</p>
              ) : (
                <footer>
                  {['Shooting star', 'Fireworks', 'Koi jump', 'Petal storm'].map((s) => (
                    <button
                      key={s}
                      disabled={s === 'Koi jump' && !opt.wildlife}
                      onClick={() => {
                        interaction.event = s;
                        setOpen(false);
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </footer>
              )}
              <p>Lakeside adds a boat, train and falls to the village.</p>
            </>
          )}
          {tab === 'Capture' && (
            <>
              <p>
                Save a still or a silent WebM clip. Player controls and lyrics stay out of the frame.
              </p>
              <footer>
                <button
                  onClick={() => {
                    capture.photo = true;
                    setNote('Snapshot requested · PNG');
                  }}
                >
                  Snapshot
                </button>
                <button disabled={recording && !canStop} onClick={film}>
                  {recording ? 'Stop clip' : '15s clip'}
                </button>
                <button
                  onClick={() => {
                    setOpen(false);
                    interaction.wallpaper = true;
                    document.documentElement.setAttribute('data-sakura-wallpaper', '');
                  }}
                >
                  Wallpaper
                </button>
              </footer>
              <p>Press Esc or double-click to exit wallpaper view.</p>
              <p role="status">{note}</p>
            </>
          )}
        </div>
      )}
    </>
  );
}

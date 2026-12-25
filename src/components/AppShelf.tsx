import { useEffect, useState } from 'react';
import { Focusable } from '../tv/focus';
import { listApps, listInputs, launchApp, openSettings, tvSettings, type TVApp, type TVInput } from '../tv/webos';

/*
 * The app shelf: the TV's own apps as glass tiles, plus the antenna/HDMI
 * inputs. This is the heart of every BaseMyTV app — reuse it as-is or restyle.
 */

function AppTile({ app, onOpen }: { app: TVApp; onOpen: (a: TVApp) => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <Focusable className="tile" onSelect={() => onOpen(app)}>
      <div className="tile-icon" style={{ background: app.color || '#1c1c1e' }}>
        {app.icon && !failed ? (
          <img src={app.icon} alt="" draggable={false} onError={() => setFailed(true)} />
        ) : (
          <span className="tile-letter">{(app.title || '?').trim().charAt(0).toUpperCase()}</span>
        )}
      </div>
      <div className="tile-title">{app.title}</div>
    </Focusable>
  );
}

function InputTile({ input, onOpen }: { input: TVInput; onOpen: (i: TVInput) => void }) {
  const label = input.label || (input.key === 'live' ? 'Live TV' : input.key.toUpperCase());
  return (
    <Focusable className={'tile tile-input' + (input.connected ? '' : ' tile-off')} onSelect={() => onOpen(input)}>
      <div className="tile-icon tile-icon-input">
        <span className="tile-symbol">{input.symbol === 'live_tv' ? '📺' : '🔌'}</span>
      </div>
      <div className="tile-title">{label}</div>
    </Focusable>
  );
}

export function AppShelf({
  inputs,
  onOpenApp,
  onOpenInput,
  extra,
}: {
  inputs?: TVInput[];
  onOpenApp?: (app: TVApp) => void;
  onOpenInput?: (input: TVInput) => void;
  /** Extra focusable tiles rendered after the apps (settings, your features...). */
  extra?: React.ReactNode;
}) {
  const [apps, setApps] = useState<TVApp[]>([]);

  useEffect(() => {
    let alive = true;
    listApps().then((list) => {
      if (alive) setApps(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  const openApp = (a: TVApp) => (onOpenApp ? onOpenApp(a) : launchApp(a.id));
  const openInput = (i: TVInput) => {
    if (onOpenInput) onOpenInput(i);
    else launchApp(i.id);
  };

  return (
    <section className="shelf">
      <div className="shelf-row">
        {(inputs || []).map((i) => (
          <InputTile key={i.id} input={i} onOpen={openInput} />
        ))}
        {apps.map((a) => (
          <AppTile key={a.id} app={a} onOpen={openApp} />
        ))}
        <Focusable className="tile" onSelect={() => tvSettings()}>
          <div className="tile-icon" style={{ background: '#3A3A3C' }}>
            <span className="tile-symbol">⚙</span>
          </div>
          <div className="tile-title">Settings</div>
        </Focusable>
        {extra}
      </div>
    </section>
  );
}

export { listApps, listInputs, launchApp, openSettings };
export type { TVApp, TVInput };

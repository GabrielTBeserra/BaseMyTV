/*
 * BaseMyTV — the TV's side of a webOS app.
 * Ported from free-my-tv-upstream's web/tv.js (MIT), focused 100% on LG webOS.
 * Talks to the TV's service bus (Luna) — the same calls LG's launcher makes —
 * with an SSAP WebSocket fallback for webOS 6+ Developer Mode apps that lose
 * listLaunchPoints. Plain ES5-style code on purpose: webOS 3/4 run Chromium
 * from 2015-2017 and can't parse newer syntax inside the .ipk.
 */

export interface TVApp {
  id: string;
  title: string;
  icon: string;
  color: string;
}

export interface TVInput {
  id: string;
  key: string;
  label: string | null;
  symbol: string;
  connected: boolean;
}

export interface TVLaunchParams {
  [key: string]: unknown;
}

type Done<T> = (result: T | null) => void;

/* eslint-disable @typescript-eslint/no-explicit-any */
const w: any = typeof window !== 'undefined' ? window : {};
const IS_WEBOS = typeof w.PalmServiceBridge !== 'undefined';

const calls: any[] = []; // a bridge is collected if nothing holds it before its reply arrives

/** One Luna call; done(result) with null on failure. */
function luna(uri: string, params: Record<string, unknown> | null, done: Done<Record<string, any>>): void {
  if (!IS_WEBOS) {
    if (done) setTimeout(() => done(null), 0);
    return;
  }
  const bridge = new w.PalmServiceBridge();
  calls.push(bridge);
  let finished = false;
  bridge.onservicecallback = function (message: string) {
    if (finished) return;
    finished = true;
    const i = calls.indexOf(bridge);
    if (i >= 0) calls.splice(i, 1);
    let result: any = null;
    try {
      result = JSON.parse(message);
    } catch (e) {
      /* ignore */
    }
    if (done) done(result && result.returnValue !== false ? result : null);
  };
  bridge.call(uri, JSON.stringify(params || {}));
}

// webOS 6 gives Developer Mode apps only the "public" group, which leaves out listLaunchPoints. There the list comes
// from the TV's remote control API on 127.0.0.1:3000 (the one LG's phone app uses), which takes file:// pages.
// The TV asks once to allow it; the key it gives back is kept.
const SSAP_KEY = 'basemytv.ssapKey';
const SSAP_REFUSED = 'basemytv.ssapRefused';

/** One call to the remote control API; done(result) with null on failure. */
function ssap(uri: string, done: Done<Record<string, any>>): void {
  if (typeof w.WebSocket === 'undefined') {
    done(null);
    return;
  }
  let ws: WebSocket | null = null;
  let finished = false;
  let key: string | null = null;
  const timer = setTimeout(() => finish(null), 90000); // time to answer the TV's prompt
  function finish(result: Record<string, any> | null) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    try {
      ws && ws.close();
    } catch (e) {
      /* ignore */
    }
    done(result);
  }
  try {
    key = localStorage.getItem(SSAP_KEY);
  } catch (e) {
    /* ignore */
  }
  try {
    ws = new WebSocket('ws://127.0.0.1:3000');
  } catch (e) {
    finish(null);
    return;
  }
  ws.onopen = function () {
    const payload: Record<string, unknown> = {
      forcePairing: false,
      pairingType: 'PROMPT',
      manifest: { manifestVersion: 1, appVersion: '1.0', permissions: ['READ_INSTALLED_APPS'] },
    };
    if (key) payload['client-key'] = key;
    ws!.send(JSON.stringify({ type: 'register', id: 'register', payload: payload }));
  };
  ws.onmessage = function (event: MessageEvent) {
    let m: any = null;
    try {
      m = JSON.parse(event.data);
    } catch (e) {
      /* ignore */
    }
    if (!m) return;
    if (m.type === 'registered') {
      try {
        localStorage.setItem(SSAP_KEY, m.payload['client-key']);
      } catch (e) {
        /* ignore */
      }
      ws!.send(JSON.stringify({ type: 'request', id: 'call', uri: 'ssap://' + uri }));
    } else if (m.id === 'call' || m.type === 'error') {
      if (m.id === 'register' && m.type === 'error') {
        try {
          localStorage.setItem(SSAP_REFUSED, '1'); // the person said no on the TV
        } catch (e) {
          /* ignore */
        }
      }
      finish(m.type !== 'error' && m.payload && m.payload.returnValue !== false ? m.payload : null);
    }
  };
  ws.onerror = ws.onclose = function () {
    finish(null);
  };
}

// LG inputs: the antenna and the four HDMI ports, with the apps LG opens for them.
const INPUTS: Array<{ id: string; key: string; label: string | null; symbol: string }> = [
  { id: 'com.webos.app.livetv', key: 'live', label: null, symbol: 'live_tv' },
  { id: 'com.webos.app.hdmi1', key: 'hdmi1', label: 'HDMI 1', symbol: 'hdmi' },
  { id: 'com.webos.app.hdmi2', key: 'hdmi2', label: 'HDMI 2', symbol: 'hdmi' },
  { id: 'com.webos.app.hdmi3', key: 'hdmi3', label: 'HDMI 3', symbol: 'hdmi' },
  { id: 'com.webos.app.hdmi4', key: 'hdmi4', label: 'HDMI 4', symbol: 'hdmi' },
];

// Not shown among LG's apps: the inputs above, LG's own home and launchers.
const HIDDEN = /^(com\.webos\.app\.(livetv|hdmi\d|home|homeconnect|discovery|launcher)|com\.webos\.app\.inputpicker)$/;

// Newer webOS (11 tested) denies listLaunchPoints to Developer Mode apps, but still answers getAppLoadStatus for
// one app id: these are checked one by one there. Their icons can't be read, so the shelf shows their names.
// Extend this list with your own app ids for better detection on webOS 6+.
const KNOWN: Array<[string, string]> = [
  ['netflix', 'Netflix'],
  ['youtube.leanback.v4', 'YouTube'],
  ['amazon', 'Prime Video'],
  ['com.disney.disneyplus-prod', 'Disney+'],
  ['com.wbd.stream', 'HBO Max'],
  ['com.hbo.hbomax', 'Max'],
  ['com.apple.appletv', 'Apple TV'],
  ['hulu', 'Hulu'],
  ['com.peacock.tv', 'Peacock'],
  ['globoplaywebos', 'Globoplay'],
  ['spotify-beehive', 'Spotify'],
  ['com.crunchyroll.webapp', 'Crunchyroll'],
  ['com.webos.app.browser', 'Web Browser'],
];

function knownApps(done: (apps: TVApp[]) => void): void {
  const found: Array<TVApp | undefined> = [];
  let left = KNOWN.length;
  let sent = false;
  function finish() {
    if (sent) return;
    sent = true;
    done(found.filter((x): x is TVApp => !!x));
  }
  setTimeout(finish, 5000); // an id that never answers doesn't hold the rest
  KNOWN.forEach(function (k, i) {
    luna('luna://com.webos.applicationManager/getAppLoadStatus', { appId: k[0] }, function (res) {
      if (res && res.exist) found[i] = { id: k[0], title: k[1], icon: '', color: '' };
      if (--left === 0) finish();
    });
  });
}

let self = 'org.webos.basemytv';
if (w.PalmSystem && w.PalmSystem.identifier) self = w.PalmSystem.identifier.split(' ')[0];

/** The platform this code is running on: 'webos' on a TV, 'browser' everywhere else. */
export const TV_PLATFORM: 'webos' | 'browser' = IS_WEBOS ? 'webos' : 'browser';
export const IS_TV = TV_PLATFORM === 'webos';

function listFromLaunchPoints(res: Record<string, any>): TVApp[] {
  const out: TVApp[] = [];
  const points = res && res.launchPoints ? res.launchPoints : [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!p.id || p.id === self || HIDDEN.test(p.id)) continue;
    out.push({
      id: p.id,
      title: p.title || p.id,
      icon: p.largeIcon || p.icon || '',
      color: p.bgColor || p.iconColor || '',
    });
  }
  return out;
}

/** Installed apps, as the TV's launcher lists them. */
export function tvApps(done: (apps: TVApp[]) => void): void {
  if (!IS_WEBOS) {
    // Browser preview: a sample shelf so the UI can be developed on a computer.
    const SAMPLE: Array<[string, string, string]> = [
      ['netflix', 'Netflix', '#E50914'],
      ['youtube.leanback.v4', 'YouTube', '#FF0033'],
      ['amazon', 'Prime Video', '#1A98FF'],
      ['com.webos.app.browser', 'Web Browser', '#3A7BD5'],
      ['com.palm.app.settings', 'Settings', '#8E8E93'],
    ];
    done(SAMPLE.map((s) => ({ id: s[0], title: s[1], icon: '', color: s[2] })));
    return;
  }
  luna('luna://com.webos.applicationManager/listLaunchPoints', {}, function (res) {
    if (res) {
      done(listFromLaunchPoints(res));
      return;
    }
    // Denied to Developer Mode apps (webOS 6 and newer): once the TV has allowed the remote control API, it lists
    // every app with its icon; until then, the known apps the TV says it has, while the TV asks once (an answer
    // only counts from the next load on, and a "no" isn't asked again).
    let paired = false;
    let refused = false;
    try {
      paired = !!localStorage.getItem(SSAP_KEY);
      refused = !!localStorage.getItem(SSAP_REFUSED);
    } catch (e) {
      /* ignore */
    }
    if (paired) {
      ssap('com.webos.applicationManager/listLaunchPoints', function (res2) {
        if (res2) done(listFromLaunchPoints(res2));
        else knownApps(done);
      });
      return;
    }
    knownApps(done);
    if (!refused) ssap('com.webos.applicationManager/listLaunchPoints', function () {});
  });
}

/** Opens an app (or an input); done(ok). */
export function tvLaunch(id: string, params: TVLaunchParams | null, done?: (ok: boolean) => void): void {
  if (!IS_WEBOS) {
    if (done) setTimeout(() => done(true), 0);
    return;
  }
  luna(
    'luna://com.webos.applicationManager/launch',
    params ? { id: id, params: params } : { id: id },
    function (res) {
      if (done) done(!!res);
    }
  );
}

/** The antenna and HDMI inputs; `connected` when the TV says a device is on (when it tells). */
export function tvInputs(done: (inputs: TVInput[]) => void): void {
  const list: TVInput[] = INPUTS.map((x) => ({
    id: x.id,
    key: x.key,
    label: x.label,
    symbol: x.symbol,
    connected: true,
  }));
  if (!IS_WEBOS) {
    list[2].connected = false;
    list[3].connected = false;
    list[4].connected = false;
    done(list);
    return;
  }
  luna('luna://com.webos.service.eim/getAllInputStatus', {}, function (res) {
    const devices = res && res.devices ? res.devices : null;
    if (devices) {
      for (let i = 1; i < list.length; i++) {
        for (let j = 0; j < devices.length; j++) {
          const d = devices[j];
          if (d.appId !== list[i].id) continue;
          list[i].connected = d.connected !== false;
          // A name the person gave the input on the TV ("PS5"), if any.
          if (d.label && !/^hdmi\s*\d$/i.test(d.label)) list[i].label = d.label;
        }
      }
    }
    done(list);
  });
}

/** The TV's own settings; done(ok). */
export function tvSettings(done?: (ok: boolean) => void): void {
  if (!IS_WEBOS) {
    if (done) setTimeout(() => done(true), 0);
    return;
  }
  tvLaunch('com.palm.app.settings', null, done);
}

/** Back on the first screen: back to wherever the person came from. */
export function tvBack(): void {
  if (w.PalmSystem && w.PalmSystem.platformBack) w.PalmSystem.platformBack();
}

/** The TV's time zone ("America/Sao_Paulo"), or ''. */
export function tvZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch (e) {
    return '';
  }
}

/** Key codes: the arrows, OK and the TV's Back (LG 461). */
export const TV_KEYS = {
  left: 37,
  up: 38,
  right: 39,
  down: 40,
  ok: 13,
  back: 461,
};

// MARK: - Promise wrappers for React code

export function listApps(): Promise<TVApp[]> {
  return new Promise((resolve) => tvApps(resolve));
}
export function listInputs(): Promise<TVInput[]> {
  return new Promise((resolve) => tvInputs(resolve));
}
export function launchApp(id: string, params: TVLaunchParams | null = null): Promise<boolean> {
  return new Promise((resolve) => tvLaunch(id, params, resolve));
}
export function openSettings(): Promise<boolean> {
  return new Promise((resolve) => tvSettings(resolve));
}

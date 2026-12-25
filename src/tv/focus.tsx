import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';
import { IS_TV, TV_KEYS, tvBack } from './webos';

/*
 * Spatial focus navigation for TV remotes (D-pad arrows and the Magic Remote's
 * pointer/scroll). Every <Focusable> registers its DOM node; arrow keys move a
 * single focus ring to the nearest element in that direction, OK/Enter activates
 * it, and the TV's Back key (461) goes back — or runs an app-level handler.
 */

interface FocusCtx {
  register: (el: HTMLElement) => () => void;
  setBackHandler: (fn: (() => void) | null) => void;
}

const Ctx = createContext<FocusCtx>({ register: () => () => {}, setBackHandler: () => {} });

interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
  cx: number;
  cy: number;
}

function rectOf(el: HTMLElement): Rect | null {
  if (!el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}

/** Nearest element in `dir` from `from`, scoring distance + perpendicular offset. */
function nearest(from: Rect, candidates: Array<{ el: HTMLElement; r: Rect }>, dir: 'left' | 'right' | 'up' | 'down') {
  let best: { el: HTMLElement; score: number } | null = null;
  for (const c of candidates) {
    const d =
      dir === 'left'
        ? { primary: from.l - c.r.r, perp: Math.abs(from.cy - c.r.cy) }
        : dir === 'right'
          ? { primary: c.r.l - from.r, perp: Math.abs(from.cy - c.r.cy) }
          : dir === 'up'
            ? { primary: from.t - c.r.b, perp: Math.abs(from.cx - c.r.cx) }
            : { primary: c.r.t - from.b, perp: Math.abs(from.cx - c.r.cx) };
    if (d.primary <= 0) continue; // must be strictly in that direction
    const score = d.primary + d.perp * 2;
    if (!best || score < best.score) best = { el: c.el, score };
  }
  return best ? best.el : null;
}

export function FocusProvider({ children }: { children: React.ReactNode }) {
  const nodes = useRef(new Set<HTMLElement>());
  const focused = useRef<HTMLElement | null>(null);
  const backHandler = useRef<(() => void) | null>(null);

  const register = useCallback((el: HTMLElement) => {
    nodes.current.add(el);
    return () => {
      nodes.current.delete(el);
      if (focused.current === el) focused.current = null;
    };
  }, []);

  const setBackHandler = useCallback((fn: (() => void) | null) => {
    backHandler.current = fn;
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Don't steal keys from text inputs.
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;

      const code = e.keyCode || e.which;
      const dir =
        code === TV_KEYS.left || code === 37
          ? 'left'
          : code === TV_KEYS.up || code === 38
            ? 'up'
            : code === TV_KEYS.right || code === 39
              ? 'right'
              : code === TV_KEYS.down || code === 40
                ? 'down'
                : null;

      if (dir) {
        e.preventDefault();
        const items = Array.from(nodes.current)
          .map((el) => ({ el, r: rectOf(el) }))
          .filter((x): x is { el: HTMLElement; r: Rect } => !!x.r && !(x.el as HTMLElement).hasAttribute('disabled'));
        if (!items.length) return;
        const from = focused.current ? rectOf(focused.current) : null;
        let next: HTMLElement | null = null;
        if (from) {
          next = nearest(from, items, dir);
        }
        // Wrap around: if nothing is strictly in that direction, pick the extreme element.
        if (!next) {
          next = items.reduce((a, b) => {
            if (dir === 'left') return a.r.l < b.r.l ? a : b;
            if (dir === 'right') return a.r.r > b.r.r ? a : b;
            if (dir === 'up') return a.r.t < b.r.t ? a : b;
            return a.r.b > b.r.b ? a : b;
          }).el;
        }
        focused.current = next;
        next.classList.add('tv-focused');
        // Remove the ring from siblings.
        for (const el of nodes.current) if (el !== next) el.classList.remove('tv-focused');
        next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }

      if (code === TV_KEYS.ok || code === 13 || code === 32) {
        e.preventDefault();
        const el = focused.current;
        if (el) el.click();
        return;
      }

      if (code === TV_KEYS.back || code === 8 || code === 27) {
        e.preventDefault();
        if (backHandler.current) backHandler.current();
        else tvBack();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Focus the first element once everything mounts.
  useEffect(() => {
    const id = setTimeout(() => {
      const first = Array.from(nodes.current).find((el) => rectOf(el));
      if (first && !focused.current) {
        focused.current = first;
        first.classList.add('tv-focused');
      }
    }, 50);
    return () => clearTimeout(id);
  }, []);

  return <Ctx.Provider value={{ register, setBackHandler }}>{children}</Ctx.Provider>;
}

export function useFocusContext() {
  return useContext(Ctx);
}

interface FocusableProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Called on OK/Enter/click. Defaults to the element's click(). */
  onSelect?: () => void;
  /** Extra class while focused (default 'tv-focused' is always applied). */
  focusClass?: string;
  children?: React.ReactNode;
}

/** A focusable TV element: registers with the spatial nav, shows the focus ring. */
export function Focusable({
  onSelect,
  onClick,
  className = '',
  focusClass = 'tv-focused',
  children,
  ...rest
}: FocusableProps) {
  const { register } = useContext(Ctx);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return register(el);
  }, [register]);

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={-1}
      className={'tv-focusable ' + className}
      onClick={(e) => {
        onSelect ? onSelect() : onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

/** True when running inside a real TV (vs. browser preview). */
export { IS_TV };

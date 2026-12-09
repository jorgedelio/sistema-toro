// --- Component ---
"use client";

import {
  useCallback, useEffect, useId, useRef, useState,
  type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject,
} from "react";

/**
 * Liquid Glass Spotlight Navigation. MIT. Troy Lorents / AutomateFlows.
 *
 * A horizontal glass top bar with two separate signals. A marker sits under the
 * committed destination and only moves when you navigate. A light on the bar's top
 * edge follows the pointer or keyboard focus, throws a beam down through the glass
 * and brightens the items it passes. Leave the bar and the light returns to the
 * marker and dims.
 *
 * - Set `activeId` from your router. Items are real links; a tap selects directly.
 * - Labels sit beside each icon. When the bar runs out of room they collapse to
 *   icons and the label rides under the light instead.
 * - With `beamStrength={0}` the marker still identifies the current page.
 * - The bar is smoked glass in light and dark so the beam always reads. Brand it
 *   with `accent`, `beam` and `glass.tint`.
 * - No runtime dependencies besides React.
 */

type SpotlightItem = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  /** Shown as a dot and read aloud, for example "2 open incidents". */
  badge?: string;
};

type SpotlightGlass = {
  /** Backdrop blur in px. 0 to 40. Default 6: clear smoked glass. Raise it for frosted glass. */
  blur?: number;
  /** How much of the tint fills the glass. 0.3 to 0.95. Default 0.8. */
  opacity?: number;
  /** Backdrop saturation. 0.5 to 2. Default 1.5. */
  saturation?: number;
  /** Any CSS color. Defaults to smoked glass in both schemes. */
  tint?: string;
  /** Specular rim strength. 0 to 1. Default 1. */
  edge?: number;
  /** Edge refraction in px, Chromium only. 0 to 60. Default 18. */
  distortion?: number;
};

type LiquidGlassSpotlightNavigationProps = {
  items: SpotlightItem[];
  /** Set apart at the end of the bar, after a divider. */
  secondaryItems?: SpotlightItem[];
  /** The current destination. */
  activeId?: string;
  /** Accessible name of the navigation landmark. */
  label?: string;
  /** Brightness of the light. 0 to 1.5. Default 1. */
  beamStrength?: number;
  /** Alias of `beamStrength`, kept for earlier versions. */
  effectIntensity?: number;
  /** Set false to keep the light on the marker and move it only for keyboard focus. */
  followPointer?: boolean;
  /**
   * "auto" shows labels beside icons and collapses to icons when the bar is narrow.
   * "always" keeps labels. "icons" always collapses; the label then rides under the light.
   */
  labels?: "auto" | "always" | "icons";
  /** Where the bar sits inside its container. Default "center". */
  align?: "start" | "center" | "end";
  glass?: SpotlightGlass;
  /** Force a scheme. Omit to follow the host theme. */
  theme?: "light" | "dark";
  /** Marker color. Defaults to white, like the light. */
  accent?: string;
  /** Light color. Defaults to white. */
  beam?: string;
  /** Set false to stop the light from gliding. Reduced-motion users never get it. */
  motion?: boolean;
  /** For client routers. Call event.preventDefault() to take over the navigation. */
  onNavigate?: (item: SpotlightItem, event: MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
  style?: CSSProperties;
};

const clamp = (value: number | undefined, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const styles = `
.lgs {
  /* The bar is smoked glass in both schemes, so the light always has something to cut through. */
  --lgs-light: light-dark(Canvas, CanvasText);
  --lgs-shade: light-dark(CanvasText, Canvas);
  --lgs-ink: var(--lgs-light);
  --lgs-accent: var(--lgs-light);
  --lgs-beam: var(--lgs-light);
  --lgs-tint: color-mix(in srgb, var(--lgs-shade) 88%, var(--lgs-light));
  --lgs-alert: var(--color-destructive, #e5484d);
  /* Without the refraction filter, clear glass is only a hole, so it falls back to frost. */
  --lgs-frost: max(var(--lgs-blur), 14px);
  --lgs-fill: max(var(--lgs-opacity), .84);
  --lgs-x: 0px;
  --lgs-y: 26px;
  --lgs-power: 0;
  container: lgs / inline-size;
  position: relative;
  box-sizing: border-box;
  display: flex;
  justify-content: center;
  inline-size: 100%;
  color: var(--lgs-ink);
  font: inherit;
}
.lgs[data-align="start"] { justify-content: flex-start; }
.lgs[data-align="end"] { justify-content: flex-end; }
.lgs[data-theme="light"] { color-scheme: light; }
.lgs[data-theme="dark"] { color-scheme: dark; }
.lgs[data-lensed] { --lgs-frost: var(--lgs-blur); --lgs-fill: var(--lgs-opacity); }
.lgs *, .lgs *::before, .lgs *::after { box-sizing: border-box; }

.lgs-rail { position: relative; max-inline-size: 100%; border-radius: 22px; }
.lgs-surface, .lgs-fx { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.lgs-surface {
  background:
    linear-gradient(to bottom, color-mix(in srgb, var(--lgs-light) 12%, transparent), transparent 55%),
    color-mix(in srgb, var(--lgs-tint) calc(var(--lgs-fill) * 100%), transparent);
  -webkit-backdrop-filter: blur(var(--lgs-frost)) saturate(var(--lgs-saturation)) brightness(1.04);
  backdrop-filter: blur(var(--lgs-frost)) saturate(var(--lgs-saturation)) brightness(1.04);
  box-shadow:
    inset 1px 1px 0 color-mix(in srgb, var(--lgs-light) calc(var(--lgs-edge) * 70%), transparent),
    inset -1px -1px 0 color-mix(in srgb, var(--lgs-light) calc(var(--lgs-edge) * 36%), transparent),
    inset 0 0 0 1px color-mix(in srgb, var(--lgs-light) calc(var(--lgs-edge) * 16%), transparent),
    inset 0 10px 14px -10px color-mix(in srgb, var(--lgs-light) calc(var(--lgs-edge) * 40%), transparent),
    0 0 0 1px color-mix(in srgb, var(--lgs-shade) 10%, transparent),
    0 18px 32px -18px color-mix(in srgb, var(--lgs-shade) 60%, transparent);
}
.lgs[data-lensed] .lgs-surface {
  backdrop-filter: var(--lgs-lens, blur(0px)) blur(var(--lgs-frost)) saturate(var(--lgs-saturation)) brightness(1.04);
}

/* The light. Everything here is clipped to the bar, so the beam never leaves the glass. */
.lgs-fx { overflow: hidden; }
.lgs-fx > span { position: absolute; top: 0; left: 0; }
.lgs-cone {
  inline-size: 200px;
  block-size: 100%;
  translate: calc(var(--lgs-x) - 100px) 0;
  background: conic-gradient(from 148deg at 50% 0%, transparent 0deg, var(--lgs-beam) 22deg 42deg, transparent 64deg);
  mask-image: linear-gradient(to bottom, black, transparent 115%);
  opacity: calc(var(--lgs-power) * .5);
}
.lgs-glow {
  inline-size: 100%;
  block-size: 100%;
  background: radial-gradient(56px circle at var(--lgs-x) var(--lgs-y), color-mix(in srgb, var(--lgs-beam) 50%, transparent), transparent);
  opacity: calc(var(--lgs-power) * .28);
}
.lgs-source {
  inline-size: 34px;
  block-size: 3px;
  translate: calc(var(--lgs-x) - 17px) 0;
  border-radius: 0 0 3px 3px;
  background: var(--lgs-beam);
  box-shadow: 0 0 14px 2px color-mix(in srgb, var(--lgs-beam) 80%, transparent);
  opacity: min(1, var(--lgs-power) * 1.4);
}

/* The marker: committed destination. It moves on navigation, never on hover. */
.lgs-marker {
  position: absolute;
  top: 6px;
  left: 0;
  inline-size: 0;
  block-size: 40px;
  border-radius: 999px;
  /* A drop of clear liquid: lit from the top left, bright rim, soft glow pooled at the bottom. */
  background:
    radial-gradient(120% 140% at 28% 0%, color-mix(in srgb, var(--lgs-accent) 24%, transparent), transparent 52%),
    linear-gradient(to bottom, color-mix(in srgb, var(--lgs-accent) 9%, transparent), color-mix(in srgb, var(--lgs-accent) 2%, transparent));
  -webkit-backdrop-filter: blur(2px) saturate(1.7) brightness(1.3);
  backdrop-filter: blur(2px) saturate(1.7) brightness(1.3);
  box-shadow:
    inset 0 1px 1px color-mix(in srgb, var(--lgs-accent) 90%, transparent),
    inset 0 -7px 10px -6px color-mix(in srgb, var(--lgs-accent) 34%, transparent),
    inset 0 0 0 1px color-mix(in srgb, var(--lgs-accent) 30%, transparent),
    0 8px 16px -8px color-mix(in srgb, var(--lgs-shade) 80%, transparent);
  transition: translate .46s cubic-bezier(.2, .8, .2, 1), inline-size .46s cubic-bezier(.2, .8, .2, 1);
  pointer-events: none;
}
/* The specular streak along the top of the drop, centred. */
.lgs-marker::after {
  content: "";
  position: absolute;
  inset: 4px 24% auto 24%;
  block-size: 7px;
  border-radius: 999px;
  background: linear-gradient(to bottom, color-mix(in srgb, var(--lgs-accent) 75%, transparent), transparent);
  filter: blur(1px);
}
.lgs-rail:not([data-ready]) :is(.lgs-marker, .lgs-fx, .lgs-chip) { visibility: hidden; }
.lgs-rail[data-motion="off"] .lgs-marker { transition: none; }

.lgs-links {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px;
  overflow-x: auto;
  scrollbar-width: none;
}
.lgs-links::-webkit-scrollbar { display: none; }
.lgs-divider {
  flex: none;
  inline-size: 1px;
  block-size: 22px;
  margin-inline: 6px;
  background: color-mix(in srgb, var(--lgs-ink) 22%, transparent);
}
.lgs-link {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 8px;
  block-size: 40px;
  min-inline-size: 44px;
  padding-inline: 14px;
  border-radius: 16px;
  color: color-mix(in srgb, var(--lgs-ink) calc(72% + var(--lgs-lit, 0) * 28%), transparent);
  font-size: .875rem;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -.005em;
  white-space: nowrap;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.lgs-icon { position: relative; display: grid; flex: none; place-items: center; }
.lgs-icon svg { inline-size: 19px; block-size: 19px; stroke-width: 1.9; }
.lgs-link[aria-current="page"] { color: var(--lgs-ink); }
.lgs-link:active .lgs-icon { scale: .9; }
.lgs-link:focus-visible { outline: 2px solid var(--lgs-light); outline-offset: -2px; }
.lgs-badge {
  position: absolute;
  top: -3px;
  right: -4px;
  inline-size: 8px;
  block-size: 8px;
  border-radius: 50%;
  background: var(--lgs-alert);
  box-shadow: 0 0 0 2px var(--lgs-tint);
}

/* Compact: icons only, and the label rides under the light. */
.lgs[data-labels="icons"] .lgs-text { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
.lgs[data-labels="icons"] .lgs-link { padding-inline: 12px; }
@container lgs (width < 720px) {
  .lgs[data-labels="auto"] .lgs-text { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
  .lgs[data-labels="auto"] .lgs-link { padding-inline: 12px; }
  .lgs[data-labels="auto"] .lgs-chip { display: grid; }
}
.lgs[data-labels="icons"] .lgs-chip { display: grid; }
.lgs-chip {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  display: none;
  place-items: center;
  block-size: 30px;
  padding-inline: 11px;
  border-radius: 10px;
  background: var(--lgs-tint);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--lgs-light) 16%, transparent),
    0 10px 20px -12px color-mix(in srgb, var(--lgs-shade) 70%, transparent);
  color: var(--lgs-ink);
  font-size: .8125rem;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  opacity: 0;
  transition: opacity .18s;
  pointer-events: none;
}
.lgs[data-exploring] .lgs-chip { opacity: 1; }

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .lgs-surface { background: var(--lgs-tint); }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .lgs-surface { background: var(--lgs-tint); -webkit-backdrop-filter: none; backdrop-filter: none; }
  .lgs-link { color: var(--lgs-ink); }
}
@media (prefers-reduced-motion: reduce) { .lgs-marker, .lgs-chip { transition: none; } }
@media (forced-colors: active) {
  .lgs-surface, .lgs-chip { background: Canvas; border: 1px solid CanvasText; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
  .lgs-fx { display: none; }
  .lgs-marker { background: none; box-shadow: none; border: 2px solid Highlight; }
  .lgs-marker::after { background: Highlight; }
  .lgs-link { color: LinkText; }
  .lgs-divider { background: CanvasText; }
}
`;

const SVG = "http://www.w3.org/2000/svg";

/**
 * Chromium only: bends the backdrop along the rounded edge of the rail and lets each
 * colour bend by a slightly different amount, which fringes the rim the way thick
 * glass does. The map depends on size alone, so it is rebuilt only on resize.
 * Other browsers, and reduced-transparency settings, keep plain frost.
 */
function useEdgeLens(surface: RefObject<HTMLElement | null>, strength: number, id: string) {
  useEffect(() => {
    const node = surface.current;
    const host = node?.closest<HTMLElement>(".lgs");
    const chromium = /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);
    if (!node || !host || strength === 0 || !chromium || !CSS.supports("backdrop-filter", "url(#lens)")) return;

    const calm = window.matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    host.append(svg);
    let frame = 0, signature = "";

    const clear = () => {
      node.style.removeProperty("--lgs-lens");
      node.style.removeProperty("mask-image");
      delete host.dataset.lensed;
      svg.replaceChildren();
      signature = "";
    };
    const set = (element: SVGElement, values: Record<string, string>) => {
      for (const [key, value] of Object.entries(values)) element.setAttribute(key, value);
      return element;
    };

    const build = () => {
      frame = 0;
      const width = node.offsetWidth, height = node.offsetHeight;
      if (calm.matches || !width || !height) return clear();
      const radius = Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0, width / 2, height / 2);
      const next = `${width}:${height}:${radius}`;
      if (next === signature) return;

      // Signed distance to the rounded edge, negative inside.
      const distance = (x: number, y: number) => {
        const dx = Math.abs(x - width / 2) - width / 2 + radius, dy = Math.abs(y - height / 2) - height / 2 + radius;
        return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
      };
      const scale = Math.min(.5, 280 / width, 320 / height);
      const map = document.createElement("canvas");
      map.width = Math.ceil(width * scale);
      map.height = Math.ceil(height * scale);
      const context = map.getContext("2d");
      if (!context) return;
      const image = context.createImageData(map.width, map.height);
      const bevel = Math.min(12, height / 4);
      for (let row = 0; row < map.height; row++) {
        for (let column = 0; column < map.width; column++) {
          const x = (column + .5) * width / map.width, y = (row + .5) * height / map.height;
          const d = distance(x, y);
          // Strongest at the rim and gone by the bevel depth.
          const bend = d < 0 ? (1 - Math.min(1, -d / bevel)) ** 2 : 0;
          const gx = distance(x + 1, y) - distance(x - 1, y), gy = distance(x, y + 1) - distance(x, y - 1);
          const length = Math.hypot(gx, gy) || 1;
          const pixel = (row * map.width + column) * 4;
          image.data[pixel] = 128 + gx / length * bend * 110;
          image.data[pixel + 1] = 128 + gy / length * bend * 110;
          image.data[pixel + 2] = 128;
          image.data[pixel + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);

      const filter = set(document.createElementNS(SVG, "filter"), {
        id: `lgs-lens-${id}`, x: "0", y: "0", width: "100%", height: "100%", "color-interpolation-filters": "sRGB",
      });
      filter.append(set(document.createElementNS(SVG, "feImage"), {
        href: map.toDataURL(), width: "100%", height: "100%", preserveAspectRatio: "none", result: "map",
      }));
      const channels = [
        ["1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", 1],
        ["0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", .94],
        ["0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0", .88],
      ] as const;
      channels.forEach(([matrix, amount], channel) => {
        filter.append(
          set(document.createElementNS(SVG, "feDisplacementMap"), {
            in: "SourceGraphic", in2: "map", scale: String(strength * amount), xChannelSelector: "R", yChannelSelector: "G",
          }),
          set(document.createElementNS(SVG, "feColorMatrix"), { type: "matrix", values: matrix, result: `c${channel}` }),
        );
        if (channel === 0) return;
        filter.append(set(document.createElementNS(SVG, "feBlend"), {
          in: channel === 1 ? "c0" : "c01", in2: `c${channel}`, mode: "screen", ...(channel === 1 ? { result: "c01" } : {}),
        }));
      });
      // Displaced pixels can escape a rounded corner in Chromium, so the surface is masked by its own outline.
      const mask = set(document.createElementNS(SVG, "mask"), {
        id: `lgs-mask-${id}`, maskUnits: "userSpaceOnUse", maskContentUnits: "userSpaceOnUse",
        x: "0", y: "0", width: String(width), height: String(height),
      });
      mask.append(set(document.createElementNS(SVG, "rect"), { width: String(width), height: String(height), rx: String(radius), fill: "white" }));
      svg.replaceChildren(filter, mask);
      node.style.setProperty("--lgs-lens", `url(#lgs-lens-${id})`);
      node.style.setProperty("mask-image", `url(#lgs-mask-${id})`);
      host.dataset.lensed = "true";
      signature = next;
    };

    const schedule = () => { if (!frame) frame = requestAnimationFrame(build); };
    const observer = new ResizeObserver(schedule);
    observer.observe(node);
    calm.addEventListener("change", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      calm.removeEventListener("change", schedule);
      clear();
      svg.remove();
    };
  }, [surface, strength, id]);
}

function useReducedMotion(motion: boolean) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced || !motion;
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const { key, currentTarget } = event;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
  const links = Array.from(currentTarget.querySelectorAll("a"));
  const index = links.findIndex(link => link === document.activeElement);
  if (index < 0) return;
  const forward = (key === "ArrowRight") !== (getComputedStyle(currentTarget).direction === "rtl");
  const next = key === "Home" ? 0 : key === "End" ? links.length - 1
    : (index + (forward ? 1 : -1) + links.length) % links.length;
  event.preventDefault();
  links[next]?.focus();
}

function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return !event.defaultPrevented && event.button === 0 &&
    !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
    event.currentTarget.target !== "_blank";
}

type Light = { x: number; y: number; power: number };

/** Centre of a link in the bar's coordinates, accounting for horizontal scroll. */
const centerOf = (link: HTMLElement) =>
  link.offsetLeft - (link.parentElement?.scrollLeft ?? 0) + link.offsetWidth / 2;

function LiquidGlassSpotlightNavigation({
  items, secondaryItems, activeId, label = "Primary", beamStrength, effectIntensity, followPointer = true,
  labels = "auto", align = "center", glass, theme, accent, beam, motion = true, onNavigate, className = "", style,
}: LiquidGlassSpotlightNavigationProps) {
  const root = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rail = useRef<HTMLElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const light = useRef<Light | null>(null);
  const goal = useRef<Light>({ x: 0, y: 26, power: 0 });
  const frame = useRef(0);
  const stamp = useRef(0);
  const [near, setNear] = useState(-1);

  const all = secondaryItems?.length ? [...items, ...secondaryItems] : items;
  const index = all.findIndex(item => item.id === activeId);
  const strength = clamp(beamStrength ?? effectIntensity, 1, 0, 1.5);
  const reduced = useReducedMotion(motion);
  useEdgeLens(surface, clamp(glass?.distortion, 18, 0, 60), id);

  /** Writes the light to the DOM: beam position, per-item brightness and the label chip. */
  const draw = useCallback((now: Light) => {
    const node = rail.current;
    if (!node) return;
    node.style.setProperty("--lgs-x", `${now.x}px`);
    node.style.setProperty("--lgs-y", `${now.y}px`);
    node.style.setProperty("--lgs-power", String(now.power));
    let closest = -1, closestDistance = Infinity;
    node.querySelectorAll<HTMLElement>("a").forEach((link, i) => {
      const distance = Math.abs(centerOf(link) - now.x);
      const reach = link.offsetWidth / 2 + 24;
      link.style.setProperty("--lgs-lit", String(Math.max(0, 1 - distance / reach) * Math.min(1, now.power)));
      if (distance < closestDistance) { closest = i; closestDistance = distance; }
    });
    const tag = chip.current;
    if (tag) {
      const left = Math.min(Math.max(now.x - tag.offsetWidth / 2, 0), node.clientWidth - tag.offsetWidth);
      tag.style.translate = `${left}px 0`;
    }
    setNear(old => old === closest ? old : closest);
  }, []);

  /** Glides the light toward its goal and stops the loop once it arrives. */
  const run = useCallback(() => {
    if (frame.current) return;
    stamp.current = performance.now();
    const step = (time: number) => {
      const current = light.current ?? { ...goal.current };
      const blend = reduced ? 1 : 1 - Math.exp(-(time - stamp.current) / 70);
      stamp.current = time;
      const next = {
        x: current.x + (goal.current.x - current.x) * blend,
        y: current.y + (goal.current.y - current.y) * blend,
        power: current.power + (goal.current.power - current.power) * blend,
      };
      const arrived = Math.abs(next.y - goal.current.y) < .2 && Math.abs(next.x - goal.current.x) < .2 &&
        Math.abs(next.power - goal.current.power) < .005;
      light.current = arrived ? { ...goal.current } : next;
      draw(light.current);
      frame.current = arrived ? 0 : requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [draw, reduced]);

  /** Sends the light home: onto the marker, dimmed. With no current page it switches off. */
  const rest = useCallback(() => {
    const node = rail.current;
    const current = node?.querySelector<HTMLElement>('a[aria-current="page"]');
    goal.current = current && node
      ? { x: centerOf(current), y: node.clientHeight / 2, power: strength * .5 }
      : { ...goal.current, power: 0 };
    root.current?.removeAttribute("data-exploring");
    run();
  }, [run, strength]);

  // Place the marker and settle the light whenever the destination or the layout changes.
  useEffect(() => {
    const node = rail.current;
    const list = node?.querySelector<HTMLElement>(".lgs-links");
    if (!node || !list) return;
    const place = () => {
      const current = node.querySelector<HTMLElement>('a[aria-current="page"]');
      if (marker.current) {
        const to = `${current ? current.offsetLeft - list.scrollLeft : 0}px 0`;
        // The drop squashes as it travels and springs back when it lands.
        if (!reduced && node.dataset.ready && marker.current.style.translate !== to) {
          marker.current.animate(
            [{ scale: "1 1" }, { scale: "1.08 .82", offset: .35 }, { scale: ".97 1.06", offset: .75 }, { scale: "1 1" }],
            { duration: 520, easing: "ease-out" },
          );
        }
        marker.current.style.translate = `${current ? current.offsetLeft - list.scrollLeft : 0}px 0`;
        marker.current.style.inlineSize = `${current?.offsetWidth ?? 0}px`;
        marker.current.style.opacity = current ? "1" : "0";
      }
      if (!node.matches(":hover") && !node.contains(document.activeElement)) rest();
      node.dataset.ready = "true";
    };
    const observer = new ResizeObserver(place);
    observer.observe(node);
    list.addEventListener("scroll", place, { passive: true });
    place();
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", place);
    };
  }, [index, all.length, rest, reduced]);
  useEffect(() => () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }, []);

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!followPointer || event.pointerType === "touch") return;
    const node = event.currentTarget;
    const box = node.getBoundingClientRect();
    // The bar may be scaled by a preview frame, so convert screen pixels to layout pixels.
    const scale = box.width / node.offsetWidth || 1;
    goal.current = { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale, power: strength };
    root.current?.setAttribute("data-exploring", "");
    run();
  };
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const link = (event.target as HTMLElement).closest("a");
    if (!link || !link.matches(":focus-visible")) return;
    goal.current = { x: centerOf(link), y: event.currentTarget.clientHeight / 2, power: strength };
    root.current?.setAttribute("data-exploring", "");
    run();
  };
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) rest();
  };

  if (all.length === 0) return null;

  const variables = {
    "--lgs-blur": `${clamp(glass?.blur, 6, 0, 40)}px`,
    "--lgs-opacity": clamp(glass?.opacity, .8, .3, .95),
    "--lgs-saturation": clamp(glass?.saturation, 1.5, .5, 2),
    "--lgs-edge": clamp(glass?.edge, 1, 0, 1),
    ...(glass?.tint ? { "--lgs-tint": glass.tint } : {}),
    ...(accent ? { "--lgs-accent": accent } : {}),
    ...(beam ? { "--lgs-beam": beam } : {}),
    ...style,
  } as CSSProperties;

  const link = (item: SpotlightItem) => (
    <a
      key={item.id}
      className="lgs-link"
      href={item.href}
      aria-current={item.id === activeId ? "page" : undefined}
      aria-label={item.badge ? `${item.label}, ${item.badge}` : undefined}
      onClick={event => { if (isPlainClick(event)) onNavigate?.(item, event); }}
    >
      <span className="lgs-icon" aria-hidden="true">
        {item.icon}
        {item.badge && <span className="lgs-badge" />}
      </span>
      {/* Stays in the accessibility tree when visually collapsed, so icon-only links keep their name. */}
      <span className="lgs-text">{item.label}</span>
    </a>
  );

  return (
    <div
      ref={root}
      className={`lgs ${className}`}
      data-theme={theme}
      data-labels={labels}
      data-align={align}
      style={variables}
    >
      <style>{styles}</style>
      <nav
        ref={rail}
        className="lgs-rail"
        aria-label={label}
        data-motion={reduced ? "off" : "on"}
        onPointerMove={onPointerMove}
        onPointerLeave={event => { if (!event.currentTarget.contains(document.activeElement)) rest(); }}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={moveFocus}
      >
        <div ref={surface} className="lgs-surface" aria-hidden="true" />
        <div className="lgs-fx" aria-hidden="true">
          <span className="lgs-cone" />
          <span className="lgs-glow" />
          <span className="lgs-source" />
        </div>
        <span ref={marker} className="lgs-marker" aria-hidden="true" />
        <div className="lgs-links">
          {items.map(link)}
          {secondaryItems?.length ? <span className="lgs-divider" aria-hidden="true" /> : null}
          {secondaryItems?.map(link)}
        </div>
        {labels !== "always" && (
          <span ref={chip} className="lgs-chip" aria-hidden="true" style={near < 0 ? { visibility: "hidden" } : undefined}>
            {all[near]?.label}
          </span>
        )}
      </nav>
    </div>
  );
}

export default LiquidGlassSpotlightNavigation;
export { LiquidGlassSpotlightNavigation };
export type {
  LiquidGlassSpotlightNavigationProps,
  SpotlightItem,
  SpotlightGlass,
  LiquidGlassSpotlightNavigationProps as GlassNavProps,
  SpotlightItem as GlassNavItem,
  SpotlightGlass as GlassSettings,
};


// --- Demo ---
"use client";

import { useState, type MouseEvent } from "react";
import { Activity, BellRing, Gauge, Server, Settings2, Waypoints } from "lucide-react";
import "@fontsource-variable/manrope";
import LiquidGlassSpotlightNavigation, {
  type SpotlightItem,
} from "@/components/ui/liquid-glass-spotlight-navigation";

const settings = {
  beamStrength: 0.8,
  frost: 6,
  glassOpacity: 0.66,
  refraction: 18,
  edgeLight: 1,
  followPointer: true,
};

const destinations: SpotlightItem[] = [
  { id: "overview", href: "#overview", label: "Overview", icon: <Gauge /> },
  { id: "services", href: "#services", label: "Services", icon: <Server /> },
  { id: "incidents", href: "#incidents", label: "Incidents", icon: <Activity />, badge: "2 open incidents" },
  { id: "traces", href: "#traces", label: "Traces", icon: <Waypoints /> },
  { id: "alerts", href: "#alerts", label: "Alert rules", icon: <BellRing /> },
];
const secondary: SpotlightItem[] = [
  { id: "settings", href: "#settings", label: "Settings", icon: <Settings2 /> },
];

// Photo: Purple and pink flow, Milad Fakurian on Unsplash. A light scrim in the theme background colour keeps it in step with light and dark mode.
const demoStyles = `
.stage { font-family: "Manrope Variable", Manrope, system-ui, sans-serif; }
.stage-field {
  background: var(--color-muted) url("https://cdn.21st.dev/assets/mirror/e1/e1b7d157fd8f2a8b605db69e4c379822e619632d4f7c5cdb559f889deee413ae.jpg") center / cover no-repeat;
}
.stage-scrim {
  background: linear-gradient(180deg, color-mix(in srgb, var(--color-background) 30%, transparent), color-mix(in srgb, var(--color-background) 8%, transparent) 55%, color-mix(in srgb, var(--color-background) 22%, transparent));
}
`;

export default function LiquidGlassSpotlightNavigationDemo(props: Partial<typeof settings> = {}) {
  const s = { ...settings, ...props };
  const [activeId, setActiveId] = useState("incidents");

  const onNavigate = (item: SpotlightItem, event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setActiveId(item.id);
  };

  return (
    <main className="stage grid h-svh min-h-[360px] w-full place-items-center bg-background p-4 text-foreground sm:p-6">
      <style>{demoStyles}</style>
      <div className="stage-field relative isolate grid h-full max-h-[520px] w-full max-w-[920px] place-items-center overflow-hidden rounded-3xl border border-border px-3 sm:px-6">
        <div className="stage-scrim absolute inset-0 -z-10" aria-hidden="true" />
        <div className="w-full min-w-0 max-w-[760px]">
          <LiquidGlassSpotlightNavigation
            items={destinations}
            secondaryItems={secondary}
            activeId={activeId}
            onNavigate={onNavigate}
            label="Console"
            beamStrength={s.beamStrength * 1.25}
            followPointer={s.followPointer}
            glass={{ blur: s.frost, opacity: s.glassOpacity, edge: s.edgeLight, distortion: s.refraction }}
          />
        </div>
      </div>
    </main>
  );
}

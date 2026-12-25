import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { VortaMark } from "@/components/shared/VortaLogo";

// How long the bees fly before the next deposit page opens.
export const BEE_LOADER_MS = 3200;

/*
  Full-screen hive loader: three bees carrying coins circle the VortaHive mark
  while the honeycomb around it lights up and a bar fills. Shown between the
  deposit method list and each method's own page.
*/
export function BeeLoader({ label }: { label: string }) {
  // Keep focus and screen readers on the loader while it runs.
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,hsl(38_45%_11%)_0%,hsl(222_12%_5%)_62%)] vh-fade-in"
    >
      <style>{BEE_CSS}</style>

      <div className="relative w-[248px] h-[248px]">
        {/* Honeycomb ring: six cells that light up in turn. */}
        {HEX_CELLS.map((c, i) => (
          <svg
            key={i}
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="absolute w-[46px] h-[46px] vh-cell"
            style={{
              left: `calc(50% + ${c.x}px - 23px)`,
              top: `calc(50% + ${c.y}px - 23px)`,
              animationDelay: `${i * (BEE_LOADER_MS / 6 / 1000) * 0.82}s`,
            }}
          >
            <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" />
          </svg>
        ))}

        {/* The hive: the mark glowing in the middle. */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="absolute inset-[-26px] rounded-full bg-primary/25 blur-2xl vh-glow" aria-hidden="true" />
          <div className="relative vh-breathe"><VortaMark size={62} /></div>
        </div>

        {/* Bees on three orbits, each flying at its own pace. */}
        {ORBITS.map((o, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="absolute inset-0 vh-orbit"
            style={{ animationDuration: `${o.speed}s`, animationDelay: `${o.delay}s` }}
          >
            <div
              className="absolute left-1/2"
              style={{ top: `calc(50% - ${o.radius}px)`, transform: "translate(-50%, -50%)" }}
            >
              <img src="/hero-bee.webp" alt="" draggable={false}
                className="vh-bob drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)]"
                style={{ width: o.size, animationDelay: `${i * 0.21}s` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 text-center px-6">
        <div className="text-[16px] font-semibold tracking-[-0.01em] text-foreground">{label}</div>
        <div className="text-[12.5px] text-muted-foreground mt-1">The bees are getting things ready…</div>
      </div>

      <div className="mt-5 w-[180px] h-[4px] rounded-full bg-white/[0.07] overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-[linear-gradient(90deg,#e8a434,#ffd98c)] vh-fill"
          style={{ animationDuration: `${BEE_LOADER_MS}ms` }} />
      </div>
    </div>,
    document.body,
  );
}

// Cells sit on a ring around the hive.
const HEX_CELLS = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2;
  return { x: Math.round(Math.cos(a) * 64), y: Math.round(Math.sin(a) * 64) };
});

const ORBITS = [
  { radius: 108, speed: 3.1, delay: 0, size: 72 },
  { radius: 96, speed: 3.8, delay: -1.6, size: 58 },
  { radius: 120, speed: 4.6, delay: -3.4, size: 48 },
];

// Plain keyframes so the loader moves even when the phone asks for less motion:
// it only runs for a few seconds and is the whole point of the screen.
const BEE_CSS = `
@keyframes vh-orbit { to { transform: rotate(360deg); } }
@keyframes vh-bob { 0%,100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-6px) rotate(3deg); } }
@keyframes vh-cell { 0% { fill: hsl(220 9% 13%); stroke: hsl(38 40% 30% / .5); } 30%,100% { fill: hsl(39 85% 55% / .22); stroke: #f3b947; } }
@keyframes vh-breathe { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }
@keyframes vh-glow { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes vh-fill { from { width: 0%; } to { width: 100%; } }
@keyframes vh-fade-in { from { opacity: 0; } to { opacity: 1; } }
.vh-orbit { animation-name: vh-orbit !important; animation-timing-function: linear !important; animation-iteration-count: infinite !important; }
.vh-bob { animation-name: vh-bob !important; animation-duration: .42s !important; animation-timing-function: ease-in-out !important; animation-iteration-count: infinite !important; }
.vh-cell { fill: hsl(220 9% 13%); stroke: hsl(38 40% 30% / .5); stroke-width: 3; animation-name: vh-cell !important; animation-duration: .5s !important; animation-timing-function: ease-out !important; animation-fill-mode: both !important; }
.vh-breathe { animation: vh-breathe 1.6s ease-in-out infinite !important; }
.vh-glow { animation: vh-glow 1.6s ease-in-out infinite !important; }
.vh-fill { width: 0%; animation-name: vh-fill !important; animation-timing-function: cubic-bezier(.35,.1,.25,1) !important; animation-fill-mode: forwards !important; }
.vh-fade-in { animation: vh-fade-in .2s ease-out !important; }
`;

/*
  Opens a deposit page after the bee loader has run. Returns `go(href, label)`
  and the loader element to render (null when idle).
*/
export function useBeeNavigate() {
  const [, setLocation] = useLocation();
  const [label, setLabel] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const go = useCallback((href: string, text: string) => {
    if (timer.current) return; // ignore double taps while the bees fly
    setLabel(text);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setLabel(null);
      setLocation(href);
      window.scrollTo(0, 0);
    }, BEE_LOADER_MS);
  }, [setLocation]);

  return { go, loader: label ? <BeeLoader label={label} /> : null };
}

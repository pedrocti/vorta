import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

// COMPLIANCE: This component renders display-only card data (last4, expiry, brand, name).
// Full PAN and CVV never touch our systems — they live only in the BIN partner's vault.

export type VortaCardData = {
  cardholderName: string;
  last4: string;
  expiry: string;
  brand: "VISA" | "MASTERCARD";
};

type Props = {
  data: VortaCardData;
  idle?: boolean;
  interactive?: boolean;
  compact?: boolean;
  muted?: boolean;
  className?: string;
};

export function VortaCard({
  data,
  idle = true,
  interactive = true,
  compact = false,
  muted = false,
  className,
}: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [hovering, setHovering] = useState(false);

  useEffect(() => {
    if (!interactive) return;
    const wrap = wrapperRef.current;
    if (!wrap) return;

    const handleMove = (e: MouseEvent) => {
      const rect = wrap.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (e.clientX - cx) / (rect.width / 2);
      const dy = (e.clientY - cy) / (rect.height / 2);
      setTilt({ x: -dy * 7, y: dx * 10 });
    };
    const handleLeave = () => {
      setTilt({ x: 0, y: 0 });
    };

    wrap.addEventListener("mousemove", handleMove);
    wrap.addEventListener("mouseleave", handleLeave);
    return () => {
      wrap.removeEventListener("mousemove", handleMove);
      wrap.removeEventListener("mouseleave", handleLeave);
    };
  }, [interactive]);

  const handleClick = () => {
    if (!interactive) return;
    setFlipped((f) => !f);
  };

  return (
    <div
      ref={wrapperRef}
      onClick={handleClick}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      className={cn(
        "vorta-card-wrapper relative select-none",
        interactive && "cursor-pointer",
        compact ? "w-full max-w-[320px]" : "w-full max-w-[420px]",
        muted && "opacity-70",
        className,
      )}
      style={{
        perspective: "1400px",
        aspectRatio: "1.586 / 1",
      }}
    >
      <div
        className={cn(
          "vorta-card-inner absolute inset-0 transition-transform duration-700",
          idle && !hovering && !flipped && "vorta-card-breathe",
        )}
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y + (flipped ? 180 : 0)}deg)`,
        }}
      >
        <div
          className="vorta-card-face absolute inset-0 rounded-2xl overflow-hidden"
          style={{
            backfaceVisibility: "hidden",
            background: "linear-gradient(135deg, #0A0A0B 0%, #16161A 55%, #0A0A0B 100%)",
            boxShadow: "0 30px 60px -20px rgba(0, 217, 255, 0.15), 0 20px 40px -10px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
          }}
        >
          <div
            className="absolute -top-24 -right-24 w-64 h-64 rounded-full"
            style={{
              background: "radial-gradient(circle, rgba(0, 217, 255, 0.35) 0%, rgba(0, 217, 255, 0) 70%)",
              filter: "blur(20px)",
            }}
          />
          <div
            className="absolute bottom-0 left-0 w-64 h-64 rounded-full"
            style={{
              background: "radial-gradient(circle, rgba(0, 217, 255, 0.15) 0%, rgba(0, 217, 255, 0) 70%)",
              filter: "blur(30px)",
              transform: "translate(-30%, 40%)",
            }}
          />

          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: "linear-gradient(115deg, transparent 40%, rgba(255,255,255,0.06) 50%, transparent 60%)",
            }}
          />

          <div className="relative h-full flex flex-col justify-between p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-white font-bold tracking-[0.15em] text-sm sm:text-base leading-none">
                  VORTA
                </div>
                <div className="text-[9px] uppercase tracking-[0.2em] text-white/50 mt-1">
                  Debit
                </div>
              </div>
              <ChipSVG />
            </div>

            <div className="space-y-2">
              <div className="font-mono text-white text-sm sm:text-base tracking-[0.15em] tabular-nums">
                •••• •••• •••• {data.last4}
              </div>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-[0.2em] text-white/50 mb-0.5">Cardholder</div>
                <div className="text-white text-sm sm:text-base font-medium tracking-wide truncate">
                  {data.cardholderName.toUpperCase()}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[9px] uppercase tracking-[0.2em] text-white/50 mb-0.5">Expires</div>
                <div className="text-white text-sm sm:text-base font-mono tabular-nums">
                  {data.expiry}
                </div>
              </div>
              <BrandMark brand={data.brand} />
            </div>
          </div>
        </div>

        <div
          className="vorta-card-face absolute inset-0 rounded-2xl overflow-hidden"
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
            background: "linear-gradient(135deg, #0A0A0B 0%, #16161A 55%, #0A0A0B 100%)",
            boxShadow: "0 30px 60px -20px rgba(0, 217, 255, 0.15), 0 20px 40px -10px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
          }}
        >
          <div
            className="absolute left-0 right-0 top-[15%] h-[46px]"
            style={{
              background: "linear-gradient(to bottom, #000 0%, #1a1a1e 50%, #000 100%)",
            }}
          />

          <div className="absolute left-4 right-16 top-[42%] h-9 flex items-center">
            <div
              className="flex-1 h-full rounded-sm flex items-center px-3"
              style={{
                background: "repeating-linear-gradient(45deg, #d5d5d3, #d5d5d3 4px, #cfcfcd 4px, #cfcfcd 8px)",
              }}
            >
              <div className="font-signature text-black/70 text-xs italic truncate">
                {data.cardholderName}
              </div>
            </div>
            <div className="ml-2 h-full px-3 bg-white/95 flex items-center rounded-sm">
              <span className="font-mono text-black text-xs tracking-wider">•••</span>
            </div>
          </div>

          <div className="absolute left-5 right-5 bottom-4 text-[7px] leading-tight text-white/40 space-y-0.5">
            <div>
              This card is issued by Vorta's BIN sponsor. Use is subject to the cardholder agreement.
              Report lost/stolen cards immediately at support@vortahive.com.
            </div>
            <div className="pt-1 flex items-center justify-between">
              <span>Customer service: +1 (000) 000-0000</span>
              <span className="font-mono">•••• {data.last4}</span>
            </div>
          </div>

          <div className="absolute top-4 right-4 text-white/40 text-[10px] tracking-[0.3em] font-bold">
            VORTA
          </div>
        </div>
      </div>

      {interactive && (
        <div className={cn(
          "absolute -bottom-6 left-0 right-0 text-center text-[10px] uppercase tracking-[0.2em] text-muted-foreground/60 transition-opacity duration-300",
          hovering || flipped ? "opacity-0" : "opacity-100",
        )}>
          Click to flip
        </div>
      )}
    </div>
  );
}

function ChipSVG() {
  return (
    <svg width="42" height="32" viewBox="0 0 42 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="chipGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d4a94e" />
          <stop offset="40%" stopColor="#f5d67e" />
          <stop offset="70%" stopColor="#b98a3a" />
          <stop offset="100%" stopColor="#8b6420" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="42" height="32" rx="4" fill="url(#chipGrad)" />
      <path d="M0 10 L14 10 M0 22 L14 22 M28 10 L42 10 M28 22 L42 22 M14 0 L14 32 M28 0 L28 32" stroke="rgba(0,0,0,0.25)" strokeWidth="0.5" />
      <rect x="14" y="10" width="14" height="12" stroke="rgba(0,0,0,0.3)" strokeWidth="0.5" fill="none" />
    </svg>
  );
}

function BrandMark({ brand }: { brand: "VISA" | "MASTERCARD" }) {
  if (brand === "VISA") {
    return (
      <div className="text-white font-bold italic tracking-tight text-lg sm:text-xl leading-none" style={{ fontStyle: "italic", letterSpacing: "-0.02em" }}>
        VISA
      </div>
    );
  }
  return (
    <div className="flex items-center">
      <div className="w-6 h-6 rounded-full" style={{ background: "#EB001B" }} />
      <div className="w-6 h-6 rounded-full -ml-3 mix-blend-screen" style={{ background: "#F79E1B" }} />
    </div>
  );
}

export function VortaCardStyles() {
  return (
    <style>{`
      .vorta-card-breathe {
        animation: vorta-card-breathe 6s ease-in-out infinite;
      }
      @keyframes vorta-card-breathe {
        0%, 100% {
          transform: translateY(0px) rotateX(0deg) rotateY(0deg);
          filter: brightness(1);
        }
        50% {
          transform: translateY(-4px) rotateX(-1deg) rotateY(1deg);
          filter: brightness(1.05);
        }
      }
      .font-signature {
        font-family: 'Snell Roundhand', 'Segoe Script', 'Lucida Handwriting', cursive;
      }
    `}</style>
  );
}

import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, CreditCard, MessageCircle,
  TrendingUp, Sparkles, Shield, Globe2, Layers, Zap,
  Wallet as WalletIcon, LockKeyhole,
} from "lucide-react";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground overflow-x-hidden">
      <GridPattern />
      <Nav />
      <Hero />
      <StatsRail />
      <FeatureShowcase />
      <ProductPreview />
      <TrustBar />
      <FinalCTA />
      <MarketingFooter />
    </div>
  );
}

/* ============================================================
   BACKGROUND — grid pattern + subtle glow
   ============================================================ */
function GridPattern() {
  return (
    <>
      <div
        className="fixed inset-0 pointer-events-none opacity-[0.035]"
        style={{
          backgroundImage:
            "linear-gradient(to right, hsl(var(--foreground)) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--foreground)) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 80% 50% at 50% -10%, hsl(var(--primary) / 0.15), transparent 70%)",
        }}
      />
    </>
  );
}

/* ============================================================
   NAV
   ============================================================ */
function Nav() {
  return (
    <header className="relative z-30 border-b border-border/30 backdrop-blur-md bg-background/70">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link href="/"><VortaLogo size="md" /></Link>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link href="/login" className="text-[12.5px] font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-2">
            Sign in
          </Link>
          <Link href="/register">
            <Button size="sm" className="h-9 px-4 text-[12.5px] font-medium">
              Get started
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" strokeWidth={2} />
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ============================================================
   HERO — massive headline, cursor spotlight, phone mockup
   ============================================================ */
function Hero() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 50, y: 30 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      setPos({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
    };
    el.addEventListener("mousemove", onMove);
    return () => el.removeEventListener("mousemove", onMove);
  }, []);

  return (
    <section
      ref={wrapRef}
      className="relative z-10 overflow-hidden"
      style={{
        background: `radial-gradient(circle 500px at ${pos.x}% ${pos.y}%, hsl(var(--primary) / 0.10), transparent 60%)`,
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-16 sm:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)] gap-12 lg:gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl text-center lg:text-left"
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.22em] text-primary bg-primary/10 border border-primary/30 rounded-full px-3 py-1.5 font-medium mb-5 sm:mb-6"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
              </span>
              Now in private beta
            </motion.div>

            <h1 className="text-[44px] sm:text-[60px] lg:text-[72px] font-semibold tracking-[-0.03em] leading-[0.98] mb-4 sm:mb-5">
              <span className="text-foreground">All your banking</span>
              <br />
              <span className="bg-gradient-to-r from-primary via-primary to-primary/50 bg-clip-text text-transparent">
                in one place.
              </span>
            </h1>

            <p className="text-[16px] sm:text-[17px] leading-relaxed text-muted-foreground max-w-lg mx-auto lg:mx-0 mb-7 sm:mb-8">
              Multi-currency wallets. A card that works in 200+ countries. A concierge for the things banks don't do. Considered banking, built for the way you actually spend.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start">
              <Link href="/register">
                <Button size="lg" className="h-13 px-7 text-[13.5px] font-medium shadow-[0_10px_30px_-8px_hsl(var(--primary)/0.5)]">
                  Open your account
                  <ArrowRight className="w-4 h-4 ml-2" strokeWidth={2} />
                </Button>
              </Link>
              <Link href="#features" className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1">
                See what's inside <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex justify-center lg:justify-end"
          >
            <PhoneMockup />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   PHONE MOCKUP — inline SVG rendering of the actual dashboard
   ============================================================ */
function PhoneMockup() {
  return (
    <motion.div
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      className="relative"
    >
      <div className="absolute -inset-8 bg-primary/20 blur-3xl rounded-full opacity-40" />
      <svg viewBox="0 0 320 620" className="relative w-full max-w-[380px] h-auto drop-shadow-[0_25px_60px_rgba(0,0,0,0.5)]">
        {/* Phone frame */}
        <rect x="6" y="6" width="308" height="608" rx="46" fill="#0a0a0b" stroke="#26262a" strokeWidth="1.5" />
        <rect x="12" y="12" width="296" height="596" rx="40" fill="hsl(var(--background))" />
        {/* Notch */}
        <rect x="130" y="18" width="60" height="6" rx="3" fill="#0a0a0b" />

        {/* Status bar */}
        <text x="30" y="46" fontSize="10" fill="hsl(var(--foreground))" fontWeight="600">9:41</text>
        <g transform="translate(255, 38)">
          <rect x="0" y="4" width="14" height="6" rx="1" stroke="hsl(var(--foreground))" strokeWidth="1" fill="none" />
          <rect x="1" y="5" width="10" height="4" fill="hsl(var(--foreground))" />
          <rect x="15" y="5" width="1.5" height="4" fill="hsl(var(--foreground))" />
        </g>

        {/* Header — VORTA wordmark */}
        <text x="30" y="86" fontSize="13" fill="hsl(var(--foreground))" fontWeight="600" letterSpacing="4">V O R T A</text>
        <circle cx="285" cy="82" r="3" fill="hsl(var(--muted-foreground))" />
        <circle cx="275" cy="82" r="3" fill="hsl(var(--muted-foreground))" />
        <circle cx="265" cy="82" r="3" fill="hsl(var(--muted-foreground))" />

        {/* Greeting */}
        <text x="24" y="126" fontSize="9" fill="hsl(var(--muted-foreground))" letterSpacing="0.8">SATURDAY, JULY 4</text>
        <text x="24" y="146" fontSize="14" fill="hsl(var(--foreground))" fontWeight="600">Good morning, Ada</text>

        {/* Total balance card */}
        <rect x="24" y="164" width="272" height="150" rx="16" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1" />
        <text x="40" y="188" fontSize="8" fill="hsl(var(--muted-foreground))" letterSpacing="1.2">TOTAL BALANCE</text>
        <text x="40" y="228" fontSize="28" fill="hsl(var(--foreground))" fontWeight="600" fontFamily="ui-monospace, monospace">$24,850.<tspan fontSize="16">75</tspan></text>
        <text x="40" y="248" fontSize="9" fill="hsl(var(--muted-foreground))">USDT equivalent across all wallets</text>
        {/* Action buttons */}
        <g transform="translate(40, 264)">
          <rect x="0" y="0" width="70" height="34" rx="8" fill="hsl(var(--primary))" />
          <text x="35" y="21" fontSize="9" fill="hsl(var(--primary-foreground))" fontWeight="600" textAnchor="middle">DEPOSIT</text>
          <rect x="78" y="0" width="70" height="34" rx="8" fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth="1" />
          <text x="113" y="21" fontSize="9" fill="hsl(var(--foreground))" fontWeight="600" textAnchor="middle">TRANSFER</text>
          <rect x="156" y="0" width="70" height="34" rx="8" fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth="1" />
          <text x="191" y="21" fontSize="9" fill="hsl(var(--foreground))" fontWeight="600" textAnchor="middle">WITHDRAW</text>
        </g>

        {/* Vorta Card preview */}
        <rect x="24" y="332" width="272" height="130" rx="14" fill="url(#cardGrad)" stroke="hsl(var(--border))" strokeWidth="1" />
        <defs>
          <linearGradient id="cardGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0a0a0b" />
            <stop offset="1" stopColor="#16161a" />
          </linearGradient>
        </defs>
        {/* Chip */}
        <rect x="42" y="352" width="26" height="20" rx="4" fill="url(#chipGrad)" />
        <defs>
          <linearGradient id="chipGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#d4af37" />
            <stop offset="1" stopColor="#b8912e" />
          </linearGradient>
        </defs>
        {/* Card brand */}
        <text x="278" y="367" fontSize="11" fill="hsl(var(--primary))" fontWeight="600" textAnchor="end" letterSpacing="1">VISA</text>
        {/* Card number */}
        <text x="42" y="412" fontSize="13" fill="hsl(var(--foreground))" fontFamily="ui-monospace, monospace" letterSpacing="2">•••• •••• •••• 8842</text>
        {/* Name + expiry */}
        <text x="42" y="440" fontSize="8" fill="hsl(var(--muted-foreground))" letterSpacing="1">ADA LOVELACE</text>
        <text x="278" y="440" fontSize="8" fill="hsl(var(--muted-foreground))" textAnchor="end" letterSpacing="1">12/28</text>

        {/* Wallet grid preview */}
        <g transform="translate(24, 484)">
          <rect x="0" y="0" width="130" height="60" rx="10" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1" />
          <circle cx="18" cy="18" r="6" fill="hsl(var(--primary))" />
          <text x="30" y="22" fontSize="9" fill="hsl(var(--foreground))" fontWeight="600">USDT</text>
          <text x="14" y="46" fontSize="13" fill="hsl(var(--foreground))" fontWeight="600" fontFamily="ui-monospace, monospace">$18,240</text>

          <rect x="142" y="0" width="130" height="60" rx="10" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1" />
          <circle cx="160" cy="18" r="6" fill="#3B82F6" />
          <text x="172" y="22" fontSize="9" fill="hsl(var(--foreground))" fontWeight="600">EUR</text>
          <text x="156" y="46" fontSize="13" fill="hsl(var(--foreground))" fontWeight="600" fontFamily="ui-monospace, monospace">€4,120</text>
        </g>

        {/* Home indicator */}
        <rect x="130" y="588" width="60" height="4" rx="2" fill="hsl(var(--foreground))" opacity="0.6" />
      </svg>
    </motion.div>
  );
}

/* ============================================================
   STATS RAIL — animated count-up numbers
   ============================================================ */
function StatsRail() {
  return (
    <section className="relative z-10 border-y border-border/40 bg-card/30 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8">
          <CountStat value={4} label="Currencies supported" />
          <CountStat value={200} suffix="+" label="Countries accepted" />
          <CountStat value={24} suffix="/7" label="Concierge support" />
          <CountStat value={0} suffix="%" label="Hidden fees" />
        </div>
      </div>
    </section>
  );
}

function CountStat({ value, suffix = "", label }: { value: number; suffix?: string; label: string }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const duration = 1400;
    const steps = 40;
    const step = value / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += step;
      if (current >= value) {
        setDisplay(value);
        clearInterval(timer);
      } else {
        setDisplay(Math.round(current));
      }
    }, duration / steps);
    return () => clearInterval(timer);
  }, [value]);

  return (
    <div className="text-center md:text-left">
      <div className="text-[32px] sm:text-[40px] font-semibold tracking-tight text-foreground leading-none mb-2">
        {display}<span className="text-primary">{suffix}</span>
      </div>
      <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground font-medium">
        {label}
      </div>
    </div>
  );
}

/* ============================================================
   FEATURE SHOWCASE
   ============================================================ */
function FeatureShowcase() {
  const features = [
    { icon: CreditCard, title: "The Vorta Card", body: "One card, every currency. Spend at the mid-market rate, wherever you land.", accent: "primary" },
    { icon: ArrowUpRight, title: "Transfers, no friction", body: "Wire, ACH, SEPA, crypto — all rails, one flow. Send money like sending a message.", accent: "primary" },
    { icon: MessageCircle, title: "Concierge desk", body: "Book flights. Send gifts. Arrange event tickets. Handled by a real team, not chatbots.", accent: "primary" },
    { icon: TrendingUp, title: "Curated investing", body: "Access to hand-picked platforms with proper education. No noise, only signal.", accent: "primary" },
    { icon: Sparkles, title: "AI assistant", body: "A financial assistant that understands your accounts and moves with you.", accent: "primary" },
    { icon: LockKeyhole, title: "Custody you control", body: "Multi-signature security, granular permissions, and full audit visibility.", accent: "primary" },
  ];
  return (
    <section id="features" className="relative z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-2xl mx-auto text-center mb-10 sm:mb-12"
        >
          <p className="text-[10.5px] uppercase tracking-[0.25em] text-primary font-medium mb-2.5">The stack</p>
          <h2 className="text-[32px] sm:text-[44px] font-semibold tracking-[-0.02em] text-foreground leading-[1.05] mb-3">
            Everything you'd juggle,<br />in one considered app.
          </h2>
          <p className="text-[15px] text-muted-foreground leading-relaxed">
            Vorta brings together the tools you'd otherwise spread across six different logins.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {features.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, duration: 0.5 }}
              className="group relative rounded-2xl border border-border/50 bg-card/40 backdrop-blur-sm p-6 sm:p-7 hover:border-primary/50 hover:bg-card/60 transition-all"
            >
              <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary mb-5 group-hover:scale-105 group-hover:bg-primary/15 transition-all">
                <feature.icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </div>
              <h3 className="text-[16px] font-semibold text-foreground mb-2 tracking-tight">{feature.title}</h3>
              <p className="text-[13px] text-muted-foreground leading-relaxed">{feature.body}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   PRODUCT PREVIEW — three surfaces
   ============================================================ */
function ProductPreview() {
  const surfaces = [
    {
      title: "Dashboard",
      body: "Your money, at a glance. Balances, activity, and next actions in one place.",
      Preview: () => (
        <svg viewBox="0 0 260 180" className="w-full h-auto">
          <rect x="0" y="0" width="260" height="180" rx="10" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1" />
          <rect x="16" y="16" width="70" height="6" rx="2" fill="hsl(var(--muted-foreground))" opacity="0.6" />
          <rect x="16" y="30" width="228" height="60" rx="8" fill="hsl(var(--primary))" opacity="0.1" stroke="hsl(var(--primary))" strokeOpacity="0.3" strokeWidth="1" />
          <text x="24" y="52" fontSize="9" fill="hsl(var(--primary))" fontWeight="600">TOTAL BALANCE</text>
          <text x="24" y="76" fontSize="18" fill="hsl(var(--foreground))" fontWeight="600" fontFamily="ui-monospace, monospace">$24,850.75</text>
          <rect x="16" y="100" width="70" height="60" rx="6" fill="hsl(var(--muted))" opacity="0.4" />
          <rect x="95" y="100" width="70" height="60" rx="6" fill="hsl(var(--muted))" opacity="0.4" />
          <rect x="174" y="100" width="70" height="60" rx="6" fill="hsl(var(--muted))" opacity="0.4" />
        </svg>
      ),
    },
    {
      title: "The Card",
      body: "A card that carries currencies. Tap anywhere Visa is accepted, pay in the local rate.",
      Preview: () => (
        <svg viewBox="0 0 260 180" className="w-full h-auto">
          <rect x="0" y="0" width="260" height="180" rx="10" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1" />
          <rect x="30" y="30" width="200" height="120" rx="10" fill="url(#previewCardGrad)" />
          <defs>
            <linearGradient id="previewCardGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0a0a0b" />
              <stop offset="1" stopColor="#16161a" />
            </linearGradient>
          </defs>
          <rect x="46" y="52" width="22" height="16" rx="3" fill="#d4af37" />
          <text x="220" y="66" fontSize="9" fill="hsl(var(--primary))" fontWeight="600" textAnchor="end">VISA</text>
          <text x="46" y="112" fontSize="9" fill="hsl(var(--foreground))" fontFamily="ui-monospace, monospace" letterSpacing="1.5">•••• 8842</text>
          <text x="46" y="132" fontSize="7" fill="hsl(var(--muted-foreground))" letterSpacing="1">ADA LOVELACE</text>
          <text x="214" y="132" fontSize="7" fill="hsl(var(--muted-foreground))" textAnchor="end">12/28</text>
        </svg>
      ),
    },
    {
      title: "Transfer",
      body: "Move money across rails. Wire, ACH, SEPA, crypto. Single flow, real quotes.",
      Preview: () => (
        <svg viewBox="0 0 260 180" className="w-full h-auto">
          <rect x="0" y="0" width="260" height="180" rx="10" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1" />
          <rect x="16" y="20" width="228" height="34" rx="6" fill="hsl(var(--muted))" opacity="0.4" />
          <text x="26" y="35" fontSize="8" fill="hsl(var(--muted-foreground))">FROM</text>
          <text x="26" y="48" fontSize="10" fill="hsl(var(--foreground))" fontWeight="600">USDT Wallet · $18,240.00</text>
          <circle cx="130" cy="72" r="10" fill="hsl(var(--primary))" opacity="0.15" />
          <path d="M125 68 L133 72 L125 76" stroke="hsl(var(--primary))" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <rect x="16" y="90" width="228" height="34" rx="6" fill="hsl(var(--muted))" opacity="0.4" />
          <text x="26" y="105" fontSize="8" fill="hsl(var(--muted-foreground))">TO</text>
          <text x="26" y="118" fontSize="10" fill="hsl(var(--foreground))" fontWeight="600">Wire · Barclays UK</text>
          <rect x="16" y="134" width="228" height="30" rx="6" fill="hsl(var(--primary))" />
          <text x="130" y="153" fontSize="10" fill="hsl(var(--primary-foreground))" fontWeight="600" textAnchor="middle">Review transfer</text>
        </svg>
      ),
    },
  ];

  return (
    <section className="relative z-10 border-t border-border/40 bg-card/20 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-2xl mx-auto text-center mb-10 sm:mb-12"
        >
          <p className="text-[10.5px] uppercase tracking-[0.25em] text-primary font-medium mb-2.5">The product</p>
          <h2 className="text-[32px] sm:text-[44px] font-semibold tracking-[-0.02em] text-foreground leading-[1.05]">
            See the surfaces you'll<br />actually use.
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          {surfaces.map((surface, i) => (
            <motion.div
              key={surface.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.6 }}
              className="rounded-2xl border border-border/50 bg-background/40 backdrop-blur-sm p-5 sm:p-6"
            >
              <div className="mb-5 overflow-hidden rounded-lg border border-border/30">
                <surface.Preview />
              </div>
              <h3 className="text-[16px] font-semibold text-foreground mb-2 tracking-tight">{surface.title}</h3>
              <p className="text-[13px] text-muted-foreground leading-relaxed">{surface.body}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   TRUST BAR — honest industry stats with attribution
   ============================================================ */
function TrustBar() {
  const quotes = [
    {
      icon: Globe2,
      stat: "68%",
      body: "of internationally-mobile professionals hold accounts in three or more currencies.",
      source: "Wise, State of Global Money Report 2024",
    },
    {
      icon: Zap,
      stat: "$45B",
      body: "spent annually on hidden foreign exchange fees by consumers globally.",
      source: "European Commission, 2023 Analysis",
    },
    {
      icon: WalletIcon,
      stat: "5.2",
      body: "the average number of financial apps used by high-income earners, up 40% since 2020.",
      source: "PwC Consumer Banking Survey 2024",
    },
  ];
  return (
    <section className="relative z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-2xl mx-auto text-center mb-10 sm:mb-12"
        >
          <p className="text-[10.5px] uppercase tracking-[0.25em] text-primary font-medium mb-2.5">Why now</p>
          <h2 className="text-[32px] sm:text-[44px] font-semibold tracking-[-0.02em] text-foreground leading-[1.05]">
            Modern money doesn't fit<br />in yesterday's account.
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          {quotes.map((q, i) => (
            <motion.div
              key={q.stat}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.6 }}
              className="rounded-2xl border border-border/50 bg-card/40 backdrop-blur-sm p-6 sm:p-7"
            >
              <q.icon className="w-5 h-5 text-primary mb-5" strokeWidth={1.75} />
              <div className="text-[36px] sm:text-[42px] font-semibold tracking-tight text-foreground leading-none mb-3">{q.stat}</div>
              <p className="text-[13.5px] text-foreground/85 leading-relaxed mb-4">{q.body}</p>
              <p className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground/70 font-medium">— {q.source}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   FINAL CTA
   ============================================================ */
function FinalCTA() {
  return (
    <section className="relative z-10 border-t border-border/40 overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 60% 50% at 50% 100%, hsl(var(--primary) / 0.15), transparent 70%)",
        }}
      />
      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
        >
          <h2 className="text-[36px] sm:text-[52px] font-semibold tracking-[-0.02em] text-foreground leading-[1.05] mb-3 sm:mb-4">
            Your account, waiting.
          </h2>
          <p className="text-[16px] text-muted-foreground mb-7 sm:mb-8 max-w-lg mx-auto leading-relaxed">
            Set up in minutes. No hidden fees. No surprises. Just banking that respects your time.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-4 justify-center">
            <Link href="/register">
              <Button size="lg" className="h-13 px-7 text-[13.5px] font-medium shadow-[0_10px_30px_-8px_hsl(var(--primary)/0.5)]">
                Open your account
                <ArrowRight className="w-4 h-4 ml-2" strokeWidth={2} />
              </Button>
            </Link>
            <Link href="/login" className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors">
              Already have an account? Sign in
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ============================================================
   MARKETING FOOTER
   ============================================================ */
function MarketingFooter() {
  const year = new Date().getFullYear();
  const cols = [
    { title: "Product", links: [{ href: "#features", label: "Features" }, { href: "/register", label: "Get started" }, { href: "/login", label: "Sign in" }] },
    { title: "Company", links: [{ href: "mailto:support@thevorta.com", label: "Contact" }, { href: "mailto:support@thevorta.com", label: "Careers" }] },
    { title: "Legal", links: [{ href: "/terms", label: "Terms" }, { href: "/privacy", label: "Privacy" }] },
  ];
  return (
    <footer className="relative z-10 border-t border-border/40 bg-card/40 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 mb-8">
          <div className="col-span-2 sm:col-span-1">
            <VortaLogo size="md" />
            <p className="mt-4 text-[12.5px] text-muted-foreground leading-relaxed max-w-[220px]">
              Considered banking, built for the way you actually spend.
            </p>
          </div>
          {cols.map((col) => (
            <div key={col.title}>
              <div className="text-[10.5px] uppercase tracking-[0.15em] font-semibold text-foreground/85 mb-4">{col.title}</div>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.href.startsWith("mailto:") || link.href.startsWith("#") ? (
                      <a href={link.href} className="text-[13px] text-muted-foreground hover:text-foreground transition-colors">{link.label}</a>
                    ) : (
                      <Link href={link.href} className="text-[13px] text-muted-foreground hover:text-foreground transition-colors">{link.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="pt-6 border-t border-border/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground/70">
            &copy; {year} Vorta &middot; All rights reserved
          </div>
          <div className="text-[10.5px] uppercase tracking-[0.15em] text-muted-foreground/70">
            Card issued by our BIN sponsor &middot; Regulated activities via partner institutions
          </div>
        </div>
      </div>
    </footer>
  );
}

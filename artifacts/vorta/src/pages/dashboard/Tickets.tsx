import { useState } from "react";
import { useLocation } from "wouter";
import {
  Ticket as TicketIcon, Music, Theater, Trophy, Mic, PartyPopper,
  MoreHorizontal, Sparkles, Heart, Cake, Users, Star,
  MessageCircle, ShieldCheck, PackageCheck, ArrowRight, Loader2,
  Quote, Check, Calendar, MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { useCreateConciergeRequest } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// TODO: replace with real testimonials before launch
const TESTIMONIALS = [
  {
    quote: "Got us two seats to a sold-out show for our anniversary. Third row, dead center. She still talks about it.",
    author: "D.O.",
    context: "Anniversary — Broadway",
  },
  {
    quote: "My son's first game. They found seats in the family section next to the tunnel. He high-fived a player walking out. Priceless.",
    author: "S.A.",
    context: "First NBA game",
  },
  {
    quote: "Proposal at the opera. They handled seats, box champagne, and coordinated with the venue to spotlight our row after the aria. She said yes.",
    author: "N.J.",
    context: "Proposal night",
  },
];

const EVENT_TYPES = [
  { value: "concert",         label: "Concert",             icon: Music },
  { value: "theatre",         label: "Theatre / musical",   icon: Theater },
  { value: "sports",          label: "Sports",              icon: Trophy },
  { value: "opera-classical", label: "Opera / classical",   icon: Mic },
  { value: "comedy",          label: "Comedy",              icon: Mic },
  { value: "festival",        label: "Festival",            icon: PartyPopper },
  { value: "other",           label: "Something else",      icon: MoreHorizontal },
] as const;

const SEATING = [
  { value: "best-available",     label: "Best available",       hint: "Whatever's excellent, trust us" },
  { value: "lower-bowl-arena",   label: "Lower bowl / arena",   hint: "Close, but not on top" },
  { value: "floor-pit",          label: "Floor / pit",          hint: "As close as it gets" },
  { value: "balcony",            label: "Balcony / view seats", hint: "Whole-picture perspective" },
  { value: "vip-hospitality",    label: "VIP / hospitality",    hint: "Lounge, food, drinks included" },
  { value: "suite",              label: "Suite / box",          hint: "Private, catered" },
  { value: "flexible",           label: "Flexible",             hint: "Recommend based on venue" },
] as const;

const OCCASIONS = [
  { value: "birthday",     label: "Birthday",         icon: Cake },
  { value: "anniversary",  label: "Anniversary",      icon: Heart },
  { value: "date-night",   label: "Date night",       icon: Heart },
  { value: "kids-treat",   label: "Something for the kids", icon: Sparkles },
  { value: "bucket-list",  label: "Bucket list",      icon: Star },
  { value: "proposal",     label: "Proposal",         icon: Heart },
  { value: "just-because", label: "Just because",     icon: Sparkles },
  { value: "other",        label: "Other",            icon: MoreHorizontal },
] as const;

const BUDGET_RANGES = [
  { value: "under-200",  label: "Under $200",       hint: "Great seats, sensible" },
  { value: "200-500",    label: "$200 – $500",      hint: "Elevated, memorable" },
  { value: "500-1500",   label: "$500 – $1,500",    hint: "Premium, hospitality-tier" },
  { value: "1500-plus",  label: "$1,500+",          hint: "Signature moments" },
] as const;

type EventType = typeof EVENT_TYPES[number]["value"];
type Seating = typeof SEATING[number]["value"];
type Occasion = typeof OCCASIONS[number]["value"];
type BudgetRange = typeof BUDGET_RANGES[number]["value"];

export default function Tickets() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();

  const [eventType, setEventType] = useState<EventType | "">("");
  const [eventName, setEventName] = useState("");
  const [eventCity, setEventCity] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [numberOfTickets, setNumberOfTickets] = useState(2);
  const [seatingPreference, setSeatingPreference] = useState<Seating | "">("");
  const [occasion, setOccasion] = useState<Occasion | "">("");
  const [budgetRange, setBudgetRange] = useState<BudgetRange | "">("");
  const [companionContext, setCompanionContext] = useState("");

  const canSubmit = eventType !== ""
    && eventName.trim().length > 0
    && seatingPreference !== ""
    && occasion !== ""
    && budgetRange !== ""
    && companionContext.trim().length >= 20;

  const handleSubmit = () => {
    if (!canSubmit) {
      toast.error("Please complete the required fields (context needs at least 20 characters).");
      return;
    }

    const budgetEstimateMap: Record<BudgetRange, string> = {
      "under-200":  "200",
      "200-500":    "500",
      "500-1500":   "1500",
      "1500-plus":  "3000",
    };

    const occasionLabel = OCCASIONS.find((o) => o.value === occasion)?.label ?? "";
    const title = occasion === "other" || occasion === "just-because"
      ? `Tickets: ${eventName.trim()}`
      : `${occasionLabel} · ${eventName.trim()}`;

    createMut.mutate({
      data: {
        category: "EVENT",
        title,
        details: {
          eventType,
          eventName: eventName.trim(),
          eventCity: eventCity.trim() || null,
          eventDate: eventDate || null,
          numberOfTickets,
          seatingPreference,
          occasion,
          companionContext: companionContext.trim(),
          budgetRange,
        },
        estimatedBudget: budgetEstimateMap[budgetRange as BudgetRange],
      },
    }, {
      onSuccess: (r) => {
        toast.success("Your request is with our team. We'll respond within a few hours.");
        setLocation(`/concierge/${r.id}`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Couldn't submit right now — try again."),
    });
  };

  return (
    <div className="page-enter">
      {/* HERO */}
      <section className="relative overflow-hidden -mx-4 sm:-mx-6 px-4 sm:px-6 pt-8 pb-14 sm:pt-12 sm:pb-20 mb-10">
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-br from-purple-500/10 via-primary/5 to-transparent"
        />
        <div
          aria-hidden
          className="absolute top-1/2 right-0 -translate-y-1/2 w-[420px] h-[420px] rounded-full bg-purple-500/10 blur-3xl opacity-40"
        />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-[11px] uppercase tracking-[0.15em] text-primary mb-6">
            <TicketIcon className="w-3 h-3" /> Vorta Tickets
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.05] mb-4">
            The night <span className="text-primary italic">they</span> remember.
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Tell us the show, the occasion, and the person you're taking. Our team sources
            the right seats — the ones that turn a ticket into a story — and delivers them to you.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-8">
            <Button size="lg" onClick={() => document.getElementById("tickets-form")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Plan the night <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
            <div className="text-xs text-muted-foreground pl-2">
              Typical response within a few hours.
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mb-12">
        <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-4">How it works</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <HowStep
            step="01"
            icon={MessageCircle}
            title="Share the moment"
            description="The show, the occasion, the person. What matters. What we should avoid."
          />
          <HowStep
            step="02"
            icon={Sparkles}
            title="We source the seats"
            description="From primary market, authorized resellers, and venue partners. We source on your behalf — we do not hold or resell inventory."
          />
          <HowStep
            step="03"
            icon={PackageCheck}
            title="Delivered before showtime"
            description="Digital tickets to your inbox, or physical to your door. Plus small touches on request — champagne, transport, dinner reservations."
          />
        </div>
      </section>

      {/* WHAT WE HANDLE */}
      <section className="mb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div>
            <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-3">What we handle</div>
            <h3 className="text-xl font-semibold tracking-tight mb-4">Beyond the ticket. The whole moment.</h3>
            <ul className="space-y-2.5">
              {[
                "Sourcing — sold-out shows, premium seating, hospitality packages",
                "Seat selection with reasoning — sightlines, sound, view, atmosphere",
                "Coordinating extras — champagne, dinner, cars, hotel proximity",
                "Special requests — proposal moments, birthday recognition, artist meet-and-greets where available",
                "Group logistics — box seats, suites, group entry",
                "Contingency planning — postponement, refunds, alternatives",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span className="text-foreground/85">{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-border/50 bg-card/40 p-5 sm:p-6">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <div className="text-sm font-semibold">How pricing works</div>
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed space-y-2">
              <p>You share what you'd like to spend. Our team returns with a single all-in USDT quote — the tickets, any extras, our service, everything.</p>
              <p>Accept, funds are held from your Vorta balance. If we cannot secure what we quoted, refunded in full.</p>
              <p>We source on your behalf. We are not a ticket reseller and do not hold inventory.</p>
            </div>
          </div>
        </div>
      </section>

      {/* SOCIAL PROOF */}
      <section className="mb-12">
        <div className="flex items-baseline justify-between mb-4">
          <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">What clients say</div>
          <div className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground/60">Names redacted for privacy</div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {TESTIMONIALS.map((t, i) => (
            <TestimonialCard key={i} quote={t.quote} author={t.author} context={t.context} />
          ))}
        </div>
      </section>

      {/* FORM */}
      <section id="tickets-form" className="mb-8 scroll-mt-8">
        <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
          <div
            aria-hidden
            className="h-1.5 w-full bg-gradient-to-r from-purple-500/60 via-primary/60 to-pink-500/60"
          />
          <CardContent className="p-5 sm:p-8 space-y-7">
            <div>
              <div className="text-[11px] uppercase tracking-[0.15em] text-primary mb-2">Plan the night</div>
              <h3 className="text-2xl font-semibold tracking-tight mb-1">Tell us the moment.</h3>
              <p className="text-xs text-muted-foreground">
                The more you tell us about the show and the person, the sharper our recommendations.
              </p>
            </div>

            {/* Event type */}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
                Type of event<span className="text-danger ml-0.5">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {EVENT_TYPES.map((t) => {
                  const Icon = t.icon;
                  const selected = eventType === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setEventType(t.value)}
                      className={cn(
                        "rounded-lg border p-3 transition-all flex flex-col items-center gap-1.5",
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                          : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                      )}
                    >
                      <Icon className={cn("w-4 h-4", selected ? "text-primary" : "text-muted-foreground")} />
                      <div className="text-xs font-medium text-center">{t.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Event name + city */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Event or show" required hint="Artist, team, show name. Be specific — 'Adele at O2', not 'a concert'.">
                <Input
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="Adele at The O2"
                  autoComplete="off"
                />
              </FormField>
              <FormField label="City" hint="If known — helps us confirm the right venue and date.">
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={eventCity}
                    onChange={(e) => setEventCity(e.target.value)}
                    placeholder="London"
                    className="pl-9"
                    autoComplete="off"
                  />
                </div>
              </FormField>
            </div>

            <FormField label="Preferred date" hint="Leave blank if you're flexible or don't know the schedule yet.">
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                  className="pl-9"
                />
              </div>
            </FormField>

            {/* Tickets + occasion */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
                  <Users className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> Number of tickets<span className="text-danger ml-0.5">*</span>
                </label>
                <TicketCounter value={numberOfTickets} onChange={setNumberOfTickets} min={1} max={8} />
              </div>
              <FormField label="Occasion" required>
                <Select value={occasion} onValueChange={(v) => setOccasion(v as Occasion)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {OCCASIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            {/* Seating preference */}
            <FormField label="Seating preference" required hint="Not sure? Choose 'Flexible' — we'll recommend based on the venue.">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SEATING.map((s) => {
                  const selected = seatingPreference === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setSeatingPreference(s.value)}
                      className={cn(
                        "rounded-lg border p-2.5 text-left transition-all",
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                          : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                      )}
                    >
                      <div className="text-xs font-semibold">{s.label}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">{s.hint}</div>
                    </button>
                  );
                })}
              </div>
            </FormField>

            {/* Budget */}
            <FormField label="Your budget range" required hint="What you have in mind. We come back with a specific quote.">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BUDGET_RANGES.map((b) => {
                  const selected = budgetRange === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() => setBudgetRange(b.value)}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-all",
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                          : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                      )}
                    >
                      <div className="text-sm font-semibold">{b.label}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{b.hint}</div>
                    </button>
                  );
                })}
              </div>
            </FormField>

            {/* Companion context */}
            <FormField
              label="Who's it for, and why this show?"
              required
              hint="This is where the magic lives. Are they into it or is it a surprise? What matters? Any special asks — a birthday announcement, proposal moment, hospitality preferences. (min. 20 characters)"
            >
              <Textarea
                value={companionContext}
                onChange={(e) => setCompanionContext(e.target.value)}
                placeholder="It's my wife's 40th. She grew up on Fleetwood Mac and this is likely their last tour. I want seats close enough to see Stevie's face. Would love to add champagne on arrival and a dinner reservation nearby before the show."
                rows={5}
              />
              <div className="text-[11px] text-muted-foreground mt-1.5 text-right">
                {companionContext.length} characters
              </div>
            </FormField>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-[11px] text-muted-foreground max-w-md leading-relaxed">
                No payment now. We'll review, propose seats and any extras, and quote a single USDT price. You review and accept before we ticket.
              </div>
              <Button size="lg" onClick={handleSubmit} disabled={!canSubmit || createMut.isPending} className="shrink-0">
                {createMut.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Sending…</>
                ) : (
                  <>Send to our team <ArrowRight className="w-4 h-4 ml-1.5" /></>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function HowStep({ step, icon: Icon, title, description }: {
  step: string; icon: React.ComponentType<{ className?: string }>; title: string; description: string;
}) {
  return (
    <div className="rounded-2xl border border-border/50 bg-card/40 p-5">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[10px] font-mono text-muted-foreground/60 tracking-[0.15em]">{step}</span>
        <Icon className="w-4 h-4 text-primary" />
      </div>
      <div className="text-sm font-semibold mb-1.5">{title}</div>
      <div className="text-xs text-muted-foreground leading-relaxed">{description}</div>
    </div>
  );
}

function TestimonialCard({ quote, author, context }: { quote: string; author: string; context: string }) {
  return (
    <div className="rounded-2xl border border-border/50 bg-card/40 p-5">
      <Quote className="w-4 h-4 text-primary/60 mb-3" />
      <p className="text-sm text-foreground/90 leading-relaxed mb-4 italic">&ldquo;{quote}&rdquo;</p>
      <div className="flex items-center gap-2 text-[11px]">
        <div className="w-6 h-6 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary text-[10px] font-semibold">
          {author.charAt(0)}
        </div>
        <div>
          <span className="text-foreground">{author}</span>
          <span className="text-muted-foreground"> · {context}</span>
        </div>
      </div>
    </div>
  );
}

function FormField({ label, hint, required, children }: {
  label: string; hint?: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
        {label}{required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {children}
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function TicketCounter({ value, onChange, min, max }: {
  value: number; onChange: (v: number) => void; min: number; max: number;
}) {
  return (
    <div className="rounded-lg border border-border/50 bg-secondary/10 p-2.5 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="w-8 h-8 rounded-md border border-border/50 bg-background/40 flex items-center justify-center text-sm hover:bg-secondary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >−</button>
      <div className="text-base font-semibold tabular-nums">{value} {value === 1 ? "ticket" : "tickets"}</div>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="w-8 h-8 rounded-md border border-border/50 bg-background/40 flex items-center justify-center text-sm hover:bg-secondary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >+</button>
    </div>
  );
}

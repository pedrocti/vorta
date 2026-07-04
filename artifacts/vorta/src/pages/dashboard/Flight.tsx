import { useState } from "react";
import { useLocation } from "wouter";
import {
  Plane as PlaneIcon, ArrowRight, Loader2, Route, Clock, Layers,
  ShieldCheck, MessageCircle, PackageCheck, Quote, Check,
  Users, ArrowLeftRight, MapPin,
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
    quote: "Two carriers, three cities, one connection I would've missed. They routed me through Doha instead of Dubai — 4 hours shorter, cheaper cabin.",
    author: "K.O.",
    context: "Lagos → Toronto multi-city",
  },
  {
    quote: "Booked our honeymoon in 20 minutes over WhatsApp. Suggested a stopover in Athens I hadn't thought of. Best decision of the trip.",
    author: "R.M.",
    context: "London → Bali honeymoon",
  },
  {
    quote: "Missed my connection in Frankfurt. Called them. Rebooked and in the lounge within an hour. Full refund on the difference.",
    author: "A.B.",
    context: "Business rebook",
  },
];

const TRIP_TYPES = [
  { value: "round-trip",  label: "Round trip",  icon: ArrowLeftRight },
  { value: "one-way",     label: "One way",     icon: ArrowRight },
  { value: "multi-city",  label: "Multi-city",  icon: Route },
] as const;

const CABIN_CLASSES = [
  { value: "economy",          label: "Economy" },
  { value: "premium-economy",  label: "Premium economy" },
  { value: "business",         label: "Business" },
  { value: "first",            label: "First" },
] as const;

const FLEXIBILITY = [
  { value: "exact-dates",  label: "Exact dates",   hint: "These days, non-negotiable" },
  { value: "plus-minus-1", label: "±1 day",        hint: "One day either side is fine" },
  { value: "plus-minus-3", label: "±3 days",       hint: "Give us a window" },
  { value: "flexible",     label: "Flexible week", hint: "Whatever's smart within a week" },
] as const;

type TripType = typeof TRIP_TYPES[number]["value"];
type CabinClass = typeof CABIN_CLASSES[number]["value"];
type Flexibility = typeof FLEXIBILITY[number]["value"];

export default function Flight() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();

  const [tripType, setTripType] = useState<TripType>("round-trip");
  const [fromCity, setFromCity] = useState("");
  const [toCity, setToCity] = useState("");
  const [departDate, setDepartDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [cabinClass, setCabinClass] = useState<CabinClass>("economy");
  const [flexibility, setFlexibility] = useState<Flexibility>("exact-dates");
  const [preferences, setPreferences] = useState("");
  const [notes, setNotes] = useState("");

  const canSubmit = fromCity.trim().length > 0
    && toCity.trim().length > 0
    && departDate.length > 0
    && (tripType !== "round-trip" || returnDate.length > 0)
    && adults >= 1
    && notes.trim().length >= 20;

  const handleSubmit = () => {
    if (!canSubmit) {
      toast.error("Please complete the required fields (notes need at least 20 characters).");
      return;
    }

    const tripLabel = TRIP_TYPES.find((t) => t.value === tripType)?.label ?? "Flight";
    const title = `${tripLabel}: ${fromCity.trim()} → ${toCity.trim()}`;

    createMut.mutate({
      data: {
        category: "FLIGHT",
        title,
        details: {
          tripType,
          fromCity: fromCity.trim(),
          toCity: toCity.trim(),
          departDate,
          returnDate: tripType === "round-trip" ? returnDate : null,
          passengers: { adults, children, infants },
          cabinClass,
          flexibility,
          preferences: preferences.trim(),
          notes: notes.trim(),
        },
        estimatedBudget: null, // No consumer-visible budget for flights — we quote
      },
    }, {
      onSuccess: (r) => {
        toast.success("Your trip is with our team. We'll respond within a few hours.");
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
          className="absolute inset-0 bg-gradient-to-br from-sky-500/10 via-primary/5 to-transparent"
        />
        <div
          aria-hidden
          className="absolute top-1/2 right-0 -translate-y-1/2 w-[420px] h-[420px] rounded-full bg-sky-400/10 blur-3xl opacity-40"
        />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-[11px] uppercase tracking-[0.15em] text-primary mb-6">
            <PlaneIcon className="w-3 h-3" /> Vorta Travel
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.05] mb-4">
            Travel, <span className="text-primary italic">handled</span>.
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Tell us where you're going and why. Our team returns with routing options,
            reasoning, and a single all-in USDT quote. Bookings, seat selection, changes —
            managed on your behalf. You focus on the trip.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-8">
            <Button size="lg" onClick={() => document.getElementById("flight-form")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Brief the team <ArrowRight className="w-4 h-4 ml-1.5" />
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
            title="Brief us"
            description="Route, dates, cabin, flex. And the story — a red-eye before a pitch is a different problem to a honeymoon."
          />
          <HowStep
            step="02"
            icon={Route}
            title="We propose options"
            description="Usually two or three routings with reasoning. Fastest, cheapest, best-timed. You pick."
          />
          <HowStep
            step="03"
            icon={PackageCheck}
            title="We book & manage"
            description="Ticketing, seat selection, meal preferences, mileage credit. Delays and changes — call us."
          />
        </div>
      </section>

      {/* WHAT WE HANDLE */}
      <section className="mb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div>
            <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-3">What we handle</div>
            <h3 className="text-xl font-semibold tracking-tight mb-4">Beyond what a booking site shows you.</h3>
            <ul className="space-y-2.5">
              {[
                "Routing intelligence — hidden connections, multi-carrier itineraries, error fares when they surface",
                "Seat selection with reasoning — exit rows, quiet zones, sleep-friendly nights",
                "Layover strategy — long enough to actually see a city, short enough not to lose the day",
                "Visa and transit awareness — we'll flag transit visa requirements before you book",
                "Meal, mileage, and preferred-carrier requests handled at ticketing",
                "Changes and rebookings — one message, we handle it",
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
              <p>We don't claim to be cheaper than everywhere. We claim to be right.</p>
              <p>Our quote is one number in USDT — the fare, taxes, our service, everything. If a comparable public fare exists, we'll show it. If we can beat it via routing or fare class, we will. If we can't, we'll say so.</p>
              <p>Accept the quote, funds are held from your Vorta balance. If we can't ticket for any reason, refunded in full.</p>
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
      <section id="flight-form" className="mb-8 scroll-mt-8">
        <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
          <div
            aria-hidden
            className="h-1.5 w-full bg-gradient-to-r from-sky-500/60 via-primary/60 to-cyan-500/60"
          />
          <CardContent className="p-5 sm:p-8 space-y-7">
            <div>
              <div className="text-[11px] uppercase tracking-[0.15em] text-primary mb-2">Brief the team</div>
              <h3 className="text-2xl font-semibold tracking-tight mb-1">Where and when.</h3>
              <p className="text-xs text-muted-foreground">
                Real trips have real details. The more specific your brief, the better our proposal.
              </p>
            </div>

            {/* Trip type toggle */}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
                Trip type<span className="text-danger ml-0.5">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TRIP_TYPES.map((t) => {
                  const Icon = t.icon;
                  const selected = tripType === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setTripType(t.value)}
                      className={cn(
                        "rounded-lg border p-3 transition-all flex flex-col items-center gap-1.5",
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                          : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                      )}
                    >
                      <Icon className={cn("w-4 h-4", selected ? "text-primary" : "text-muted-foreground")} />
                      <div className="text-xs font-medium">{t.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Route */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="From" required hint="City name or airport code — 'Lagos', 'LOS', either works.">
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={fromCity}
                    onChange={(e) => setFromCity(e.target.value)}
                    placeholder="Lagos"
                    className="pl-9"
                    autoComplete="off"
                  />
                </div>
              </FormField>
              <FormField label="To" required>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={toCity}
                    onChange={(e) => setToCity(e.target.value)}
                    placeholder="London"
                    className="pl-9"
                    autoComplete="off"
                  />
                </div>
              </FormField>
            </div>

            {/* Dates */}
            <div className={cn("grid gap-4", tripType === "round-trip" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1")}>
              <FormField label="Departure" required>
                <Input
                  type="date"
                  value={departDate}
                  onChange={(e) => setDepartDate(e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                />
              </FormField>
              {tripType === "round-trip" && (
                <FormField label="Return" required>
                  <Input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    min={departDate || new Date().toISOString().slice(0, 10)}
                  />
                </FormField>
              )}
            </div>

            {tripType === "multi-city" && (
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-muted-foreground">
                Multi-city itineraries: enter your first leg above, and describe the rest in the notes at the bottom. Our team will structure the full trip.
              </div>
            )}

            <FormField label="Flexibility" required hint="How much wiggle room do we have with your dates?">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {FLEXIBILITY.map((f) => {
                  const selected = flexibility === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setFlexibility(f.value)}
                      className={cn(
                        "rounded-lg border p-2.5 text-left transition-all",
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                          : "border-border/50 bg-secondary/10 hover:border-border hover:bg-secondary/20",
                      )}
                    >
                      <div className="text-xs font-semibold">{f.label}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">{f.hint}</div>
                    </button>
                  );
                })}
              </div>
            </FormField>

            {/* Passengers */}
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Passengers<span className="text-danger">*</span>
              </label>
              <div className="grid grid-cols-3 gap-3">
                <PaxCounter label="Adults" hint="12+" value={adults} onChange={setAdults} min={1} max={9} />
                <PaxCounter label="Children" hint="2–11" value={children} onChange={setChildren} min={0} max={9} />
                <PaxCounter label="Infants" hint="Under 2" value={infants} onChange={setInfants} min={0} max={4} />
              </div>
            </div>

            {/* Cabin */}
            <FormField label="Cabin class" required>
              <Select value={cabinClass} onValueChange={(v) => setCabinClass(v as CabinClass)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CABIN_CLASSES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Preferences" hint="Airline loyalty, seat type (aisle/window/exit row), meal, mileage program. Anything specific.">
              <Textarea
                value={preferences}
                onChange={(e) => setPreferences(e.target.value)}
                placeholder="Star Alliance preferred. Aisle seats, exit row if possible. Vegetarian meals. British Airways Executive Club #12345678."
                rows={3}
              />
            </FormField>

            <FormField
              label="The story"
              required
              hint="Why the trip, why these dates, what matters. Business, honeymoon, family emergency — the context changes what we recommend. (min. 20 characters)"
            >
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Business trip — client pitch on Thursday morning. Need to arrive at least 12 hours ahead to shake jet lag. Return can be relaxed, would love a stopover if it makes sense."
                rows={5}
              />
              <div className="text-[11px] text-muted-foreground mt-1.5 text-right">
                {notes.length} characters
              </div>
            </FormField>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-[11px] text-muted-foreground max-w-md leading-relaxed">
                No payment now. We'll propose options and quote a single all-in USDT price. You review, accept, and then we ticket.
              </div>
              <Button size="lg" onClick={handleSubmit} disabled={!canSubmit || createMut.isPending} className="shrink-0">
                {createMut.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Sending…</>
                ) : (
                  <>Send brief to team <ArrowRight className="w-4 h-4 ml-1.5" /></>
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

function PaxCounter({ label, hint, value, onChange, min, max }: {
  label: string; hint: string; value: number; onChange: (v: number) => void; min: number; max: number;
}) {
  return (
    <div className="rounded-lg border border-border/50 bg-secondary/10 p-3">
      <div className="text-xs font-medium">{label}</div>
      <div className="text-[10px] text-muted-foreground mb-2">{hint}</div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="w-7 h-7 rounded-md border border-border/50 bg-background/40 flex items-center justify-center text-sm hover:bg-secondary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >−</button>
        <div className="text-sm font-semibold tabular-nums">{value}</div>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          className="w-7 h-7 rounded-md border border-border/50 bg-background/40 flex items-center justify-center text-sm hover:bg-secondary/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >+</button>
      </div>
    </div>
  );
}

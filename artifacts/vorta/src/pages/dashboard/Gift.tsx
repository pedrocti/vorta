import { useState } from "react";
import { useLocation } from "wouter";
import {
  Gift as GiftIcon, Sparkles, Heart, Cake, Baby, Flower2, Coffee, Star,
  MessageCircle, ShieldCheck, PackageCheck, ArrowRight, Loader2,
  Quote, Check,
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
    quote: "They found the exact vintage watch my dad mentioned once in passing. He teared up. That's the reaction I paid for.",
    author: "M.A.",
    context: "Father's 60th",
  },
  {
    quote: "I was in Lagos, she was in London. Delivered on the exact hour, exact address. Note handwritten. I looked like a hero.",
    author: "T.O.",
    context: "Long-distance anniversary",
  },
  {
    quote: "Told them 'she loves quiet luxury, hates flashy.' What arrived was so on-brand for her I wondered if we'd met before.",
    author: "J.K.",
    context: "Wife's 40th",
  },
];

const RELATIONSHIPS = [
  { value: "partner",    label: "Partner / spouse" },
  { value: "mother",     label: "Mother" },
  { value: "father",     label: "Father" },
  { value: "child",      label: "Child" },
  { value: "sibling",    label: "Sibling" },
  { value: "friend",     label: "Friend" },
  { value: "colleague",  label: "Colleague" },
  { value: "other",      label: "Someone else" },
] as const;

const OCCASIONS = [
  { value: "birthday",     label: "Birthday",       icon: Cake },
  { value: "anniversary",  label: "Anniversary",    icon: Heart },
  { value: "mothers-day",  label: "Mother's Day",   icon: Flower2 },
  { value: "fathers-day",  label: "Father's Day",   icon: Coffee },
  { value: "valentines",   label: "Valentine's",    icon: Heart },
  { value: "new-baby",     label: "New baby",       icon: Baby },
  { value: "just-because", label: "Just because",   icon: Sparkles },
  { value: "other",        label: "Other occasion", icon: Star },
] as const;

const BUDGET_RANGES = [
  { value: "under-100",  label: "Under $100",       hint: "Thoughtful essentials" },
  { value: "100-300",    label: "$100 – $300",      hint: "Meaningful, considered" },
  { value: "300-1000",   label: "$300 – $1,000",    hint: "Premium, memorable" },
  { value: "1000-plus",  label: "$1,000+",          hint: "Signature moments" },
] as const;

type Relationship = typeof RELATIONSHIPS[number]["value"];
type Occasion = typeof OCCASIONS[number]["value"];
type BudgetRange = typeof BUDGET_RANGES[number]["value"];

export default function Gift() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();

  const [recipient, setRecipient] = useState("");
  const [relationship, setRelationship] = useState<Relationship | "">("");
  const [occasion, setOccasion] = useState<Occasion | "">("");
  const [occasionDate, setOccasionDate] = useState("");
  const [budgetRange, setBudgetRange] = useState<BudgetRange | "">("");
  const [notes, setNotes] = useState("");

  const canSubmit = recipient.trim().length > 0
    && relationship !== ""
    && occasion !== ""
    && budgetRange !== ""
    && notes.trim().length >= 20; // enforce meaningful notes

  const handleSubmit = () => {
    if (!canSubmit) {
      toast.error("Please fill in all required fields (notes need at least 20 characters).");
      return;
    }

    const budgetEstimateMap: Record<BudgetRange, string> = {
      "under-100":   "100",
      "100-300":     "300",
      "300-1000":    "1000",
      "1000-plus":   "2000",
    };

    const title = occasion === "just-because"
      ? `Gift for ${recipient.trim()}`
      : `${OCCASIONS.find((o) => o.value === occasion)?.label} gift for ${recipient.trim()}`;

    createMut.mutate({
      data: {
        category: "GIFT",
        title,
        details: {
          recipient: recipient.trim(),
          relationship,
          occasion,
          occasionDate: occasionDate || null,
          budgetRange,
          notes: notes.trim(),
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
          className="absolute inset-0 bg-gradient-to-br from-pink-500/10 via-purple-500/5 to-transparent"
        />
        <div
          aria-hidden
          className="absolute top-1/2 right-0 -translate-y-1/2 w-[420px] h-[420px] rounded-full bg-primary/10 blur-3xl opacity-40"
        />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-[11px] uppercase tracking-[0.15em] text-primary mb-6">
            <GiftIcon className="w-3 h-3" /> Vorta Gifts
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.05] mb-4">
            The gift that makes them <span className="text-primary italic">really</span> feel it.
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Tell us who, why, and what they're like. Our concierge team sources, wraps,
            and delivers a considered gift — anywhere in the world — with a handwritten note
            that sounds like you, not us.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-8">
            <Button size="lg" onClick={() => document.getElementById("gift-form")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Start a gift request <ArrowRight className="w-4 h-4 ml-1.5" />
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
            title="Tell us the story"
            description="Who they are, what they love, what the occasion means. The more you share, the more it lands."
          />
          <HowStep
            step="02"
            icon={Sparkles}
            title="We source & propose"
            description="Our team returns with a considered suggestion (or two) plus a transparent all-in quote in USDT."
          />
          <HowStep
            step="03"
            icon={PackageCheck}
            title="We handle everything"
            description="Selection, wrapping, note, delivery. You get updates. They get a moment."
          />
        </div>
      </section>

      {/* OCCASIONS */}
      <section className="mb-12">
        <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-4">Occasions we handle</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {OCCASIONS.slice(0, 8).map((o) => {
            const Icon = o.icon;
            return (
              <div key={o.value} className="rounded-xl border border-border/50 bg-card/40 p-3 sm:p-4 hover:border-primary/30 hover:bg-card/60 transition-all">
                <Icon className="w-4 h-4 text-primary/80 mb-2" />
                <div className="text-xs font-medium">{o.label}</div>
              </div>
            );
          })}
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

      {/* WHAT WE HANDLE */}
      <section className="mb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div>
            <div className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-3">What we handle</div>
            <h3 className="text-xl font-semibold tracking-tight mb-4">End-to-end. So you can just be present.</h3>
            <ul className="space-y-2.5">
              {[
                "Sourcing — from artisan makers to global retailers",
                "Vetting & quality check before it ships",
                "Discreet, elegant packaging",
                "Handwritten card in your voice",
                "Delivery scheduling (down to the hour where possible)",
                "Follow-up: a delivery confirmation, a photo if appropriate",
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
              <div className="text-sm font-semibold">Transparent pricing</div>
            </div>
            <div className="text-xs text-muted-foreground leading-relaxed space-y-2">
              <p>You share the budget range. Our team returns with a single all-in quote in USDT — the gift, packaging, note, delivery. No surprise fees.</p>
              <p>If you accept, the amount is held from your Vorta balance. If we cannot fulfill for any reason, it's refunded in full.</p>
              <p>If plans change or you're not satisfied before we ship, cancel and get 100% back.</p>
            </div>
          </div>
        </div>
      </section>

      {/* FORM */}
      <section id="gift-form" className="mb-8 scroll-mt-8">
        <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
          <div
            aria-hidden
            className="h-1.5 w-full bg-gradient-to-r from-pink-500/60 via-primary/60 to-purple-500/60"
          />
          <CardContent className="p-5 sm:p-8 space-y-6">
            <div>
              <div className="text-[11px] uppercase tracking-[0.15em] text-primary mb-2">Start your gift</div>
              <h3 className="text-2xl font-semibold tracking-tight mb-1">Tell us the story.</h3>
              <p className="text-xs text-muted-foreground">
                Our team reads every request personally. The more specific you are, the better it lands.
              </p>
            </div>

            <FormField label="Who is this for?" required>
              <Input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="First name is enough — e.g. Ada, Emma, Mum"
                autoComplete="off"
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Relationship" required>
                <Select value={relationship} onValueChange={(v) => setRelationship(v as Relationship)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {RELATIONSHIPS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Occasion" required>
                <Select value={occasion} onValueChange={(v) => setOccasion(v as Occasion)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {OCCASIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <FormField label="Date they should receive it" hint="Optional but helpful — we plan backward from this date.">
              <Input
                type="date"
                value={occasionDate}
                onChange={(e) => setOccasionDate(e.target.value)}
                min={new Date().toISOString().slice(0, 10)}
              />
            </FormField>

            <FormField label="Your budget range" required hint="Not what we'll charge — what you have in mind. We'll come back with a specific quote.">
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

            <FormField
              label="Tell us about them & the moment"
              required
              hint="What do they love? What have they mentioned recently? What tone are you going for? What should we avoid? (min. 20 characters)"
            >
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="She's into slow living, hates loud brands, mentioned wanting a good ceramic mug last month. It's her 30th and she's spent the year moving houses so I want it to feel like a soft landing. Budget-flexible on quality."
                rows={5}
              />
              <div className="text-[11px] text-muted-foreground mt-1.5 text-right">
                {notes.length} characters
              </div>
            </FormField>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-[11px] text-muted-foreground max-w-md leading-relaxed">
                No payment is required now. We'll review your request and propose a quote — you review and accept before anything is charged.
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

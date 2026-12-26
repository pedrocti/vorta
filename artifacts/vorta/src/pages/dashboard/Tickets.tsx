import { useLocation } from "wouter";
import { toast } from "sonner";
import { MusicNotes, MaskHappy, Trophy, Microphone, Smiley, Confetti, DotsThree, Cake, Heart, Sparkle, Star, HeartStraight } from "@phosphor-icons/react";
import { useCreateConciergeRequest } from "@workspace/api-client-react";
import { surface } from "@/components/home/HomeParts";
import { Wizard, Field, Tiles, Counter, StoryBox, useDraft, inputClass, type WizardStep } from "@/components/concierge/ConciergeParts";
import { cn } from "@/lib/utils";

const EVENT_TYPES = [
  { value: "concert", label: "Concert", icon: MusicNotes },
  { value: "theatre", label: "Theatre or musical", icon: MaskHappy },
  { value: "sports", label: "Sports", icon: Trophy },
  { value: "opera-classical", label: "Opera or classical", icon: Microphone },
  { value: "comedy", label: "Comedy", icon: Smiley },
  { value: "festival", label: "Festival", icon: Confetti },
  { value: "other", label: "Something else", icon: DotsThree },
] as const;

const SEATING = [
  { value: "best-available", label: "Best available", hint: "You choose for me" },
  { value: "lower-bowl-arena", label: "Lower level", hint: "Close, with a good view" },
  { value: "floor-pit", label: "Floor or pit", hint: "As close as possible" },
  { value: "balcony", label: "Balcony", hint: "See the whole stage" },
  { value: "vip-hospitality", label: "VIP", hint: "Lounge, food and drinks" },
  { value: "suite", label: "Private box", hint: "Your own space" },
  { value: "flexible", label: "Not sure", hint: "Suggest what's best" },
] as const;

const OCCASIONS = [
  { value: "birthday", label: "Birthday", icon: Cake },
  { value: "anniversary", label: "Anniversary", icon: Heart },
  { value: "date-night", label: "Date night", icon: HeartStraight },
  { value: "kids-treat", label: "Treat for the kids", icon: Sparkle },
  { value: "bucket-list", label: "Bucket list", icon: Star },
  { value: "proposal", label: "Proposal", icon: Heart },
  { value: "just-because", label: "Just because", icon: Sparkle },
  { value: "other", label: "Other", icon: DotsThree },
] as const;

const BUDGETS = [
  { value: "under-200", label: "Under $200", hint: "Good seats, fair price" },
  { value: "200-500", label: "$200 to $500", hint: "Great seats" },
  { value: "500-1500", label: "$500 to $1,500", hint: "Premium or VIP" },
  { value: "1500-plus", label: "$1,500 or more", hint: "The very best" },
] as const;
const BUDGET_ESTIMATE: Record<string, string> = { "under-200": "200", "200-500": "500", "500-1500": "1500", "1500-plus": "3000" };

const STARTERS = ["I'm going with…", "It matters because…", "We'd love…", "Please avoid…"];

const label = (list: readonly { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? "";

export default function Tickets() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();
  const [d, set, clear] = useDraft("tickets", {
    eventType: "", eventName: "", eventCity: "", eventDate: "", numberOfTickets: 2, seatingPreference: "", occasion: "", budgetRange: "", companionContext: "",
  });

  const steps: WizardStep[] = [
    {
      id: "event", title: "What do you want to see?", sub: "The artist, team or show, and where if you know.",
      check: () => (!d.eventType ? "Choose the type of event." : !d.eventName.trim() ? "Add the event name to continue." : null),
      content: (
        <>
          <Tiles label="Event type" options={EVENT_TYPES} value={d.eventType as never} onChange={(v) => set({ eventType: v })} columns={4} />
          <Field label="Event or performer">
            <input className={inputClass} value={d.eventName} onChange={(e) => set({ eventName: e.target.value })} maxLength={120} placeholder="Artist, team or show name" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" optional>
              <input className={inputClass} value={d.eventCity} onChange={(e) => set({ eventCity: e.target.value })} maxLength={80} placeholder="e.g. London" />
            </Field>
            <Field label="Date" optional>
              <input type="date" className={inputClass} value={d.eventDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ eventDate: e.target.value })} />
            </Field>
          </div>
        </>
      ),
    },
    {
      id: "seats", title: "How many, and where?", sub: "We look for seats together unless you tell us otherwise.",
      check: () => (!d.seatingPreference ? "Choose where you'd like to sit." : null),
      content: (
        <>
          <div className={cn(surface, "px-4 py-1")}>
            <Counter label="Tickets" value={d.numberOfTickets} min={1} max={20} onChange={(v) => set({ numberOfTickets: v })} />
          </div>
          <Tiles label="Seating" options={SEATING} value={d.seatingPreference as never} onChange={(v) => set({ seatingPreference: v })} />
        </>
      ),
    },
    {
      id: "occasion", title: "What's it for?", sub: "And roughly what you'd like to spend in total.",
      check: () => (!d.occasion ? "Choose an occasion." : !d.budgetRange ? "Choose a budget to continue." : null),
      content: (
        <>
          <Tiles label="Occasion" options={OCCASIONS} value={d.occasion as never} onChange={(v) => set({ occasion: v })} columns={4} />
          <Field label="Budget" hint="This guides us. Your exact price comes later, for you to approve.">
            <Tiles label="Budget" options={BUDGETS} value={d.budgetRange as never} onChange={(v) => set({ budgetRange: v })} />
          </Field>
        </>
      ),
    },
    {
      id: "story", title: "Make it the right night", sub: "Who you're going with and what would make it great. Tap a starter if you're stuck.",
      check: () => (d.companionContext.trim().length < 20 ? "A few more words help us get it right (at least 20 characters)." : null),
      content: (
        <StoryBox label="About the night" value={d.companionContext} onChange={(v) => set({ companionContext: v })} starters={STARTERS} min={20}
          placeholder="I'm taking my sister for her 30th. She's a huge fan. We'd love to be close to the stage and grab dinner nearby." />
      ),
    },
  ];

  const submit = () => {
    const occ = label(OCCASIONS, d.occasion);
    const title = d.occasion === "other" || d.occasion === "just-because" ? `Tickets: ${d.eventName.trim()}` : `${occ} · ${d.eventName.trim()}`;
    createMut.mutate({
      data: {
        category: "EVENT",
        title,
        details: {
          eventType: d.eventType, eventName: d.eventName.trim(), eventCity: d.eventCity.trim() || null, eventDate: d.eventDate || null,
          numberOfTickets: d.numberOfTickets, seatingPreference: d.seatingPreference, occasion: d.occasion,
          companionContext: d.companionContext.trim(), budgetRange: d.budgetRange,
        },
        estimatedBudget: BUDGET_ESTIMATE[d.budgetRange],
      },
    }, {
      onSuccess: (r) => { clear(); setLocation(`/concierge/${r.id}?sent=1`); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Your request didn't send. Please try again."),
    });
  };

  const where = [d.eventCity.trim(), d.eventDate && new Date(`${d.eventDate}T12:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ");
  return (
    <Wizard service="EVENT" steps={steps} onSubmit={submit} submitting={createMut.isPending}
      review={[
        { label: "Event", value: d.eventName.trim() && `${d.eventName.trim()} (${label(EVENT_TYPES, d.eventType).toLowerCase()})`, step: 0 },
        { label: "Where, when", value: where || "Not set", step: 0 },
        { label: "Tickets", value: `${d.numberOfTickets} · ${label(SEATING, d.seatingPreference)}`, step: 1 },
        { label: "Occasion", value: label(OCCASIONS, d.occasion), step: 2 },
        { label: "Budget", value: label(BUDGETS, d.budgetRange), step: 2 },
        { label: "The night", value: d.companionContext.trim(), step: 3 },
      ]} />
  );
}

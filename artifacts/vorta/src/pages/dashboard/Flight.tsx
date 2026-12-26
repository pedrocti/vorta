import { useLocation } from "wouter";
import { toast } from "sonner";
import { ArrowsLeftRight, ArrowRight, Path, ArrowsDownUp } from "@phosphor-icons/react";
import { useCreateConciergeRequest } from "@workspace/api-client-react";
import { surface } from "@/components/home/HomeParts";
import { Wizard, Field, Tiles, Counter, useDraft, inputClass, type WizardStep } from "@/components/concierge/ConciergeParts";
import { cn } from "@/lib/utils";

const TRIP_TYPES = [
  { value: "round-trip", label: "Round trip", icon: ArrowsLeftRight },
  { value: "one-way", label: "One way", icon: ArrowRight },
  { value: "multi-city", label: "Multi-city", icon: Path },
] as const;

const CABINS = [
  { value: "economy", label: "Economy" },
  { value: "premium-economy", label: "Premium economy" },
  { value: "business", label: "Business" },
  { value: "first", label: "First" },
] as const;

const FLEXIBILITY = [
  { value: "exact-dates", label: "Exact dates", hint: "Only these days" },
  { value: "plus-minus-1", label: "1 day either side", hint: "For a better fare" },
  { value: "plus-minus-3", label: "3 days either side", hint: "More options" },
  { value: "flexible", label: "Any day that week", hint: "Cheapest wins" },
] as const;

const label = (list: readonly { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? "";
const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }) : "");
const today = () => new Date().toISOString().slice(0, 10);

export default function Flight() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();
  const [d, set, clear] = useDraft("flight", {
    tripType: "round-trip", fromCity: "", toCity: "", departDate: "", returnDate: "",
    adults: 1, children: 0, infants: 0, cabinClass: "economy", flexibility: "exact-dates", preferences: "", notes: "",
  });
  const roundTrip = d.tripType === "round-trip";
  const people = d.adults + d.children + d.infants;

  const steps: WizardStep[] = [
    {
      id: "route", title: "Where are you flying?", sub: "City or airport names are fine.",
      check: () => (!d.fromCity.trim() || !d.toCity.trim() ? "Add where you're flying from and to." : null),
      content: (
        <>
          <Tiles label="Trip type" options={TRIP_TYPES} value={d.tripType as never} onChange={(v) => set({ tripType: v })} columns={3} />
          <div className={cn(surface, "p-2 relative")}>
            <label htmlFor="flight-from" className="block px-3 pt-2.5 text-[12px] text-muted-foreground">From</label>
            <input id="flight-from" className="w-full bg-transparent outline-none px-3 pb-3 pt-1 text-[16px] font-medium placeholder:text-muted-foreground/60"
              value={d.fromCity} onChange={(e) => set({ fromCity: e.target.value })} placeholder="e.g. Lagos" maxLength={80} />
            <div className="border-t border-white/[0.05] mx-3" />
            <label htmlFor="flight-to" className="block px-3 pt-2.5 text-[12px] text-muted-foreground">To</label>
            <input id="flight-to" className="w-full bg-transparent outline-none px-3 pb-3 pt-1 text-[16px] font-medium placeholder:text-muted-foreground/60"
              value={d.toCity} onChange={(e) => set({ toCity: e.target.value })} placeholder="e.g. London" maxLength={80} />
            <button type="button" onClick={() => set({ fromCity: d.toCity, toCity: d.fromCity })} aria-label="Swap from and to"
              className="absolute right-4 top-1/2 -translate-y-1/2 grid place-items-center w-10 h-10 rounded-full bg-[hsl(220_9%_17%)] ring-1 ring-white/[0.08] text-primary hover:rotate-180 transition-transform duration-300">
              <ArrowsDownUp size={18} weight="bold" />
            </button>
          </div>
          {d.tripType === "multi-city" && (
            <p className="text-[12.5px] text-muted-foreground -mt-2">Add the other stops in the last step and we'll plan the whole route.</p>
          )}
        </>
      ),
    },
    {
      id: "dates", title: "When are you travelling?", sub: "Being a little flexible often finds a cheaper fare.",
      check: () => {
        if (!d.departDate) return "Choose your departure date.";
        if (roundTrip && !d.returnDate) return "Choose your return date.";
        if (roundTrip && d.returnDate < d.departDate) return "Your return date is before your departure.";
        return null;
      },
      content: (
        <>
          <div className={cn("grid gap-3", roundTrip ? "grid-cols-2" : "grid-cols-1")}>
            <Field label="Depart">
              <input type="date" className={inputClass} value={d.departDate} min={today()} onChange={(e) => set({ departDate: e.target.value })} />
            </Field>
            {roundTrip && (
              <Field label="Return">
                <input type="date" className={inputClass} value={d.returnDate} min={d.departDate || today()} onChange={(e) => set({ returnDate: e.target.value })} />
              </Field>
            )}
          </div>
          <Field label="How flexible are you?">
            <Tiles label="Flexibility" options={FLEXIBILITY} value={d.flexibility as never} onChange={(v) => set({ flexibility: v })} />
          </Field>
        </>
      ),
    },
    {
      id: "people", title: "Who's travelling?", sub: "And how you'd like to fly.",
      check: () => (d.adults < 1 ? "At least one adult needs to travel." : d.infants > d.adults ? "Each infant needs an adult on the booking." : null),
      content: (
        <>
          <div className={cn(surface, "px-4 py-1 divide-y divide-white/[0.05]")}>
            <Counter label="Adults" sub="12 and over" value={d.adults} min={1} onChange={(v) => set({ adults: v })} />
            <Counter label="Children" sub="2 to 11" value={d.children} onChange={(v) => set({ children: v })} />
            <Counter label="Infants" sub="Under 2, on a lap" value={d.infants} onChange={(v) => set({ infants: v })} />
          </div>
          <Field label="Cabin">
            <Tiles label="Cabin" options={CABINS} value={d.cabinClass as never} onChange={(v) => set({ cabinClass: v })} />
          </Field>
        </>
      ),
    },
    {
      id: "extras", title: "Anything we should know?", sub: "Both are optional. Skip ahead if you're happy.",
      content: (
        <>
          <Field label="Preferences" optional>
            <input className={inputClass} value={d.preferences} onChange={(e) => set({ preferences: e.target.value })} maxLength={200}
              placeholder="Airlines, aisle or window, extra bags" />
          </Field>
          <Field label="Notes for our team" optional>
            <textarea rows={4} maxLength={1500} value={d.notes} onChange={(e) => set({ notes: e.target.value })}
              placeholder={d.tripType === "multi-city" ? "List the other stops and dates." : "Reason for the trip, times that suit you, anything else."}
              className="w-full rounded-[18px] bg-white/[0.035] ring-1 ring-inset ring-white/[0.08] focus:ring-2 focus:ring-primary outline-none px-4 py-3.5 text-[14.5px] leading-relaxed resize-none placeholder:text-muted-foreground/70" />
          </Field>
        </>
      ),
    },
  ];

  const submit = () => {
    createMut.mutate({
      data: {
        category: "FLIGHT",
        title: `${label(TRIP_TYPES, d.tripType)}: ${d.fromCity.trim()} to ${d.toCity.trim()}`,
        details: {
          tripType: d.tripType, fromCity: d.fromCity.trim(), toCity: d.toCity.trim(), departDate: d.departDate,
          returnDate: roundTrip ? d.returnDate : null,
          passengers: { adults: d.adults, children: d.children, infants: d.infants },
          cabinClass: d.cabinClass, flexibility: d.flexibility, preferences: d.preferences.trim(), notes: d.notes.trim(),
        },
        estimatedBudget: null,
      },
    }, {
      onSuccess: (r) => { clear(); setLocation(`/concierge/${r.id}?sent=1`); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Your request didn't send. Please try again."),
    });
  };

  return (
    <Wizard service="FLIGHT" steps={steps} onSubmit={submit} submitting={createMut.isPending}
      review={[
        { label: "Route", value: d.fromCity.trim() && `${d.fromCity.trim()} to ${d.toCity.trim()} · ${label(TRIP_TYPES, d.tripType).toLowerCase()}`, step: 0 },
        { label: "Dates", value: roundTrip ? `${day(d.departDate)} to ${day(d.returnDate)}` : day(d.departDate), step: 1 },
        { label: "Flexibility", value: label(FLEXIBILITY, d.flexibility), step: 1 },
        { label: "Travellers", value: `${people} ${people === 1 ? "person" : "people"} · ${label(CABINS, d.cabinClass)}`, step: 2 },
        { label: "Preferences", value: d.preferences.trim(), step: 3 },
        { label: "Notes", value: d.notes.trim(), step: 3 },
      ]} />
  );
}

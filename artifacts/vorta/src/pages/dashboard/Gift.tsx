import { useLocation } from "wouter";
import { toast } from "sonner";
import { Cake, Heart, Flower, Coffee, Baby, Sparkle, Star, HeartStraight } from "@phosphor-icons/react";
import { useCreateConciergeRequest } from "@workspace/api-client-react";
import { Wizard, Field, Tiles, StoryBox, useDraft, inputClass, type WizardStep } from "@/components/concierge/ConciergeParts";

const RELATIONSHIPS = [
  { value: "partner", label: "Partner or spouse" },
  { value: "mother", label: "Mother" },
  { value: "father", label: "Father" },
  { value: "child", label: "Child" },
  { value: "sibling", label: "Sibling" },
  { value: "friend", label: "Friend" },
  { value: "colleague", label: "Colleague" },
  { value: "other", label: "Someone else" },
] as const;

const OCCASIONS = [
  { value: "birthday", label: "Birthday", icon: Cake },
  { value: "anniversary", label: "Anniversary", icon: Heart },
  { value: "mothers-day", label: "Mother's Day", icon: Flower },
  { value: "fathers-day", label: "Father's Day", icon: Coffee },
  { value: "valentines", label: "Valentine's", icon: HeartStraight },
  { value: "new-baby", label: "New baby", icon: Baby },
  { value: "just-because", label: "Just because", icon: Sparkle },
  { value: "other", label: "Something else", icon: Star },
] as const;

const BUDGETS = [
  { value: "under-100", label: "Under $100", hint: "A small thank you" },
  { value: "100-300", label: "$100 to $300", hint: "Something special" },
  { value: "300-1000", label: "$300 to $1,000", hint: "A big moment" },
  { value: "1000-plus", label: "$1,000 or more", hint: "No limit in mind" },
] as const;
const BUDGET_ESTIMATE: Record<string, string> = { "under-100": "100", "100-300": "300", "300-1000": "1000", "1000-plus": "2000" };

const STARTERS = ["They love…", "Lately they mentioned…", "Please avoid…", "The note should say…"];

const label = (list: readonly { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? "";

export default function Gift() {
  const [, setLocation] = useLocation();
  const createMut = useCreateConciergeRequest();
  const [d, set, clear] = useDraft("gift", { recipient: "", relationship: "", occasion: "", occasionDate: "", budgetRange: "", notes: "" });
  const name = d.recipient.trim() || "them";

  const steps: WizardStep[] = [
    {
      id: "who", title: "Who is the gift for?", sub: "A first name is enough.",
      check: () => (!d.recipient.trim() ? "Add their name to continue." : !d.relationship ? "Choose how you know them." : null),
      content: (
        <>
          <Field label="Their name">
            <input className={inputClass} value={d.recipient} onChange={(e) => set({ recipient: e.target.value })} placeholder="e.g. Ada" maxLength={60} autoFocus />
          </Field>
          <Field label="They are your">
            <Tiles label="Relationship" options={RELATIONSHIPS} value={d.relationship as never} onChange={(v) => set({ relationship: v })} />
          </Field>
        </>
      ),
    },
    {
      id: "occasion", title: `What's the occasion for ${name}?`, sub: "We plan the timing around it.",
      check: () => (!d.occasion ? "Pick an occasion to continue." : null),
      content: (
        <>
          <Tiles label="Occasion" options={OCCASIONS} value={d.occasion as never} onChange={(v) => set({ occasion: v })} columns={4} />
          <Field label="When should it arrive?" optional hint="We work back from this date so it lands on time.">
            <input type="date" className={inputClass} value={d.occasionDate} min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => set({ occasionDate: e.target.value })} />
          </Field>
        </>
      ),
    },
    {
      id: "budget", title: "What would you like to spend?", sub: "This guides our ideas. Your exact price comes later, for you to approve.",
      check: () => (!d.budgetRange ? "Choose a budget to continue." : null),
      content: <Tiles label="Budget" options={BUDGETS} value={d.budgetRange as never} onChange={(v) => set({ budgetRange: v })} />,
    },
    {
      id: "story", title: `Tell us about ${name}`, sub: "What they enjoy, what they've talked about, what to avoid. Tap a starter if you're stuck.",
      check: () => (d.notes.trim().length < 20 ? "A few more words help us choose well (at least 20 characters)." : null),
      content: (
        <StoryBox label="About them" value={d.notes} onChange={(v) => set({ notes: v })} starters={STARTERS} min={20}
          placeholder="She loves pottery and quiet mornings. Lately she said her favourite mug broke. Please avoid big logos." />
      ),
    },
  ];

  const submit = () => {
    const occ = label(OCCASIONS, d.occasion);
    const title = d.occasion === "just-because" ? `Gift for ${d.recipient.trim()}` : `${occ} gift for ${d.recipient.trim()}`;
    createMut.mutate({
      data: {
        category: "GIFT",
        title,
        details: {
          recipient: d.recipient.trim(), relationship: d.relationship, occasion: d.occasion,
          occasionDate: d.occasionDate || null, budgetRange: d.budgetRange, notes: d.notes.trim(),
        },
        estimatedBudget: BUDGET_ESTIMATE[d.budgetRange],
      },
    }, {
      onSuccess: (r) => { clear(); setLocation(`/concierge/${r.id}?sent=1`); },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Your request didn't send. Please try again."),
    });
  };

  return (
    <Wizard service="GIFT" steps={steps} onSubmit={submit} submitting={createMut.isPending}
      review={[
        { label: "For", value: d.recipient.trim() && `${d.recipient.trim()} (${label(RELATIONSHIPS, d.relationship).toLowerCase()})`, step: 0 },
        { label: "Occasion", value: label(OCCASIONS, d.occasion), step: 1 },
        { label: "Arrive by", value: d.occasionDate ? new Date(`${d.occasionDate}T12:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "No date set", step: 1 },
        { label: "Budget", value: label(BUDGETS, d.budgetRange), step: 2 },
        { label: "About them", value: d.notes.trim(), step: 3 },
      ]} />
  );
}

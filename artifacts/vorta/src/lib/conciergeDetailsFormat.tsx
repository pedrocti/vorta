import { format } from "date-fns";

export type ConciergeCategory = "GIFT" | "FLIGHT" | "EVENT" | "BILL_PAYMENT";

export type DetailField = {
  label: string;
  value: string;
  multiline?: boolean;
};

/**
 * Turn a concierge request's `details` JSON blob into a list of human-readable
 * label/value pairs, keyed by category. Missing fields are dropped, not shown.
 */
export function formatConciergeDetails(
  category: string,
  details: unknown,
): DetailField[] {
  if (!details || typeof details !== "object") return [];
  const d = details as Record<string, unknown>;

  switch (category as ConciergeCategory) {
    case "GIFT":          return formatGift(d);
    case "FLIGHT":        return formatFlight(d);
    case "EVENT":         return formatEvent(d);
    case "BILL_PAYMENT":  return formatBillPayment(d);
    default:              return formatGeneric(d);
  }
}

// ---------- GIFT ----------
function formatGift(d: Record<string, unknown>): DetailField[] {
  const out: DetailField[] = [];
  push(out, "Recipient", asString(d.recipient));
  push(out, "Relationship", labelize(RELATIONSHIP_LABELS, asString(d.relationship)));
  push(out, "Occasion", labelize(GIFT_OCCASION_LABELS, asString(d.occasion)));
  push(out, "Occasion date", formatDateOrNull(asString(d.occasionDate)));
  push(out, "Budget range", labelize(GIFT_BUDGET_LABELS, asString(d.budgetRange)));
  push(out, "Notes from client", asString(d.notes), { multiline: true });
  return out;
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  partner: "Partner / spouse",
  mother: "Mother", father: "Father", child: "Child",
  sibling: "Sibling", friend: "Friend", colleague: "Colleague",
  other: "Other",
};
const GIFT_OCCASION_LABELS: Record<string, string> = {
  birthday: "Birthday", anniversary: "Anniversary",
  "mothers-day": "Mother's Day", "fathers-day": "Father's Day",
  valentines: "Valentine's", "new-baby": "New baby",
  "just-because": "Just because", other: "Other",
};
const GIFT_BUDGET_LABELS: Record<string, string> = {
  "under-100": "Under $100",
  "100-300": "$100 – $300",
  "300-1000": "$300 – $1,000",
  "1000-plus": "$1,000+",
};

// ---------- FLIGHT ----------
function formatFlight(d: Record<string, unknown>): DetailField[] {
  const out: DetailField[] = [];
  push(out, "Trip type", labelize(FLIGHT_TRIP_LABELS, asString(d.tripType)));
  const from = asString(d.fromCity);
  const to = asString(d.toCity);
  if (from && to) push(out, "Route", `${from} → ${to}`);
  else {
    push(out, "From", from);
    push(out, "To", to);
  }
  push(out, "Departure", formatDateOrNull(asString(d.departDate)));
  push(out, "Return", formatDateOrNull(asString(d.returnDate)));
  push(out, "Flexibility", labelize(FLIGHT_FLEX_LABELS, asString(d.flexibility)));

  // Passengers is a nested object
  const pax = d.passengers as Record<string, unknown> | undefined;
  if (pax && typeof pax === "object") {
    const adults = numOrZero(pax.adults);
    const children = numOrZero(pax.children);
    const infants = numOrZero(pax.infants);
    const parts: string[] = [];
    if (adults) parts.push(`${adults} adult${adults === 1 ? "" : "s"}`);
    if (children) parts.push(`${children} child${children === 1 ? "" : "ren"}`);
    if (infants) parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
    if (parts.length) push(out, "Passengers", parts.join(", "));
  }

  push(out, "Cabin class", labelize(FLIGHT_CABIN_LABELS, asString(d.cabinClass)));
  push(out, "Preferences", asString(d.preferences), { multiline: true });
  push(out, "The story", asString(d.notes), { multiline: true });
  return out;
}

const FLIGHT_TRIP_LABELS: Record<string, string> = {
  "round-trip": "Round trip", "one-way": "One way", "multi-city": "Multi-city",
};
const FLIGHT_FLEX_LABELS: Record<string, string> = {
  "exact-dates": "Exact dates",
  "plus-minus-1": "±1 day flexibility",
  "plus-minus-3": "±3 days flexibility",
  "flexible": "Flexible within a week",
};
const FLIGHT_CABIN_LABELS: Record<string, string> = {
  "economy": "Economy",
  "premium-economy": "Premium economy",
  "business": "Business",
  "first": "First",
};

// ---------- EVENT ----------
function formatEvent(d: Record<string, unknown>): DetailField[] {
  const out: DetailField[] = [];
  push(out, "Type", labelize(EVENT_TYPE_LABELS, asString(d.eventType)));
  push(out, "Event", asString(d.eventName));
  push(out, "City", asString(d.eventCity));
  push(out, "Preferred date", formatDateOrNull(asString(d.eventDate)));
  const nTickets = numOrZero(d.numberOfTickets);
  if (nTickets) push(out, "Tickets", `${nTickets} ticket${nTickets === 1 ? "" : "s"}`);
  push(out, "Seating", labelize(EVENT_SEATING_LABELS, asString(d.seatingPreference)));
  push(out, "Occasion", labelize(EVENT_OCCASION_LABELS, asString(d.occasion)));
  push(out, "Budget range", labelize(EVENT_BUDGET_LABELS, asString(d.budgetRange)));
  push(out, "Who it's for", asString(d.companionContext), { multiline: true });
  return out;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  concert: "Concert", theatre: "Theatre / musical", sports: "Sports",
  "opera-classical": "Opera / classical", comedy: "Comedy",
  festival: "Festival", other: "Other",
};
const EVENT_SEATING_LABELS: Record<string, string> = {
  "best-available": "Best available",
  "lower-bowl-arena": "Lower bowl / arena",
  "floor-pit": "Floor / pit",
  "balcony": "Balcony / view seats",
  "vip-hospitality": "VIP / hospitality",
  "suite": "Suite / box",
  "flexible": "Flexible (recommend based on venue)",
};
const EVENT_OCCASION_LABELS: Record<string, string> = {
  birthday: "Birthday", anniversary: "Anniversary", "date-night": "Date night",
  "kids-treat": "Something for the kids", "bucket-list": "Bucket list",
  proposal: "Proposal", "just-because": "Just because", other: "Other",
};
const EVENT_BUDGET_LABELS: Record<string, string> = {
  "under-200": "Under $200",
  "200-500": "$200 – $500",
  "500-1500": "$500 – $1,500",
  "1500-plus": "$1,500+",
};

// ---------- BILL_PAYMENT (placeholder — no page yet, but format defensively) ----------
function formatBillPayment(d: Record<string, unknown>): DetailField[] {
  const out: DetailField[] = [];
  push(out, "Bill type", asString(d.billType));
  push(out, "Provider", asString(d.provider));
  push(out, "Account number", asString(d.accountNumber));
  push(out, "Amount", asString(d.amount));
  push(out, "Notes", asString(d.notes), { multiline: true });
  return out;
}

// ---------- fallback for unknown categories or missing schema ----------
function formatGeneric(d: Record<string, unknown>): DetailField[] {
  const out: DetailField[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (v === null || v === undefined || v === "") continue;
    const label = k.charAt(0).toUpperCase() + k.slice(1).replace(/([A-Z])/g, " $1").toLowerCase();
    if (typeof v === "object") {
      push(out, label, JSON.stringify(v));
    } else {
      push(out, label, String(v));
    }
  }
  return out;
}

// ---------- helpers ----------
function push(out: DetailField[], label: string, value: string | null, opts?: { multiline?: boolean }) {
  if (value !== null && value !== "" && value !== "null") {
    out.push({ label, value, multiline: opts?.multiline });
  }
}
function asString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number") return String(v);
  return null;
}
function numOrZero(v: unknown): number {
  return typeof v === "number" && v > 0 ? v : 0;
}
function labelize(map: Record<string, string>, key: string | null): string | null {
  if (!key) return null;
  return map[key] ?? key;
}
function formatDateOrNull(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return format(new Date(iso), "MMM d, yyyy");
  } catch {
    return iso;
  }
}

import { db, platformFeaturesTable } from "@workspace/db";

// Services an admin can switch on or off for users, with their default when
// no admin has touched the switch yet.
export const FEATURES = {
  loans: { label: "Loans", default: true },
} as const;
export type FeatureKey = keyof typeof FEATURES;

export function isFeatureKey(k: string): k is FeatureKey {
  return Object.prototype.hasOwnProperty.call(FEATURES, k);
}

// If the code goes live before migration 0010 has been run, the table is missing:
// fall back to the defaults rather than breaking the pages that ask.
async function readRows() {
  try {
    return await db.select().from(platformFeaturesTable);
  } catch (err) {
    if ((err as { code?: string; cause?: { code?: string } })?.code === "42P01" || (err as { cause?: { code?: string } })?.cause?.code === "42P01") return [];
    throw err;
  }
}

export async function allFeatures(): Promise<Record<FeatureKey, boolean>> {
  const rows = await readRows();
  const out = {} as Record<FeatureKey, boolean>;
  for (const k of Object.keys(FEATURES) as FeatureKey[]) {
    out[k] = rows.find((r) => r.key === k)?.enabled ?? FEATURES[k].default;
  }
  return out;
}

export async function featureEnabled(key: FeatureKey): Promise<boolean> {
  const row = (await readRows()).find((r) => r.key === key);
  return row?.enabled ?? FEATURES[key].default;
}

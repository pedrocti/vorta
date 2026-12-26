import { pgTable, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

// On/off switches for services admins can show or hide for users (e.g. "loans").
// No row means the service's built-in default applies.
export const platformFeaturesTable = pgTable("platform_features", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull(),
  updatedBy: text("updated_by").references(() => usersTable.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformFeature = typeof platformFeaturesTable.$inferSelect;

import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const assistantSessionsTable = pgTable(
  "assistant_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    title: text("title"),
    topic: text("topic"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("assistant_sessions_user_id_idx").on(table.userId),
    index("assistant_sessions_created_at_idx").on(table.createdAt),
  ],
);

export const insertAssistantSessionSchema = createInsertSchema(assistantSessionsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertAssistantSession = z.infer<typeof insertAssistantSessionSchema>;
export type AssistantSession = typeof assistantSessionsTable.$inferSelect;

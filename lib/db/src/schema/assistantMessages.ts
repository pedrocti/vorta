import { pgTable, text, timestamp, index, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { assistantSessionsTable } from "./assistantSessions";

export const assistantMessageRoleEnum = pgEnum("assistant_message_role", ["user", "assistant"]);

export const assistantMessagesTable = pgTable(
  "assistant_messages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull().references(() => assistantSessionsTable.id, { onDelete: "cascade" }),
    role: assistantMessageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("assistant_messages_session_id_idx").on(table.sessionId),
    index("assistant_messages_created_at_idx").on(table.createdAt),
  ],
);

export const insertAssistantMessageSchema = createInsertSchema(assistantMessagesTable).omit({
  createdAt: true,
});
export type InsertAssistantMessage = z.infer<typeof insertAssistantMessageSchema>;
export type AssistantMessage = typeof assistantMessagesTable.$inferSelect;

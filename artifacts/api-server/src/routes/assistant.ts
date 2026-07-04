import { Router } from "express";
import { db } from "@workspace/db";
import {
  assistantSessionsTable,
  assistantMessagesTable,
} from "@workspace/db";
import { eq, and, desc, asc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateId } from "../lib/id";
import {
  streamChat,
  hasApiKey,
  TOPIC_OPENERS,
  isKnownTopic,
} from "@workspace/assistant";
import type { ChatMessage } from "@workspace/assistant";

const router = Router();

const MAX_HISTORY = 40;
const TITLE_MAX_LEN = 60;

function mapSession(s: typeof assistantSessionsTable.$inferSelect) {
  return {
    id: s.id,
    title: s.title ?? null,
    topic: s.topic ?? null,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

function mapMessage(m: typeof assistantMessagesTable.$inferSelect) {
  return {
    id: m.id,
    sessionId: m.sessionId,
    role: m.role,
    content: m.content,
    createdAt: m.createdAt.toISOString(),
  };
}

// GET /api/assistant/status
router.get("/status", requireAuth, async (_req, res) => {
  if (!hasApiKey()) {
    res.json({
      available: false,
      reason: "ANTHROPIC_API_KEY is not configured. Set it in environment to enable the assistant.",
    });
    return;
  }
  res.json({ available: true, reason: null });
});

// GET /api/assistant/sessions
router.get("/sessions", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(assistantSessionsTable)
    .where(eq(assistantSessionsTable.userId, req.user!.userId))
    .orderBy(desc(assistantSessionsTable.updatedAt))
    .limit(20);
  res.json(rows.map(mapSession));
});

// POST /api/assistant/sessions
router.post("/sessions", requireAuth, async (req, res) => {
  const { topic } = (req.body ?? {}) as { topic?: string | null };
  const id = generateId("as");

  const [session] = await db
    .insert(assistantSessionsTable)
    .values({
      id,
      userId: req.user!.userId,
      title: null,
      topic: topic ?? null,
    })
    .returning();

  const messages: (typeof assistantMessagesTable.$inferSelect)[] = [];

  // If a known topic is provided, seed the conversation with its opener as an assistant message.
  if (topic && isKnownTopic(topic)) {
    const opener = TOPIC_OPENERS[topic];
    const [msg] = await db
      .insert(assistantMessagesTable)
      .values({
        id: generateId("am"),
        sessionId: id,
        role: "assistant",
        content: opener,
      })
      .returning();
    messages.push(msg);
  }

  res.status(201).json({
    ...mapSession(session),
    messages: messages.map(mapMessage),
  });
});

// GET /api/assistant/sessions/:id
router.get("/sessions/:id", requireAuth, async (req, res) => {
  const sessionId = req.params["id"] as string;
  const [session] = await db
    .select()
    .from(assistantSessionsTable)
    .where(
      and(
        eq(assistantSessionsTable.id, sessionId),
        eq(assistantSessionsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  const messages = await db
    .select()
    .from(assistantMessagesTable)
    .where(eq(assistantMessagesTable.sessionId, sessionId))
    .orderBy(asc(assistantMessagesTable.createdAt));

  res.json({
    ...mapSession(session),
    messages: messages.map(mapMessage),
  });
});

// DELETE /api/assistant/sessions/:id
router.delete("/sessions/:id", requireAuth, async (req, res) => {
  const sessionId = req.params["id"] as string;
  const [existing] = await db
    .select()
    .from(assistantSessionsTable)
    .where(
      and(
        eq(assistantSessionsTable.id, sessionId),
        eq(assistantSessionsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  await db.delete(assistantSessionsTable).where(eq(assistantSessionsTable.id, sessionId));
  res.json({ success: true, message: "Session deleted" });
});

// POST /api/assistant/sessions/:id/messages — SSE stream
router.post("/sessions/:id/messages", requireAuth, async (req, res) => {
  if (!hasApiKey()) {
    res.status(503).json({ error: "Assistant is not configured. ANTHROPIC_API_KEY is missing." });
    return;
  }

  const sessionId = req.params["id"] as string;
  const { content } = (req.body ?? {}) as { content?: string };

  if (!content || typeof content !== "string" || content.trim().length === 0) {
    res.status(400).json({ error: "content is required and must be a non-empty string" });
    return;
  }

  const [session] = await db
    .select()
    .from(assistantSessionsTable)
    .where(
      and(
        eq(assistantSessionsTable.id, sessionId),
        eq(assistantSessionsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  // Persist the user message immediately
  const userMessageId = generateId("am");
  await db.insert(assistantMessagesTable).values({
    id: userMessageId,
    sessionId,
    role: "user",
    content,
  });

  // Load history (everything in this session, oldest first) — newly-inserted user message included
  const historyRows = await db
    .select()
    .from(assistantMessagesTable)
    .where(eq(assistantMessagesTable.sessionId, sessionId))
    .orderBy(asc(assistantMessagesTable.createdAt))
    .limit(MAX_HISTORY);

  const history: ChatMessage[] = historyRows.map((m) => ({ role: m.role, content: m.content }));

  // Set up SSE response
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Track whether client disconnected so we can skip persistence
  let clientDisconnected = false;
  req.on("close", () => {
    clientDisconnected = true;
  });

  const writeFrame = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  let assistantBuffer = "";
  let stopReason: string | null = null;
  let errored = false;

  try {
    for await (const chunk of streamChat(history, req.log)) {
      if (clientDisconnected) break;
      if (chunk.type === "text") {
        assistantBuffer += chunk.delta;
        writeFrame(chunk);
      } else if (chunk.type === "done") {
        stopReason = chunk.stopReason;
        writeFrame(chunk);
      } else if (chunk.type === "error") {
        errored = true;
        writeFrame(chunk);
      }
    }
  } catch (err) {
    errored = true;
    req.log.error({ err, sessionId }, "Assistant stream crashed");
    writeFrame({ type: "error", message: "Stream failed unexpectedly" });
  }

  // Send terminal sentinel and close
  if (!clientDisconnected) {
    res.write("data: [DONE]\n\n");
    res.end();
  }

  // Persistence (skip if errored or client bailed before we got any text)
  if (!errored && assistantBuffer.length > 0) {
    try {
      await db.insert(assistantMessagesTable).values({
        id: generateId("am"),
        sessionId,
        role: "assistant",
        content: assistantBuffer,
      });

      // Auto-title if not yet set
      if (!session.title) {
        const title = content.slice(0, TITLE_MAX_LEN).trim();
        await db
          .update(assistantSessionsTable)
          .set({ title })
          .where(eq(assistantSessionsTable.id, sessionId));
      } else {
        // Touch updatedAt
        await db
          .update(assistantSessionsTable)
          .set({})
          .where(eq(assistantSessionsTable.id, sessionId));
      }
    } catch (err) {
      req.log.error({ err, sessionId }, "Failed to persist assistant reply");
    }
  }

  // Reference stopReason so tsc doesn't flag it as unused
  void stopReason;
});

export default router;

import facts from "../_shared/landmark-facts.json" with { type: "json" };
import { createDeepAgent } from "npm:deepagents@1.17.3";
import { ChatAnthropic } from "npm:@langchain/anthropic@1.6.9";
import { MemorySaver } from "npm:@langchain/langgraph-checkpoint@1.2.3";
import { z } from "npm:zod@4.4.3";

const url = Deno.env.get("SUPABASE_URL");
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const modelKey = Deno.env.get("WITHIN_ANTHROPIC_API_KEY");
const walks = "/rest/v1/within_walks";
const checkpoints = "/rest/v1/within_agent_checkpoints";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const output = z.object({
  cue: z.enum(["unchanged", "bell_farther"]),
  vignette: z.string().trim().min(12).max(140).regex(/^[^<>\r\n]+$/),
}).strict();

async function query(path: string, settings: RequestInit = {}, bearer = service) {
  const response = await fetch(url + path, {
    ...settings,
    headers: {
      apikey: service!,
      Authorization: "Bearer " + bearer,
      "Content-Type": "application/json",
      ...settings.headers,
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Supabase returned " + response.status);
  if (response.status === 204) return null;
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

class SupabaseSaver extends MemorySaver {
  private writesPending = Promise.resolve();
  constructor(private readonly sessionId: string) { super(); }

  async load() {
    const [record] = await query(checkpoints + "?session_id=eq." + this.sessionId + "&select=snapshot");
    if (!record) return;
    const snapshot = JSON.parse(JSON.stringify(record.snapshot), (_key, value) =>
      value && Array.isArray(value.bytes) ? Uint8Array.from(value.bytes) : value
    );
    this.storage = snapshot.storage;
    this.writes = snapshot.writes;
  }

  private persist() {
    this.writesPending = this.writesPending.then(() => query(checkpoints, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(
        { session_id: this.sessionId, snapshot: { storage: this.storage, writes: this.writes } },
        (_key, value) => value instanceof Uint8Array ? { bytes: Array.from(value) } : value,
      ),
    }));
    return this.writesPending;
  }

  override async put(...args: Parameters<MemorySaver["put"]>) {
    const result = await super.put(...args);
    await this.persist();
    return result;
  }

  override async putWrites(...args: Parameters<MemorySaver["putWrites"]>) {
    await super.putWrites(...args);
    await this.persist();
  }
}

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });

const guideOutput = z.object({ index: z.number().int().min(0).max(1) }).strict();

async function explain(sessionId: string, ownerId: string, id: string) {
  if (!Object.hasOwn(facts, id)) return reply({ error: "Unknown landmark" }, 400);
  const landmark = facts[id as keyof typeof facts];
  const [walk] = await query(walks + "?select=session_id&session_id=eq." + sessionId + "&owner_id=eq." + ownerId);
  if (!walk) return reply({ error: "Walk missing" }, 404);
  const [record] = await query("/rest/v1/rpc/within_visit_landmark", {
    method: "POST",
    body: JSON.stringify({ walk: sessionId, landmark: id }),
  });
  const prior: number | null = record.last_fact;
  const defaultIndex = prior === null ? 0 : 1 - prior;
  if (record.visits > 2) return reply({ index: prior ?? defaultIndex, source: "scripted" });
  let index = defaultIndex;
  let source = "scripted";
  if (modelKey) {
    try {
      const checkpointer = new SupabaseSaver(sessionId);
      await checkpointer.load();
      const agent = await createDeepAgent({
        model: new ChatAnthropic({
          apiKey: modelKey,
          model: Deno.env.get("WITHIN_ANTHROPIC_MODEL") ?? "claude-haiku-4-5-20251001",
          maxTokens: 100,
          maxRetries: 0,
        }),
        tools: [],
        responseFormat: guideOutput,
        checkpointer,
        systemPrompt: "You are a quiet city guide. Choose the most useful pre-recorded fact for the current landmark. Return only its zero-based index. On a return visit choose the fact other than the last index, if there is one. Use only the current options. Use only the structured response tool.",
      });
      const result = await agent.invoke({
        messages: [{ role: "user", content: JSON.stringify({
          landmark: landmark.name, facts: landmark.facts, lastIndex: prior,
        }) }],
      }, {
        configurable: { thread_id: sessionId + "-guide-" + id },
        recursionLimit: 7,
        signal: AbortSignal.timeout(7500),
      });
      const approved = guideOutput.safeParse(result.structuredResponse);
      if (approved.success && approved.data.index !== prior) {
        index = approved.data.index;
        source = "agent";
      }
    } catch {
      // A fixed fact and its matching audio are already available.
    }
  }
  await query("/rest/v1/within_landmark_visits?session_id=eq." + sessionId + "&landmark_id=eq." + id + "&visits=eq." + record.visits, {
    method: "PATCH",
    body: JSON.stringify({ last_fact: index }),
  });
  return reply({ index, source });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply({ error: "Sign-in required" }, 401);
  let owner;
  try {
    owner = await query("/auth/v1/user", {}, token);
  } catch {
    return reply({ error: "Sign-in required" }, 401);
  }
  if (!owner?.id || !owner.is_anonymous) return reply({ error: "Guest required" }, 403);
  const body = await request.json().catch(() => null);
  const parsed = z.uuid().safeParse(body?.session_id);
  if (!parsed.success) return reply({ error: "Invalid session" }, 400);
  const sessionId = parsed.data;
  if (typeof body.landmark_id === "string") {
    try {
      return await explain(sessionId, owner.id, body.landmark_id);
    } catch {
      return reply({ source: "scripted" });
    }
  }
  const rowPath = walks + "?session_id=eq." + sessionId + "&owner_id=eq." + owner.id;
  const storyColumns = "cue,vignette,source";
  const fallback = { source: "scripted" };
  try {
    const [saved] = await query(rowPath + "&depth=eq.1&select=" + storyColumns);
    if (!saved) return reply({ error: "Crossing required" }, 404);
    if (saved.source === "agent" || !modelKey) return reply(saved);

    // Claim the crossing once. Only the authenticated owner's saved row can wake the model.
    const [encounters] = await query(rowPath + "&depth=eq.1&agent_started=eq.false&select=encountered,paused,returned", {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ agent_started: true }),
    });
    if (!encounters) return reply(saved);

    const checkpointer = new SupabaseSaver(sessionId);
    await checkpointer.load();
    const agent = await createDeepAgent({
      model: new ChatAnthropic({
        apiKey: modelKey,
        model: Deno.env.get("WITHIN_ANTHROPIC_MODEL") ?? "claude-haiku-4-5-20251001",
        maxTokens: 256,
        maxRetries: 0,
      }),
      tools: [],
      responseFormat: output,
      checkpointer,
      systemPrompt: [
        "Write one quiet environmental sentence for a pixel-art walk. Use the structured response immediately.",
        "Use only these landmarks: Toronto's CN Tower, wet pavement, streetcar rails, a lamp, a bell, the same block at a smaller scale.",
        "On the second block the near lamp has gone dark. If returned is true, the bell answers from farther away. Otherwise the bell stays by the dark lamp.",
        "Choose bell_farther exactly when returned is true, and unchanged otherwise. Express only one detail in the sentence.",
        "Do not address the player, invent landmarks or infer anything about the traveler. Do not call any tool except the structured response.",
      ].join(" "),
    });
    const result = await agent.invoke({
      messages: [{ role: "user", content: JSON.stringify(encounters) }],
    }, {
      configurable: { thread_id: sessionId },
      recursionLimit: 8,
      signal: AbortSignal.timeout(12000),
    });
    const story = output.safeParse(result.structuredResponse);
    const approvedCue = encounters.returned ? "bell_farther" : "unchanged";
    if (!story.success || story.data.cue !== approvedCue) return reply(saved);
    const [approved] = await query(rowPath + "&select=" + storyColumns, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ ...story.data, source: "agent" }),
    });
    return reply(approved ?? fallback);
  } catch (error) {
    console.warn("Story fallback:", error instanceof Error ? error.name : "UnknownError");
    return reply(fallback);
  }
});

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  NS_BODY_MAX_CHARS,
  NS_SHORT_SUMMARY_MAX_CHARS,
  NS_SUMMARY_MAX_CHARS,
  NS_TITLE_MAX_CHARS,
  nsAreaSchema,
  nsCompanySchema,
  nsPlatformSchema,
  nsStatusSchema,
  nsTypeSchema,
  type NsPlatform,
} from "@/lib/ns/constants";
import { checkNsContent } from "@/lib/ns/content-guard";
import {
  NsError,
  findSimilarEntries,
  getAreaBrief,
  getEntry,
  getEntryHistory,
  insertEntry,
  listEntries,
  markSuperseded,
  searchEntries,
  similarHint,
  updateEntryLocked,
  validateEntryPatch,
  type NsEntryRow,
  type NsSource,
} from "@/lib/ns/entries";
import { getMcpActor } from "../utils/actor-context";
import { mcpErrorResult, mcpJsonResult } from "../utils/tool-result";
import { mcpWriteTool } from "../utils/write-tool";

/**
 * PACT NS (Nerve System) MCP tools: shared knowledge for Claude, Grok, Cursor
 * and people. Read before work (get_area_brief), write after (log_learning,
 * log_decision, add_source), ask Axel instead of guessing (ask_axel).
 */

const title = z.string().trim().min(3).max(NS_TITLE_MAX_CHARS);
const shortSummary = z
  .string()
  .trim()
  .max(NS_SHORT_SUMMARY_MAX_CHARS)
  .describe("En till två meningar. Visas i listor och sammanfattningar.");
const body = z.string().max(NS_BODY_MAX_CHARS).describe("Markdown. Inga personuppgifter eller hemligheter.");
const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

const sourceFields = {
  source_agent: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .optional()
    .describe(
      "Vem som skriver: ditt namn i ops_agents (t.ex. Pierre, Oscar), eller claude/cursor. Krävs med den delade Grok-nyckeln. Ignoreras med en personlig agentnyckel.",
    ),
  source_platform: nsPlatformSchema
    .optional()
    .describe("grok, claude, cursor, manuell. Ignoreras med agentnyckel (nyckelns plattform gäller)."),
};

const linkFields = {
  goal_id: uuid.optional(),
  objective_id: uuid.optional(),
  project_id: uuid.optional(),
  task_id: uuid.optional(),
};

const commonEntryFields = {
  area: nsAreaSchema,
  company: nsCompanySchema.optional().describe("pact (default), dirtywine eller both"),
  title,
  summary: shortSummary,
  body: body.optional(),
  source_link: z.string().trim().max(500).optional().describe("PR, chatt, mejl-id, GSC-fråga, dokument."),
  source_ref: z
    .string()
    .trim()
    .max(200)
    .optional()
    .describe("Maskinreferens, t.ex. ops_approval_queue:<uuid>, ops_agent_log:<uuid>, pr:403."),
  external_id: z
    .string()
    .trim()
    .max(120)
    .optional()
    .describe("Stabilt id vid import (t.ex. grok-seo-01). Gör importen idempotent."),
  review_by: isoDate.optional().describe("Datum då posten ska omprövas."),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  ...sourceFields,
  ...linkFields,
};

/**
 * Resolve the author.
 * - Per-agent key: always the key's registered name (params are ignored).
 * - Shared platform key (e.g. one key for all Grok bots): the caller names the
 *   agent; only names registered in ops_agents are accepted, and the platform
 *   is the key's. A Grok bot cannot write as Axel or Claude.
 * - API key / OAuth (Claude, Cursor): the caller states agent and platform.
 */
export async function resolveNsSource(
  sb: SupabaseClient,
  params: { source_agent?: string; source_platform?: NsPlatform },
): Promise<NsSource> {
  const actor = getMcpActor();
  if (actor?.agentName) {
    const parsed = nsPlatformSchema.safeParse(actor.agentPlatform);
    const platform: NsPlatform = parsed.success ? parsed.data : "manuell";
    if (!actor.sharedKey) {
      return { source_agent: actor.agentName, source_platform: platform };
    }
    const claimed = params.source_agent?.trim();
    if (!claimed) {
      throw new NsError(
        `Den här nyckeln delas av flera agenter (${actor.agentName}). Ange source_agent med ditt namn i ops_agents.`,
      );
    }
    const { data, error } = await sb
      .from("ops_agents")
      .select("name")
      .ilike("name", claimed)
      .limit(1)
      .maybeSingle();
    if (error) throw new NsError(error.message);
    if (!data?.name) {
      throw new NsError(
        `"${claimed}" finns inte i ops_agents. Med en delad nyckel går det bara att skriva som en registrerad agent.`,
      );
    }
    const name = String(data.name);
    actor.label = `agent:${actor.agentName}/${name}`;
    return { source_agent: name, source_platform: platform };
  }
  if (!params.source_agent || !params.source_platform) {
    throw new NsError(
      "Ange source_agent och source_platform (eller använd en agentnyckel).",
    );
  }
  return { source_agent: params.source_agent, source_platform: params.source_platform };
}

function changedBy(src: NsSource): string {
  return `${src.source_platform}:${src.source_agent}`;
}

function toolError(e: unknown, tool: string) {
  return mcpErrorResult(e instanceof Error ? e.message : String(e), tool);
}

async function insertQuestion(
  sb: SupabaseClient,
  q: {
    agent: string;
    kind: "mejl" | "pengar" | "avtal" | "beslut" | "övrigt";
    question: string;
    answer_type: "ja_nej" | "val" | "belopp" | "datum" | "text" | "godkänn_utkast";
    options?: Array<{ label: string; consequence: string }>;
    recommendation: string;
    context: string;
    link?: string;
    deadline?: string;
    task_id?: string;
    company?: "pact" | "dirtywine";
    project_id?: string;
    ns_entry_ids?: string[];
  },
) {
  const res = checkNsContent({
    question: q.question,
    recommendation: q.recommendation,
    context: q.context,
  });
  if (!res.ok) throw new NsError(res.message);
  if (q.answer_type === "val" && (!q.options || q.options.length < 2)) {
    throw new NsError("answer_type val kräver minst två options med label och consequence.");
  }
  const { data, error } = await sb
    .from("ops_approval_queue")
    .insert({
      agent: q.agent,
      kind: q.kind,
      title: q.question.slice(0, 300),
      question: q.question,
      answer_type: q.answer_type,
      options: q.options ?? null,
      recommendation: q.recommendation,
      context: q.context,
      link: q.link ?? null,
      deadline: q.deadline ?? null,
      task_id: q.task_id ?? null,
      company: q.company ?? null,
      project_id: q.project_id ?? null,
      ns_entry_ids: q.ns_entry_ids ?? null,
      status: "väntar",
    })
    .select("id, question, status, created_at")
    .single();
  if (error) throw new NsError(error.message);
  return data;
}

/** Return the new entry plus any similar active entries, so the writer can merge or flag. */
async function withSimilar<T extends Record<string, unknown>>(
  sb: SupabaseClient,
  created: NsEntryRow,
  extra: T,
) {
  const similar = await findSimilarEntries(sb, {
    title: created.title,
    area: created.area ?? null,
    excludeId: created.id,
  });
  return { entry: created, ...extra, ...similarHint(similar) };
}

function questionCompany(company?: string): "pact" | "dirtywine" | undefined {
  return company === "pact" || company === "dirtywine" ? company : undefined;
}

export function registerNsTools(server: McpServer, sb: SupabaseClient) {
  // ── Read ─────────────────────────────────────────────────────────────────

  server.registerTool(
    "get_area_brief",
    {
      description:
        "PACT NS: läs FÖRE arbete. Områdets sammanfattning (högst en sida), gällande regler, senaste beslut, konflikter och antal öppna förslag. Anropa för varje område arbetet rör (t.ex. en menyändring rör ux, seo och teknik).",
      inputSchema: {
        area: nsAreaSchema,
        company: nsCompanySchema.optional().describe("Default pact. both = båda bolagen."),
      },
    },
    async ({ area, company }) => {
      try {
        const brief = await getAreaBrief(sb, area, company ?? "pact");
        return mcpJsonResult(brief, { tool: "get_area_brief" });
      } catch (e) {
        return toolError(e, "get_area_brief");
      }
    },
  );

  server.registerTool(
    "search_knowledge",
    {
      description:
        "PACT NS: sök i beslut, regler, lärdomar, underlag och playbooks (svensk fritext, faller tillbaka på delsträng för id:n och URL:er). Visar inte ersatta/avvisade poster om inte include_inactive.",
      inputSchema: {
        query: z.string().trim().min(2).max(200),
        area: nsAreaSchema.optional(),
        type: nsTypeSchema.optional(),
        company: nsCompanySchema.optional(),
        include_inactive: z.boolean().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      },
    },
    async ({ query, area, type, company, include_inactive, limit }) => {
      try {
        const res = await searchEntries(sb, {
          query,
          area,
          type,
          company,
          include_inactive,
          limit: limit ?? 20,
        });
        return mcpJsonResult(res, {
          tool: "search_knowledge",
          rowCount: res.entries.length,
        });
      } catch (e) {
        return toolError(e, "search_knowledge");
      }
    },
  );

  server.registerTool(
    "get_entry",
    {
      description: "PACT NS: en post med full text, källa och (valfritt) versionshistorik.",
      inputSchema: {
        id: uuid.optional(),
        external_id: z.string().optional(),
        include_history: z.boolean().optional(),
      },
    },
    async ({ id, external_id, include_history }) => {
      try {
        const entry = await getEntry(sb, { id, external_id });
        if (!entry) return mcpErrorResult("Posten finns inte.", "get_entry");
        const history = include_history ? await getEntryHistory(sb, entry.id) : undefined;
        return mcpJsonResult({ entry, history }, { tool: "get_entry", rowCount: 1 });
      } catch (e) {
        return toolError(e, "get_entry");
      }
    },
  );

  server.registerTool(
    "list_entries",
    {
      description:
        "PACT NS: lista poster med filter. Utan status visas allt utom ersatt/avvisad. review_due = poster vars review_by har passerat.",
      inputSchema: {
        area: nsAreaSchema.optional(),
        type: nsTypeSchema.optional(),
        status: nsStatusSchema.optional(),
        company: nsCompanySchema.optional(),
        source_agent: z.string().optional(),
        confirmed: z.boolean().optional().describe("true = bara poster Axel bekräftat."),
        review_due: z.boolean().optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
      },
    },
    async (p) => {
      try {
        const res = await listEntries(sb, {
          ...p,
          limit: p.limit ?? 50,
          offset: p.offset ?? 0,
        });
        return mcpJsonResult(res, { tool: "list_entries", rowCount: res.entries.length });
      } catch (e) {
        return toolError(e, "list_entries");
      }
    },
  );

  // ── Write ────────────────────────────────────────────────────────────────

  server.registerTool(
    "log_learning",
    {
      description:
        "PACT NS: logga en lärdom EFTER arbete: vad som hände, vad vi lärde oss, vad vi gör annorlunda. Lärdomar kan stå bredvid varandra och blir aldrig konflikter.",
      inputSchema: {
        ...commonEntryFields,
        status: z.enum(["gällande", "öppen"]).optional().describe("Default gällande."),
      },
    },
    async (p) =>
      mcpWriteTool(sb, "log_learning", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        const created = await insertEntry(sb, {
          ...p,
          ...src,
          type: "lärdom",
          status: p.status ?? "gällande",
        });
        return withSimilar(sb, created, {});
      }),
  );

  server.registerTool(
    "add_source",
    {
      description:
        "PACT NS: spara underlag (data, analys, jämförelse, offert) eller en playbook (hur något görs steg för steg). Ange alltid källa.",
      inputSchema: {
        ...commonEntryFields,
        kind: z.enum(["underlag", "playbook"]).optional().describe("Default underlag."),
        status: z.enum(["gällande", "öppen"]).optional().describe("Default gällande."),
      },
    },
    async (p) =>
      mcpWriteTool(sb, "add_source", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        const { kind, ...rest } = p;
        const created = await insertEntry(sb, {
          ...rest,
          ...src,
          type: kind ?? "underlag",
          status: p.status ?? "gällande",
        });
        return withSimilar(sb, created, {});
      }),
  );

  server.registerTool(
    "log_decision",
    {
      description:
        "PACT NS: logga ett beslut som AXEL har fattat (eller delegerat), med källa där hans ord finns (source_link eller source_ref). Fatta aldrig egna beslut i Axels namn. Med supersedes_id ersätts ett äldre beslut; är det äldre bekräftat av Axel blir det i stället en konflikt i Fråga Axel. Bekräftelse sätts aldrig härifrån.",
      inputSchema: {
        ...commonEntryFields,
        decided_at: isoDate.optional(),
        supersedes_id: uuid.optional(),
        recommendation: z
          .string()
          .trim()
          .max(1000)
          .optional()
          .describe("Krävs om supersedes_id pekar på ett bekräftat beslut (blir frågan till Axel)."),
      },
    },
    async (p) =>
      mcpWriteTool(sb, "log_decision", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        if (!p.source_link && !p.source_ref) {
          throw new NsError(
            "Ett beslut kräver source_link eller source_ref som pekar på Axels egna ord.",
          );
        }
        const { recommendation, ...entryFields } = p;

        let old: NsEntryRow | null = null;
        if (p.supersedes_id) {
          old = await getEntry(sb, { id: p.supersedes_id });
          if (!old) throw new NsError("supersedes_id finns inte.");
          if (old.type !== "beslut") throw new NsError("Ett beslut kan bara ersätta ett beslut.");
          if (old.status === "ersatt" || old.status === "avvisad") {
            throw new NsError(`Beslutet som ska ersättas är redan ${old.status}.`);
          }
        }

        if (old?.confirmed_by_axel) {
          if (!recommendation) {
            throw new NsError(
              "Det äldre beslutet är bekräftat av Axel. Ange recommendation så att frågan kan gå till Fråga Axel.",
            );
          }
          const created = await insertEntry(sb, {
            ...entryFields,
            ...src,
            type: "beslut",
            status: "konflikt",
          });
          const question = await insertQuestion(sb, {
            agent: src.source_agent,
            kind: "beslut",
            question: `Ska "${created.title}" ersätta ditt tidigare beslut "${old.title}"?`,
            answer_type: "ja_nej",
            recommendation,
            context: `Nytt: ${created.summary ?? created.title}. Tidigare (bekräftat): ${old.summary ?? old.title}. Källa: ${p.source_link ?? p.source_ref}.`,
            company: questionCompany(created.company),
            ns_entry_ids: [old.id, created.id],
            task_id: p.task_id,
            project_id: p.project_id,
          });
          return { entry: created, conflict_question: question };
        }

        const created = await insertEntry(sb, {
          ...entryFields,
          ...src,
          type: "beslut",
          status: "gällande",
        });
        const superseded = old
          ? await markSuperseded(sb, old, created.id, changedBy(src))
          : undefined;
        return withSimilar(sb, created, { superseded });
      }),
  );

  server.registerTool(
    "propose_rule",
    {
      description:
        "PACT NS: föreslå en regel (något som alltid ska gälla). Regeln sparas som öppen och en fråga läggs i Fråga Axel. När Axel godkänner blir den gällande och bekräftad automatiskt; med supersedes_id ersätts då den gamla regeln.",
      inputSchema: {
        ...commonEntryFields,
        supersedes_id: uuid.optional(),
        recommendation: z.string().trim().min(10).max(1000).describe("Varför regeln behövs."),
        deadline: isoDate.optional(),
      },
    },
    async (p) =>
      mcpWriteTool(sb, "propose_rule", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        const { recommendation, deadline, ...entryFields } = p;
        let old: NsEntryRow | null = null;
        if (p.supersedes_id) {
          old = await getEntry(sb, { id: p.supersedes_id });
          if (!old || old.type !== "regel") throw new NsError("supersedes_id måste vara en regel.");
        }
        const created = await insertEntry(sb, {
          ...entryFields,
          ...src,
          type: "regel",
          status: "öppen",
        });
        const question = await insertQuestion(sb, {
          agent: src.source_agent,
          kind: "beslut",
          question: old
            ? `Ska regeln "${created.title}" ersätta "${old.title}" inom ${created.area}?`
            : `Ska regeln "${created.title}" gälla inom ${created.area}?`,
          answer_type: "ja_nej",
          recommendation,
          context: created.summary ?? created.title,
          deadline,
          company: questionCompany(created.company),
          ns_entry_ids: [created.id],
          task_id: p.task_id,
          project_id: p.project_id,
        });
        return withSimilar(sb, created, { question });
      }),
  );

  server.registerTool(
    "update_entry",
    {
      description:
        "PACT NS: ändra en post med låsning: skicka expected_version från din senaste läsning. Bekräftade poster behåller sin innebörd (bara area, taggar, review_by och kopplingar kan ändras, plus att ett bekräftat förslag från kön arkiveras med area och status gällande). Regler blir gällande bara via Fråga Axel.",
      inputSchema: {
        id: uuid,
        expected_version: z.number().int().min(1),
        change_note: z.string().trim().min(3).max(300),
        title: title.optional(),
        summary: shortSummary.optional(),
        body: body.optional(),
        area: nsAreaSchema.optional(),
        company: nsCompanySchema.optional(),
        status: nsStatusSchema.optional(),
        tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
        review_by: isoDate.optional(),
        source_link: z.string().trim().max(500).optional(),
        ...sourceFields,
        ...linkFields,
      },
    },
    async (p) => {
      let before: NsEntryRow | null = null;
      return mcpWriteTool(
        sb,
        "update_entry",
        p as Record<string, unknown>,
        async () => {
          const src = await resolveNsSource(sb, p);
          const current = before ?? (await getEntry(sb, { id: p.id }));
          if (!current) throw new NsError("Posten finns inte.");
          const patch = {
            title: p.title,
            summary: p.summary,
            body: p.body,
            area: p.area,
            company: p.company,
            status: p.status,
            tags: p.tags,
            review_by: p.review_by,
            source_link: p.source_link,
            goal_id: p.goal_id,
            objective_id: p.objective_id,
            project_id: p.project_id,
            task_id: p.task_id,
          };
          const dbPatch = validateEntryPatch(current, patch);
          return updateEntryLocked(
            sb,
            current,
            p.expected_version,
            dbPatch,
            changedBy(src),
            p.change_note,
          );
        },
        {
          loadBefore: async () => {
            before = await getEntry(sb, { id: p.id });
            return before;
          },
        },
      );
    },
  );

  server.registerTool(
    "flag_conflict",
    {
      description:
        "PACT NS: två eller fler regler/beslut säger emot varandra. Lägger en fråga i Fråga Axel med posterna och din rekommendation. Lärdomar och underlag blir aldrig konflikter. Posterna ändras inte; områdets ägare uppdaterar efter Axels svar.",
      inputSchema: {
        entry_ids: z.array(uuid).min(2).max(6),
        question: z.string().trim().min(10).max(300).describe("Exakt fråga till Axel, en mening."),
        recommendation: z.string().trim().min(10).max(1000),
        context: z.string().trim().min(10).max(1500),
        deadline: isoDate.optional(),
        ...sourceFields,
      },
    },
    async (p) =>
      mcpWriteTool(sb, "flag_conflict", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        const entries = await Promise.all(p.entry_ids.map((id) => getEntry(sb, { id })));
        const company = entries.find((e) => e)?.company;
        for (const [i, e] of entries.entries()) {
          if (!e) throw new NsError(`Posten ${p.entry_ids[i]} finns inte.`);
          if (e.type !== "regel" && e.type !== "beslut") {
            throw new NsError(
              `"${e.title}" är ${e.type}. Bara regler och beslut kan bli konflikter.`,
            );
          }
        }
        return insertQuestion(sb, {
          agent: src.source_agent,
          kind: "beslut",
          question: p.question,
          answer_type: "text",
          recommendation: p.recommendation,
          context: p.context,
          deadline: p.deadline,
          company: questionCompany(company),
          ns_entry_ids: p.entry_ids,
        });
      }),
  );

  server.registerTool(
    "set_area_brief",
    {
      description: `PACT NS: skriv om områdets sammanfattning (högst en sida, ${NS_SUMMARY_MAX_CHARS} tecken). Den läses av alla före arbete, så den ska bara säga det som gäller nu och peka på regler och beslut. Föregående version arkiveras.`,
      inputSchema: {
        area: nsAreaSchema,
        company: nsCompanySchema.optional(),
        body: z.string().trim().min(50).max(NS_SUMMARY_MAX_CHARS),
        summary: shortSummary.optional(),
        change_note: z.string().trim().min(3).max(300),
        ...sourceFields,
      },
    },
    async (p) =>
      mcpWriteTool(sb, "set_area_brief", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        const company = p.company ?? "pact";
        const { data: existing, error } = await sb
          .from("ns_entries")
          .select("id")
          .eq("area", p.area)
          .eq("company", company)
          .eq("type", "sammanfattning")
          .eq("status", "gällande")
          .maybeSingle();
        if (error) throw new NsError(error.message);

        let superseded: NsEntryRow | undefined;
        if (existing) {
          const old = await getEntry(sb, { id: String(existing.id) });
          if (old) superseded = await updateEntryLocked(
            sb,
            old,
            old.version,
            { status: "ersatt" },
            changedBy(src),
            p.change_note,
          );
        }
        const created = await insertEntry(sb, {
          ...src,
          type: "sammanfattning",
          area: p.area,
          company,
          status: "gällande",
          title: `Sammanfattning: ${p.area}`,
          summary: p.summary ?? null,
          body: p.body,
          supersedes_id: superseded?.id ?? null,
        });
        return { entry: created, superseded_id: superseded?.id };
      }),
  );

  server.registerTool(
    "ask_axel",
    {
      description:
        "Fråga Axel: lägg EN fråga i ops_approval_queue (mejl att godkänna, pengar, avtal, beslut). Frågan visas på PACT-tavlan. Ingen bot skickar något externt, betalar eller fattar affärsbeslut utan svar här.",
      inputSchema: {
        question: z.string().trim().min(10).max(300).describe("Exakt fråga, en mening, på svenska."),
        answer_type: z.enum(["ja_nej", "val", "belopp", "datum", "text", "godkänn_utkast"]),
        options: z
          .array(z.object({ label: z.string().min(1).max(120), consequence: z.string().min(1).max(300) }))
          .max(6)
          .optional()
          .describe("Krävs för answer_type val."),
        recommendation: z.string().trim().min(5).max(1000).describe("Din rekommendation och varför."),
        context: z.string().trim().min(10).max(1500).describe("2–3 meningar bakgrund. Saknas fakta, säg det."),
        kind: z.enum(["mejl", "pengar", "avtal", "beslut", "övrigt"]),
        link: z.string().trim().max(500).optional(),
        deadline: isoDate.optional(),
        task_id: uuid.optional(),
        project_id: uuid.optional(),
        company: z.enum(["pact", "dirtywine"]).optional(),
        ...sourceFields,
      },
    },
    async (p) =>
      mcpWriteTool(sb, "ask_axel", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        return insertQuestion(sb, { ...p, agent: src.source_agent });
      }),
  );

  server.registerTool(
    "log_agent_action",
    {
      description:
        "Logga vad du gjort i ops_agent_log (arbetsloggen på Drift). Kort: vad, resultat, länk. Ingen kunddata.",
      inputSchema: {
        action: z.string().trim().min(3).max(200),
        detail: z.string().trim().max(2000).optional(),
        link: z.string().trim().max(500).optional(),
        task_id: uuid.optional(),
        project_id: uuid.optional(),
        company: z.enum(["pact", "dirtywine"]).optional(),
        ...sourceFields,
      },
    },
    async (p) =>
      mcpWriteTool(sb, "log_agent_action", p as Record<string, unknown>, async () => {
        const src = await resolveNsSource(sb, p);
        const res = checkNsContent({ action: p.action, detail: p.detail });
        if (!res.ok) throw new NsError(res.message);
        const { data, error } = await sb
          .from("ops_agent_log")
          .insert({
            agent: src.source_agent,
            action: p.action,
            detail: p.detail ?? null,
            link: p.link ?? null,
            task_id: p.task_id ?? null,
            project_id: p.project_id ?? null,
            company: p.company ?? null,
          })
          .select("id, created_at")
          .single();
        if (error) throw new NsError(error.message);
        return data;
      }),
  );
}

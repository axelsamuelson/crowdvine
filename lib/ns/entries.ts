import type { SupabaseClient } from "@supabase/supabase-js";
import {
  NS_ENTRY_DETAIL_SELECT,
  NS_ENTRY_LIST_SELECT,
  NS_FIELDS_EDITABLE_WHEN_CONFIRMED,
  NS_SUMMARY_MAX_CHARS,
  type NsArea,
  type NsCompany,
  type NsEntryType,
  type NsPlatform,
  type NsStatus,
} from "./constants";
import { checkNsContent } from "./content-guard";

/**
 * PACT NS data access. All writes keep a version history and use optimistic
 * locking on `version`. Nothing is deleted: entries are marked ersatt/avvisad.
 *
 * Trust rules (see docs in AGENTS.md):
 * - confirmed_by_axel is never set here. It comes from Axel's answer in
 *   ops_approval_queue (DB trigger) or, later, the admin UI.
 * - A rule only becomes gällande through Fråga Axel (propose_rule).
 * - An entry Axel confirmed keeps its meaning: change it by superseding.
 */

export type NsSource = {
  source_agent: string;
  source_platform: NsPlatform;
};

export type NsEntryRow = {
  id: string;
  type: NsEntryType;
  area: NsArea | null;
  company: NsCompany;
  status: NsStatus;
  title: string;
  summary: string | null;
  body: string | null;
  source_agent: string;
  source_platform: NsPlatform;
  source_link: string | null;
  source_ref: string | null;
  external_id: string | null;
  confirmed_by_axel: boolean;
  confirmed_at: string | null;
  decided_at: string | null;
  review_by: string | null;
  supersedes_id: string | null;
  goal_id: string | null;
  objective_id: string | null;
  project_id: string | null;
  task_id: string | null;
  tags: string[];
  version: number;
  created_at: string;
  updated_at: string;
};

export type NsLinks = {
  goal_id?: string;
  objective_id?: string;
  project_id?: string;
  task_id?: string;
};

export type NewNsEntry = NsSource &
  NsLinks & {
    type: NsEntryType;
    area: NsArea | null;
    company?: NsCompany;
    status: NsStatus;
    title: string;
    summary?: string | null;
    body?: string | null;
    source_link?: string | null;
    source_ref?: string | null;
    external_id?: string | null;
    decided_at?: string | null;
    review_by?: string | null;
    supersedes_id?: string | null;
    tags?: string[];
  };

export class NsError extends Error {}

function guard(fields: Record<string, string | null | undefined>): void {
  const res = checkNsContent(fields);
  if (!res.ok) throw new NsError(res.message);
}

export async function getEntry(
  sb: SupabaseClient,
  idOrExternal: { id?: string; external_id?: string },
): Promise<NsEntryRow | null> {
  let q = sb.from("ns_entries").select(NS_ENTRY_DETAIL_SELECT);
  if (idOrExternal.id) q = q.eq("id", idOrExternal.id);
  else if (idOrExternal.external_id) q = q.eq("external_id", idOrExternal.external_id);
  else throw new NsError("Ange id eller external_id.");
  const { data, error } = await q.maybeSingle();
  if (error) throw new NsError(error.message);
  return (data as NsEntryRow | null) ?? null;
}

async function requireEntry(sb: SupabaseClient, id: string): Promise<NsEntryRow> {
  const row = await getEntry(sb, { id });
  if (!row) throw new NsError(`Posten ${id} finns inte.`);
  return row;
}

export async function getEntryHistory(sb: SupabaseClient, entryId: string) {
  const { data, error } = await sb
    .from("ns_entry_versions")
    .select("version, changed_by, change_note, created_at, snapshot")
    .eq("entry_id", entryId)
    .order("version", { ascending: false })
    .limit(50);
  if (error) throw new NsError(error.message);
  return data ?? [];
}

export async function insertEntry(
  sb: SupabaseClient,
  entry: NewNsEntry,
): Promise<NsEntryRow> {
  guard({ title: entry.title, summary: entry.summary, body: entry.body });
  if (entry.type === "sammanfattning" && (entry.body?.length ?? 0) > NS_SUMMARY_MAX_CHARS) {
    throw new NsError(
      `Sammanfattningen är för lång (${entry.body?.length} tecken). Håll den till en sida, högst ${NS_SUMMARY_MAX_CHARS} tecken.`,
    );
  }
  const row = {
    type: entry.type,
    area: entry.area,
    company: entry.company ?? "pact",
    status: entry.status,
    title: entry.title,
    summary: entry.summary ?? null,
    body: entry.body ?? null,
    source_agent: entry.source_agent,
    source_platform: entry.source_platform,
    source_link: entry.source_link ?? null,
    source_ref: entry.source_ref ?? null,
    external_id: entry.external_id ?? null,
    decided_at: entry.decided_at ?? null,
    review_by: entry.review_by ?? null,
    supersedes_id: entry.supersedes_id ?? null,
    goal_id: entry.goal_id ?? null,
    objective_id: entry.objective_id ?? null,
    project_id: entry.project_id ?? null,
    task_id: entry.task_id ?? null,
    tags: entry.tags ?? [],
  };
  const { data, error } = await sb
    .from("ns_entries")
    .insert(row)
    .select(NS_ENTRY_DETAIL_SELECT)
    .single();
  if (error) {
    if (error.code === "23505" && entry.external_id) {
      throw new NsError(
        `En post med external_id ${entry.external_id} finns redan. Använd update_entry.`,
      );
    }
    throw new NsError(error.message);
  }
  return data as NsEntryRow;
}

async function snapshot(
  sb: SupabaseClient,
  row: NsEntryRow,
  changedBy: string,
  note: string,
): Promise<void> {
  const { error } = await sb.from("ns_entry_versions").upsert(
    {
      entry_id: row.id,
      version: row.version,
      snapshot: row,
      changed_by: changedBy,
      change_note: note,
    },
    { onConflict: "entry_id,version", ignoreDuplicates: true },
  );
  if (error) throw new NsError(error.message);
}

/**
 * Update with optimistic locking. Saves the current version to history first.
 * Throws when the row changed since `expectedVersion` was read.
 */
export async function updateEntryLocked(
  sb: SupabaseClient,
  current: NsEntryRow,
  expectedVersion: number,
  patch: Partial<Omit<NsEntryRow, "id" | "version" | "created_at" | "updated_at">>,
  changedBy: string,
  note: string,
): Promise<NsEntryRow> {
  if (current.version !== expectedVersion) {
    throw new NsError(
      `Versionskonflikt: posten är version ${current.version}, du utgick från ${expectedVersion}. Läs om posten och försök igen.`,
    );
  }
  await snapshot(sb, current, changedBy, note);
  const { data, error } = await sb
    .from("ns_entries")
    .update({ ...patch, version: expectedVersion + 1 })
    .eq("id", current.id)
    .eq("version", expectedVersion)
    .select(NS_ENTRY_DETAIL_SELECT)
    .maybeSingle();
  if (error) throw new NsError(error.message);
  if (!data) {
    const latest = await requireEntry(sb, current.id);
    throw new NsError(
      `Versionskonflikt: posten ändrades samtidigt och är nu version ${latest.version}. Läs om posten och försök igen.`,
    );
  }
  return data as NsEntryRow;
}

export type EntryPatch = {
  title?: string;
  summary?: string | null;
  body?: string | null;
  area?: NsArea;
  company?: NsCompany;
  status?: NsStatus;
  tags?: string[];
  review_by?: string | null;
  source_link?: string | null;
} & NsLinks;

/**
 * Validates a caller's patch against the trust rules and returns the DB patch.
 * Pure function so the rules are unit-testable.
 */
export function validateEntryPatch(
  current: NsEntryRow,
  patch: EntryPatch,
): Partial<NsEntryRow> {
  const keys = Object.keys(patch).filter(
    (k) => (patch as Record<string, unknown>)[k] !== undefined,
  );
  if (keys.length === 0) throw new NsError("Inget att ändra.");

  if (current.status === "ersatt" || current.status === "avvisad") {
    throw new NsError(
      `Posten är ${current.status} och kan inte ändras. Skapa en ny post.`,
    );
  }

  if (current.confirmed_by_axel) {
    // Filing a confirmed proposal from the queue: set area and make it gällande.
    const filing =
      current.status === "öppen" &&
      patch.status === "gällande" &&
      (patch.area ?? current.area) !== null;
    const blocked = keys.filter(
      (k) =>
        !NS_FIELDS_EDITABLE_WHEN_CONFIRMED.has(k) &&
        !(filing && k === "status"),
    );
    if (blocked.length > 0) {
      throw new NsError(
        `Posten är bekräftad av Axel. Fälten ${blocked.join(", ")} kan inte ändras; skapa en ny post med supersedes_id så att ändringen går via Fråga Axel.`,
      );
    }
  }

  if (patch.status !== undefined && patch.status !== current.status) {
    const to = patch.status;
    if (to === "konflikt") {
      throw new NsError("Använd flag_conflict för konflikter.");
    }
    if (to === "ersatt") {
      throw new NsError("En post blir ersatt när en ny post anger supersedes_id.");
    }
    if (to === "gällande" && current.type === "regel") {
      throw new NsError(
        "En regel blir gällande först när Axel godkänt den i Fråga Axel (propose_rule).",
      );
    }
    if (to === "gällande" && current.type === "sammanfattning") {
      throw new NsError("Använd set_area_brief för områdessammanfattningar.");
    }
    if (to === "gällande" && (patch.area ?? current.area) === null) {
      throw new NsError("Ange area innan posten blir gällande.");
    }
    if (to === "avvisad" && current.status !== "öppen") {
      throw new NsError("Bara öppna förslag kan avvisas.");
    }
  }

  if (
    current.type === "sammanfattning" &&
    patch.body !== undefined &&
    (patch.body?.length ?? 0) > NS_SUMMARY_MAX_CHARS
  ) {
    throw new NsError(
      `Sammanfattningen är för lång. Håll den till en sida, högst ${NS_SUMMARY_MAX_CHARS} tecken.`,
    );
  }

  guard({ title: patch.title, summary: patch.summary, body: patch.body });

  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = (patch as Record<string, unknown>)[k];
  return out as Partial<NsEntryRow>;
}

/** Marks `oldId` as replaced by a new entry. Keeps history. */
export async function markSuperseded(
  sb: SupabaseClient,
  old: NsEntryRow,
  newId: string,
  changedBy: string,
): Promise<NsEntryRow> {
  return updateEntryLocked(
    sb,
    old,
    old.version,
    { status: "ersatt" },
    changedBy,
    `Ersatt av ${newId}`,
  );
}

export type ListFilters = {
  area?: NsArea;
  type?: NsEntryType;
  status?: NsStatus;
  company?: NsCompany;
  source_agent?: string;
  confirmed?: boolean;
  review_due?: boolean;
  limit: number;
  offset: number;
};

function companyFilter(company: NsCompany): string {
  return company === "both"
    ? "company.in.(pact,dirtywine,both)"
    : `company.in.(${company},both)`;
}

export async function listEntries(sb: SupabaseClient, f: ListFilters) {
  let q = sb
    .from("ns_entries")
    .select(NS_ENTRY_LIST_SELECT)
    .order("updated_at", { ascending: false });
  if (f.area) q = q.eq("area", f.area);
  if (f.type) q = q.eq("type", f.type);
  if (f.status) q = q.eq("status", f.status);
  else q = q.not("status", "in", "(ersatt,avvisad)");
  if (f.company) q = q.or(companyFilter(f.company));
  if (f.source_agent) q = q.eq("source_agent", f.source_agent);
  if (f.confirmed !== undefined) q = q.eq("confirmed_by_axel", f.confirmed);
  if (f.review_due) {
    q = q.lte("review_by", new Date().toISOString().slice(0, 10));
  }
  const { data, error } = await q.range(f.offset, f.offset + f.limit);
  if (error) throw new NsError(error.message);
  const rows = data ?? [];
  const has_more = rows.length > f.limit;
  return { entries: has_more ? rows.slice(0, f.limit) : rows, has_more };
}

/**
 * "Länkar meny 30 nov" → "länkar:* & meny:* & 30:* & nov:*" for to_tsquery.
 * Only letters and digits survive, so user input cannot inject tsquery syntax.
 */
export function buildPrefixTsQuery(query: string, joiner: " & " | " | "): string | null {
  const terms = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2)
    .slice(0, 8)
    .map((t) => `${t}:*`);
  return terms.length > 0 ? terms.join(joiner) : null;
}

export type SearchFilters = {
  query: string;
  area?: NsArea;
  type?: NsEntryType;
  company?: NsCompany;
  include_inactive?: boolean;
  limit: number;
};

export async function searchEntries(sb: SupabaseClient, f: SearchFilters) {
  const base = () => {
    let q = sb.from("ns_entries").select(NS_ENTRY_LIST_SELECT);
    if (f.area) q = q.eq("area", f.area);
    if (f.type) q = q.eq("type", f.type);
    if (f.company) q = q.or(companyFilter(f.company));
    if (!f.include_inactive) q = q.not("status", "in", "(ersatt,avvisad)");
    return q;
  };

  // Prefix terms so inflected forms match ("meny" finds "menyn"); the Swedish
  // stemmer alone does not strip every definite ending. All words first, then any.
  for (const [joiner, mode] of [
    [" & ", "fulltext_all"],
    [" | ", "fulltext_any"],
  ] as const) {
    const tsq = buildPrefixTsQuery(f.query, joiner);
    if (!tsq) break;
    const { data, error } = await base()
      .textSearch("search", tsq, { config: "swedish" })
      .limit(f.limit);
    if (error) throw new NsError(error.message);
    if (data && data.length > 0) return { entries: data, mode };
  }

  // Fallback for ids, URLs and words the Swedish stemmer splits oddly (e.g. "#324", "/vin").
  const needle = f.query.replace(/[%_,()]/g, " ").trim().slice(0, 100);
  if (!needle) return { entries: [], mode: "substring" as const };
  const { data: fb, error: fbErr } = await base()
    .or(`title.ilike.%${needle}%,summary.ilike.%${needle}%,body.ilike.%${needle}%`)
    .limit(f.limit);
  if (fbErr) throw new NsError(fbErr.message);
  return { entries: fb ?? [], mode: "substring" as const };
}

export type SimilarEntry = {
  id: string;
  type: NsEntryType;
  status: string;
  title: string;
  summary: string | null;
  confirmed_by_axel: boolean;
};

/**
 * Active entries in the same area whose text matches every word of `title`.
 * Used after each write so the writer can merge duplicates or flag contradictions
 * while the context is fresh. Never throws: a failed lookup only means no hint.
 */
export async function findSimilarEntries(
  sb: SupabaseClient,
  f: { title: string; area: NsArea | null; excludeId: string; limit?: number },
): Promise<SimilarEntry[]> {
  try {
    const words = f.title
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 4)
      .slice(0, 6);
    if (words.length < 2) return [];
    const tsq = words.map((w) => `${w}:*`).join(" & ");
    let q = sb
      .from("ns_entries")
      .select("id, type, status, title, summary, confirmed_by_axel")
      .not("status", "in", "(ersatt,avvisad)")
      .neq("id", f.excludeId)
      .neq("type", "sammanfattning");
    if (f.area) q = q.eq("area", f.area);
    const { data, error } = await q
      .textSearch("search", tsq, { config: "swedish" })
      .limit(f.limit ?? 5);
    if (error || !data) return [];
    return data as SimilarEntry[];
  } catch {
    return [];
  }
}

export function similarHint(similar: SimilarEntry[]) {
  if (similar.length === 0) return {};
  return {
    liknande_poster: similar,
    att_gora:
      "Det finns liknande poster. Säger din nya post samma sak: slå ihop med update_entry och markera den nya som ersatt. Säger den emot en regel eller ett beslut: flagga med flag_conflict. Kompletterar den: låt båda stå.",
  };
}

export async function getAreaBrief(
  sb: SupabaseClient,
  area: NsArea,
  company: NsCompany,
) {
  const today = new Date().toISOString().slice(0, 10);
  const [
    summaryRes,
    rulesRes,
    decisionsRes,
    openRes,
    conflictRes,
    reviewRes,
    learningsRes,
    newestRes,
  ] = await Promise.all([
      sb
        .from("ns_entries")
        .select("id, title, body, source_agent, version, updated_at")
        .eq("area", area)
        .eq("type", "sammanfattning")
        .eq("status", "gällande")
        .or(companyFilter(company))
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      sb
        .from("ns_entries")
        .select("id, title, summary, confirmed_by_axel, decided_at, updated_at")
        .eq("area", area)
        .eq("type", "regel")
        .eq("status", "gällande")
        .or(companyFilter(company))
        .order("updated_at", { ascending: false })
        .limit(40),
      sb
        .from("ns_entries")
        .select("id, title, summary, confirmed_by_axel, decided_at, updated_at")
        .eq("area", area)
        .eq("type", "beslut")
        .eq("status", "gällande")
        .or(companyFilter(company))
        .order("decided_at", { ascending: false, nullsFirst: false })
        .limit(15),
      sb
        .from("ns_entries")
        .select("id", { count: "exact", head: true })
        .eq("area", area)
        .eq("status", "öppen")
        .or(companyFilter(company)),
      sb
        .from("ns_entries")
        .select("id, type, title, summary")
        .eq("area", area)
        .eq("status", "konflikt")
        .or(companyFilter(company))
        .limit(20),
      sb
        .from("ns_entries")
        .select("id, type, title, review_by, version")
        .eq("area", area)
        .not("status", "in", "(ersatt,avvisad)")
        .lte("review_by", today)
        .or(companyFilter(company))
        .limit(10),
      sb
        .from("ns_entries")
        .select("id, title, summary, source_agent, updated_at")
        .eq("area", area)
        .eq("type", "lärdom")
        .eq("status", "gällande")
        .or(companyFilter(company))
        .order("updated_at", { ascending: false })
        .limit(10),
      sb
        .from("ns_entries")
        .select("updated_at")
        .eq("area", area)
        .neq("type", "sammanfattning")
        .not("status", "in", "(ersatt,avvisad)")
        .or(companyFilter(company))
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  for (const r of [
    summaryRes,
    rulesRes,
    decisionsRes,
    openRes,
    conflictRes,
    reviewRes,
    learningsRes,
    newestRes,
  ]) {
    if (r.error) throw new NsError(r.error.message);
  }

  const summary = summaryRes.data as { updated_at: string } | null;
  const newest = (newestRes.data as { updated_at: string } | null)?.updated_at ?? null;
  const summaryStale = Boolean(summary && newest && newest > summary.updated_at);
  const toReview = reviewRes.data ?? [];

  // Upkeep happens as part of normal work: whoever reads the brief and is about to
  // work in the area is asked to fix what is missing or stale, no schedule needed.
  const underhall: string[] = [];
  if (!summary) {
    underhall.push(
      "Området saknar sammanfattning. Skriv en med set_area_brief utifrån reglerna, besluten och lärdomarna nedan (högst en sida, ändra inte innebörden i det Axel bekräftat).",
    );
  } else if (summaryStale) {
    underhall.push(
      "Sammanfattningen är äldre än områdets nyaste post. Uppdatera den med set_area_brief när ditt arbete är klart.",
    );
  }
  if (toReview.length > 0) {
    underhall.push(
      "Posterna i att_ompröva har passerat sitt granskningsdatum. Rör ditt arbete dem: kontrollera att de stämmer och uppdatera dem eller sätt nytt review_by med update_entry. Kan du inte avgöra: fråga Axel med ask_axel.",
    );
  }

  return {
    area,
    company,
    sammanfattning: summaryRes.data ?? null,
    sammanfattning_inaktuell: summaryStale || undefined,
    regler: rulesRes.data ?? [],
    senaste_beslut: decisionsRes.data ?? [],
    senaste_lardomar: learningsRes.data ?? [],
    konflikter: conflictRes.data ?? [],
    att_ompröva: toReview,
    antal_oppna_forslag: openRes.count ?? 0,
    underhall: underhall.length > 0 ? underhall : undefined,
    lasordning:
      "Följ sammanfattningen och reglerna. Säger uppdraget emot en regel: fråga Axel med ask_axel i stället för att välja själv. När arbetet är klart: logga beslut och nya lärdomar, och gör punkterna i underhall om de finns.",
  };
}

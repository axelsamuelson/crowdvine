import { z } from "zod";

/**
 * PACT NS (Nerve System): shared knowledge for people, bots and tools.
 * Values match the CHECK constraints in migrations/333_pact_ns_knowledge.sql.
 */

export const NS_ENTRY_TYPES = [
  "beslut",
  "regel",
  "lärdom",
  "underlag",
  "playbook",
  "sammanfattning",
] as const;
export type NsEntryType = (typeof NS_ENTRY_TYPES)[number];

export const NS_AREAS = [
  "seo",
  "kommersiellt",
  "marknadsföring",
  "cro",
  "ux",
  "juridik",
  "finans",
  "logistik",
  "produktdata",
  "teknik",
  "drift",
] as const;
export type NsArea = (typeof NS_AREAS)[number];

export const NS_STATUSES = [
  "gällande",
  "öppen",
  "konflikt",
  "ersatt",
  "avvisad",
] as const;
export type NsStatus = (typeof NS_STATUSES)[number];

export const NS_COMPANIES = ["pact", "dirtywine", "both"] as const;
export type NsCompany = (typeof NS_COMPANIES)[number];

export const NS_PLATFORMS = [
  "grok",
  "claude",
  "cursor",
  "manuell",
  "system",
] as const;
export type NsPlatform = (typeof NS_PLATFORMS)[number];

export const NS_SCOPES = ["ns:read", "ns:write", "mcp:read", "mcp:write"] as const;
export type NsScope = (typeof NS_SCOPES)[number];

export const nsTypeSchema = z.enum(NS_ENTRY_TYPES);
export const nsAreaSchema = z.enum(NS_AREAS);
export const nsStatusSchema = z.enum(NS_STATUSES);
export const nsCompanySchema = z.enum(NS_COMPANIES);
export const nsPlatformSchema = z.enum(NS_PLATFORMS);

/** Area summaries are read before every piece of work: keep them to about one page. */
export const NS_SUMMARY_MAX_CHARS = 6000;
export const NS_BODY_MAX_CHARS = 20000;
export const NS_TITLE_MAX_CHARS = 300;
export const NS_SHORT_SUMMARY_MAX_CHARS = 600;

/** Columns returned in lists and search results (no body, no search vector). */
export const NS_ENTRY_LIST_SELECT =
  "id, type, area, company, status, title, summary, source_agent, source_platform, confirmed_by_axel, decided_at, review_by, supersedes_id, external_id, version, updated_at";

/** Columns returned for one entry (everything except the search vector). */
export const NS_ENTRY_DETAIL_SELECT =
  "id, type, area, company, status, title, summary, body, source_agent, source_platform, source_link, source_ref, external_id, confirmed_by_axel, confirmed_at, decided_at, review_by, supersedes_id, goal_id, objective_id, project_id, task_id, tags, version, created_at, updated_at";

/** Fields a caller may change on an entry Axel has confirmed. Meaning stays fixed. */
export const NS_FIELDS_EDITABLE_WHEN_CONFIRMED = new Set([
  "area",
  "tags",
  "review_by",
  "goal_id",
  "objective_id",
  "project_id",
  "task_id",
]);

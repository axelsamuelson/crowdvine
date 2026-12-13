import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { loadB2bCommercialFields, type B2bCommercialFields } from "@/lib/b2b/wine-price";
import { catalogApiJson } from "@/lib/catalog-api-fetch";
import {
  CATALOG_CERTIFICATION_VALUES,
  CATALOG_WINE_TYPE_VALUES,
} from "@/lib/catalog-types";
import { WINE_REGION_VALUES } from "@/lib/wine-regions";
import { mcpErrorResult, mcpJsonResult } from "../utils/tool-result";
import { sourcingStatusSchema } from "@/lib/sourcing-status";
import { mcpWriteTool } from "../utils/write-tool";

const certificationSchema = z.enum(CATALOG_CERTIFICATION_VALUES);
const wineTypeSchema = z.enum(CATALOG_WINE_TYPE_VALUES);
const wineRegionSchema = z.enum(WINE_REGION_VALUES);

/** Fields that map to PDP content (hero, specs grid, enrichment dropdowns). */
const winePdpContentFields = {
  summary: z
    .string()
    .optional()
    .describe("PDP hero — kort sammanfattning i vit box."),
  description: z
    .string()
    .optional()
    .describe("PDP hero — fallback om summary saknas."),
  color: z
    .string()
    .optional()
    .describe(
      "PDP specs Färg. Admin-värden: Red, White, Rose, Orange, Red & Orange, … (eller type: red/white/rosé).",
    ),
  grape_varieties: z
    .array(z.string())
    .optional()
    .describe("PDP specs Druvsort."),
  appellation: z.string().optional().describe("PDP specs Appellation."),
  region: wineRegionSchema
    .optional()
    .describe(
      "Canonical wine region (Languedoc, Loire, Rhône, Sud-Ouest, …). Null/omit = unassigned.",
    ),
  farming: certificationSchema
    .optional()
    .describe("PDP specs Odling (organic_certified, natural, …)."),
  additives: z
    .string()
    .optional()
    .describe("PDP specs Tillsatser — visas med farming."),
  alcohol_pct: z.number().optional().describe("PDP specs Alkohol (%)."),
  abv: z
    .string()
    .optional()
    .describe('PDP specs Alkohol som text, t.ex. "13.5 %".'),
  serving_temp_c: z
    .string()
    .optional()
    .describe("PDP specs Serveringstemperatur."),
  elevation_masl: z
    .number()
    .int()
    .optional()
    .describe("PDP specs Höjd (m ö.h.)."),
  soil_type: z.string().optional().describe("PDP specs Jordtyp."),
  tasting_notes: z
    .string()
    .optional()
    .describe("PDP dropdown Smaknoter."),
  food_pairing: z
    .array(z.string())
    .optional()
    .describe("PDP dropdown Passar till."),
  ageing: z.string().optional().describe("PDP dropdown Lagring / elevage."),
  winemaker_notes: z
    .string()
    .optional()
    .describe("PDP dropdown Producentens noteringar."),
  awards: z.array(z.string()).optional().describe("PDP dropdown Utmärkelser."),
} as const;

async function withB2bCommercial<T extends { id?: string }>(
  sb: SupabaseClient,
  wines: T[],
): Promise<Array<T & Partial<B2bCommercialFields>>> {
  const fields = await loadB2bCommercialFields(
    sb,
    wines.flatMap((wine) => (wine.id ? [wine.id] : [])),
  );
  return wines.map((wine) => ({
    ...wine,
    ...(wine.id ? fields.get(wine.id) : {}),
  }));
}

async function catalogGet<T>(
  path: string,
  tool: string,
): Promise<ReturnType<typeof mcpJsonResult> | ReturnType<typeof mcpErrorResult>> {
  const res = await catalogApiJson<T>(path, { method: "GET" });
  if (!res.ok) return mcpErrorResult(res.error, tool);
  return mcpJsonResult(res.data, { tool });
}

export function registerCatalogTools(server: McpServer, sb: SupabaseClient) {

  server.registerTool(
    "list_producers",
    {
      description:
        "Lista alla catalog-producenter (sorterade på namn). Returnerar bio_short/bio_long (SV) och bio_short_en/bio_long_en (EN) separat.",
      inputSchema: {},
    },
    async () => {
      try {
        const res = await catalogApiJson<{ producers: unknown[] }>(
          "/api/producers",
          { method: "GET" },
        );
        if (!res.ok) return mcpErrorResult(res.error, "list_producers");
        const rows = res.data.producers ?? [];
        return mcpJsonResult(rows, {
          tool: "list_producers",
          rowCount: rows.length,
        });
      } catch (e) {
        return mcpErrorResult(
          e instanceof Error ? e.message : String(e),
          "list_producers",
        );
      }
    },
  );

  server.registerTool(
    "get_producer",
    {
      description:
        "Hämta en catalog-producent via id. Inkluderar bio_short/bio_long (SV) och bio_short_en/bio_long_en (EN).",
      inputSchema: {
        id: z.string().describe("Producer UUID"),
      },
    },
    async ({ id }) => {
      try {
        return catalogGet(`/api/producers/${encodeURIComponent(id)}`, "get_producer");
      } catch (e) {
        return mcpErrorResult(
          e instanceof Error ? e.message : String(e),
          "get_producer",
        );
      }
    },
  );

  server.registerTool(
    "create_producer",
    {
      description:
        "Skapa catalog-producent. Kräver name, region. Utan country sparas country_code FR.",
      inputSchema: {
        name: z.string(),
        region: z.string(),
        country: z.string().optional(),
        subregion: z.string().optional(),
        founded_year: z.number().int().optional(),
        bio_short: z
          .string()
          .optional()
          .describe("Swedish short bio (short_description.sv)."),
        bio_short_en: z
          .string()
          .optional()
          .describe("English short bio (short_description.en)."),
        bio_long: z
          .string()
          .optional()
          .describe("Swedish long bio (bio_long.sv)."),
        bio_long_en: z
          .string()
          .optional()
          .describe("English long bio (bio_long.en)."),
        certification: certificationSchema.optional(),
        contact_name: z.string().optional(),
        contact_email: z.string().optional(),
      },
    },
    async (args) => {
      return mcpWriteTool(
        sb,
        "create_producer",
        args as Record<string, unknown>,
        async () => {
          const res = await catalogApiJson("/api/producers", {
            method: "POST",
            body: JSON.stringify(args),
          });
          if (!res.ok) throw new Error(res.error);
          return res.data;
        },
      );
    },
  );

  server.registerTool(
    "update_producer",
    {
      description:
        "Uppdatera catalog-producent (partial update). Använd bio_short_en/bio_long_en för engelska fält utan att ändra svenska; bio_short/bio_long uppdaterar bara SV.",
      inputSchema: {
        id: z.string(),
        name: z.string().optional(),
        region: z.string().optional(),
        country: z.string().optional(),
        subregion: z.string().nullable().optional(),
        founded_year: z.number().int().nullable().optional(),
        bio_short: z
          .string()
          .nullable()
          .optional()
          .describe("Swedish short bio. null clears SV only."),
        bio_short_en: z
          .string()
          .nullable()
          .optional()
          .describe("English short bio. null clears EN only."),
        bio_long: z
          .string()
          .nullable()
          .optional()
          .describe("Swedish long bio. null clears SV only."),
        bio_long_en: z
          .string()
          .nullable()
          .optional()
          .describe("English long bio. null clears EN only."),
        certification: certificationSchema.nullable().optional(),
        contact_name: z.string().nullable().optional(),
        contact_email: z.string().nullable().optional(),
        display_name: z
          .string()
          .nullable()
          .optional()
          .describe(
            "Name shown in the producer page title and H1. Does not change the slug.",
          ),
      },
    },
    async (args) => {
      const { id, ...body } = args;
      return mcpWriteTool(
        sb,
        "update_producer",
        args as Record<string, unknown>,
        async () => {
          const res = await catalogApiJson(
            `/api/producers/${encodeURIComponent(id)}`,
            {
              method: "PATCH",
              body: JSON.stringify(body),
            },
          );
          if (!res.ok) throw new Error(res.error);
          return res.data;
        },
      );
    },
  );

  server.registerTool(
    "list_wines",
    {
      description:
        "Lista catalog-viner. Filtrera på producer_id, type, is_published, sourcing_status. Varje vin har b2b_price_sek (exkl. moms, samma formel som shoppen), b2b_cost_sek, b2b_margin_percentage och b2b_stock_bottles.",
      inputSchema: {
        producer_id: z.string().optional(),
        type: wineTypeSchema.optional(),
        is_published: z.boolean().optional(),
        sourcing_status: sourcingStatusSchema.optional(),
      },
    },
    async ({ producer_id, type, is_published, sourcing_status }) => {
      try {
        const params = new URLSearchParams();
        if (producer_id) params.set("producer_id", producer_id);
        if (type) params.set("type", type);
        if (is_published !== undefined) {
          params.set("is_published", String(is_published));
        }
        if (sourcing_status) params.set("sourcing_status", sourcing_status);
        const qs = params.toString();
        const path = qs ? `/api/wines?${qs}` : "/api/wines";
        const res = await catalogApiJson<{ wines: unknown[] }>(path, {
          method: "GET",
        });
        if (!res.ok) return mcpErrorResult(res.error, "list_wines");
        const rows = await withB2bCommercial(
          sb,
          (res.data.wines ?? []) as Array<{ id?: string }>,
        );
        return mcpJsonResult(rows, {
          tool: "list_wines",
          rowCount: rows.length,
        });
      } catch (e) {
        return mcpErrorResult(
          e instanceof Error ? e.message : String(e),
          "list_wines",
        );
      }
    },
  );

  server.registerTool(
    "get_wine",
    {
      description:
        "Hämta ett catalog-vin via id, med b2b_price_sek (exkl. moms, samma pris som shoppen), b2b_cost_sek, b2b_margin_percentage och b2b_stock_bottles.",
      inputSchema: {
        id: z.string(),
      },
    },
    async ({ id }) => {
      try {
        const res = await catalogApiJson<{ wine?: { id?: string } }>(
          `/api/wines/${encodeURIComponent(id)}`,
          { method: "GET" },
        );
        if (!res.ok) return mcpErrorResult(res.error, "get_wine");
        const wine = res.data.wine;
        if (!wine) return mcpErrorResult("Wine not found", "get_wine");
        const [enriched] = await withB2bCommercial(sb, [wine]);
        return mcpJsonResult({ wine: enriched }, { tool: "get_wine" });
      } catch (e) {
        return mcpErrorResult(
          e instanceof Error ? e.message : String(e),
          "get_wine",
        );
      }
    },
  );

  server.registerTool(
    "create_wine",
    {
      description:
        "Skapa vin i catalog (public.wines). Stödjer alla PDP-innehållsfält: summary, specs-rutor, smaknoter och expanderbara sektioner. Kräver producer_id, name, appellation, type eller color. Ange price_sek ELLER import_price_eur — vid import_price_eur beräknas listpris (SEK) automatiskt från kostnad + marginal + moms.",
      inputSchema: {
        producer_id: z.string(),
        name: z.string(),
        appellation: z.string(),
        type: wineTypeSchema.optional(),
        price_sek: z.number().int().nonnegative().optional(),
        vintage: z.number().int().nullable().optional(),
        bottle_size_ml: z.number().int().optional(),
        import_price_eur: z.number().positive().optional(),
        yield_hl_ha: z.number().optional(),
        is_published: z.boolean().optional(),
        sourcing_status: sourcingStatusSchema.optional(),
        sourcing_note: z.string().nullable().optional(),
        locale: z.enum(["sv", "en"]).default("sv").optional(),
        ...winePdpContentFields,
      },
    },
    async (args) => {
      const { locale = "sv", ...wineArgs } = args;
      return mcpWriteTool(
        sb,
        "create_wine",
        args as Record<string, unknown>,
        async () => {
          const res = await catalogApiJson("/api/wines", {
            method: "POST",
            body: JSON.stringify(wineArgs),
            headers: {
              "x-pact-locale": locale,
            },
          });
          if (!res.ok) {
            throw new Error(
              res.status === 409
                ? JSON.stringify({ error: res.error, status: 409 })
                : res.error,
            );
          }
          return res.data;
        },
      );
    },
  );

  server.registerTool(
    "update_wine",
    {
      description:
        "Uppdatera vin (partial). Alla PDP-innehållsfält kan sättas — se create_wine för fältbeskrivningar.",
      inputSchema: {
        id: z.string(),
        producer_id: z.string().optional(),
        name: z.string().optional(),
        vintage: z.number().int().nullable().optional(),
        type: wineTypeSchema.optional(),
        price_sek: z.number().int().optional(),
        bottle_size_ml: z.number().int().optional(),
        import_price_eur: z.number().nullable().optional(),
        yield_hl_ha: z.number().nullable().optional(),
        is_published: z.boolean().optional(),
        sourcing_status: sourcingStatusSchema.optional(),
        sourcing_note: z.string().nullable().optional(),
        summary: winePdpContentFields.summary.nullable().optional(),
        description: winePdpContentFields.description.nullable().optional(),
        color: winePdpContentFields.color.nullable().optional(),
        grape_varieties: winePdpContentFields.grape_varieties.optional(),
        appellation: winePdpContentFields.appellation.optional(),
        region: wineRegionSchema.nullable().optional(),
        farming: certificationSchema.nullable().optional(),
        additives: winePdpContentFields.additives.nullable().optional(),
        alcohol_pct: z.number().nullable().optional(),
        abv: winePdpContentFields.abv.nullable().optional(),
        serving_temp_c: winePdpContentFields.serving_temp_c.nullable().optional(),
        elevation_masl: winePdpContentFields.elevation_masl.nullable().optional(),
        soil_type: winePdpContentFields.soil_type.nullable().optional(),
        tasting_notes: winePdpContentFields.tasting_notes.nullable().optional(),
        food_pairing: winePdpContentFields.food_pairing.optional(),
        ageing: winePdpContentFields.ageing.nullable().optional(),
        winemaker_notes: winePdpContentFields.winemaker_notes.nullable().optional(),
        awards: winePdpContentFields.awards.optional(),
        locale: z.enum(["sv", "en"]).default("sv").optional(),
        b2b_price_sek: z
          .number()
          .positive()
          .optional()
          .describe("B2B-pris exkl. moms i hela kronor. Marginalen räknas om så shoppen visar det här priset."),
        b2b_margin_percentage: z
          .number()
          .min(0)
          .max(99.99)
          .optional()
          .describe("B2B-marginal i procent. Priset räknas med samma formel som shoppen."),
      },
    },
    async (args) => {
      const { id, locale = "sv", ...body } = args;
      return mcpWriteTool(
        sb,
        "update_wine",
        args as Record<string, unknown>,
        async () => {
          const res = await catalogApiJson<{ wine?: { id?: string } }>(
            `/api/wines/${encodeURIComponent(id)}`,
            {
            method: "PATCH",
            body: JSON.stringify(body),
            headers: {
              "x-pact-locale": locale,
            },
          });
          if (!res.ok) {
            throw new Error(
              res.status === 409
                ? JSON.stringify({ error: res.error, status: 409 })
                : res.error,
            );
          }
          const wine = res.data.wine;
          if (!wine?.id) return res.data;
          const [enriched] = await withB2bCommercial(sb, [wine]);
          return { wine: enriched };
        },
      );
    },
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";

import type {
  MenuGrapeEntry,
  MenuProducerEntry,
} from "@/lib/nav/menu-b-types";
import { grapeHref } from "@/lib/nav/menu-b-types";
import {
  buildColumnMajorCells,
  groupByLetter,
  type MenuBLayoutSource,
} from "@/lib/nav/menu-b-column-layout";
import { cn } from "@/lib/utils";
import type { AppLocale } from "@/lib/i18n/locale";

const RULE = "border-[#0A0A0A]";

/** Hide Chromium's blue native clear control; RENSA is the only clear affordance. */
const SEARCH_INPUT =
  "min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden";

/** Prototype `.dp` / megapanel `.col a`: black fill on hover only (not a “selected” state). */
const DESKTOP_ROW =
  "group flex h-12 min-w-0 flex-col justify-center gap-0.5 border-b px-4 hover:bg-[#0A0A0A] hover:text-[#f0f0f0] focus-visible:bg-[#0A0A0A] focus-visible:text-[#f0f0f0] focus-visible:outline-none";

const DESKTOP_CELL =
  "box-border h-12 min-w-0 border-b border-[#0A0A0A]";

const DESKTOP_LETTER =
  "flex items-end px-4 pb-2 text-base font-semibold leading-none";

function wineCountLabel(
  count: number,
  locale: AppLocale,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (count === 1) return t("nav.wineCountOne");
  return t("nav.wineCountMany", { count });
}

function sourcesFromGroups(
  groups: { letter: string; items: { key: string }[] }[],
  idPrefix: string,
): MenuBLayoutSource[] {
  const sources: MenuBLayoutSource[] = [];
  for (const g of groups) {
    sources.push({
      kind: "letter",
      letter: g.letter,
      id: `${idPrefix}${g.letter}`,
    });
    for (const item of g.items) {
      sources.push({ kind: "row", letter: g.letter, key: item.key });
    }
  }
  return sources;
}

export function MenuBProducersAllView({
  producers,
  locale,
  variant,
  onClose,
  t,
  producersPath,
  onVisibleCountChange,
}: {
  producers: readonly MenuProducerEntry[];
  locale: AppLocale;
  variant: "desktop" | "mobile";
  onClose: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  producersPath: string;
  /** Prototype: heading count always tracks visible (filtered) rows. */
  onVisibleCountChange?: (count: number) => void;
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!query) return producers;
    return producers.filter((p) => {
      const hay = `${p.title} ${p.region ?? ""}`.toLowerCase();
      return hay.includes(query);
    });
  }, [producers, query]);

  const letters = useMemo(() => {
    const set = new Set(filtered.map((p) => p.letter));
    return [...set].sort((a, b) => a.localeCompare(b, "sv"));
  }, [filtered]);

  const groups = useMemo(() => groupByLetter(filtered), [filtered]);

  const byId = useMemo(() => {
    const m = new Map<string, MenuProducerEntry>();
    for (const p of filtered) m.set(p.id, p);
    return m;
  }, [filtered]);

  const { cells, rows } = useMemo(() => {
    const sources = sourcesFromGroups(
      groups.map((g) => ({
        letter: g.letter,
        items: g.items.map((p) => ({ key: p.id })),
      })),
      "menu-b-p-",
    );
    return buildColumnMajorCells(sources);
  }, [groups]);

  const count = filtered.length;

  useEffect(() => {
    onVisibleCountChange?.(count);
  }, [count, onVisibleCountChange]);

  const shopPrefix = locale === "en" ? "/wine" : "/vin";

  if (variant === "desktop") {
    return (
      <div className="flex max-h-[calc(100vh-var(--top-spacing)-3rem)] flex-col" data-testid="menu-b-producers-all">
        <div className={cn("flex h-14 shrink-0 items-center gap-6 border-b-[3px] px-4", RULE)}>
          <button
            type="button"
            className="py-2 text-[13px] font-semibold uppercase tracking-[0.02em]"
            onClick={onClose}
          >
            ‹ {t("common.back")}
          </button>
          <h2 className="text-base font-semibold uppercase tracking-[-0.24px]">
            {t("nav.allProducers")}{" "}
            <span
              className="ml-1.5 font-medium text-[#6b6b6b]"
              data-testid="menu-b-producer-visible-count"
            >
              {count}
            </span>
          </h2>
          <label className={cn("ml-auto flex h-9 w-[340px] items-center gap-2 border bg-[#f7f7f7] px-2.5", RULE)}>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("nav.searchProducerOrPlace")}
              aria-label={t("nav.searchProducerOrPlace")}
              className={cn(SEARCH_INPUT, "text-sm")}
              autoComplete="off"
              spellCheck={false}
            />
            {q ? (
              <button type="button" className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b6b6b]" onClick={() => setQ("")}>
                {t("nav.clearSearch")}
              </button>
            ) : null}
          </label>
        </div>
        <nav className={cn("flex shrink-0 gap-0 border-b px-2", RULE)} aria-label={t("nav.jumpToLetter")}>
          {letters.map((letter) => (
            <a key={letter} href={`#menu-b-p-${letter}`} className="min-w-[30px] px-0 py-2.5 text-center text-[13px] font-semibold">
              {letter}
            </a>
          ))}
        </nav>
        <div className={cn("min-h-0 flex-1 overflow-y-auto", filtered.length === 0 && "noresult")}>
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-sm text-[#555555]">
              {t("nav.noProducersMatch", { query: q })}
            </p>
          ) : (
            <div
              className="grid grid-cols-4 grid-flow-col"
              style={{ gridTemplateRows: `repeat(${rows}, 48px)` }}
              data-testid="menu-b-producers-grid"
            >
              {cells.map((cell, i) => {
                if (cell.kind === "letter") {
                  return (
                    <h3
                      key={`l-${cell.id}`}
                      id={cell.id}
                      className={cn(DESKTOP_CELL, DESKTOP_LETTER)}
                    >
                      {cell.letter}
                    </h3>
                  );
                }
                if (cell.kind === "continue") {
                  return (
                    <div
                      key={`c-${i}-${cell.letter}`}
                      aria-hidden
                      className={cn(DESKTOP_CELL, DESKTOP_LETTER, "text-[#a3a3a3]")}
                    >
                      {cell.letter}
                    </div>
                  );
                }
                if (cell.kind === "spacer" || cell.kind === "fill") {
                  return (
                    <div
                      key={`${cell.kind}-${i}`}
                      aria-hidden
                      className={DESKTOP_CELL}
                    />
                  );
                }
                const p = byId.get(cell.key);
                if (!p) return null;
                return (
                  <a
                    key={p.id}
                    href={`${shopPrefix}/${p.handle}`}
                    className={cn(DESKTOP_CELL, DESKTOP_ROW)}
                  >
                    <span className="truncate text-sm font-medium tracking-[-0.01em]">{p.title}</span>
                    <span className="truncate text-xs text-[#6b6b6b] group-hover:text-[#bdbdbd] group-focus-visible:text-[#bdbdbd]">
                      {[p.region, wineCountLabel(p.wineCount, locale, t)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
          <a
            href={producersPath}
            className={cn(
              "mx-4 my-6 flex h-14 items-center justify-between border-b border-t-[3px] text-base font-semibold uppercase tracking-[-0.24px] hover:bg-[#0A0A0A] hover:px-3 hover:text-[#f0f0f0]",
              RULE,
            )}
          >
            <span>{t("nav.seeAllProducers")}</span>
            <span aria-hidden>→</span>
          </a>
        </div>
      </div>
    );
  }

  // Mobile — letter section headers (`.lh`) between groups; A–Ö index kept above.
  return (
    <div data-testid="menu-b-producers-all-mobile">
      <label className={cn("mx-4 mt-4 flex h-[46px] items-center gap-2.5 border bg-[#f7f7f7] px-3", RULE)}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("nav.searchProducerOrPlace")}
          aria-label={t("nav.searchProducerOrPlace")}
          className={cn(SEARCH_INPUT, "text-base")}
          autoComplete="off"
          spellCheck={false}
        />
        {q ? (
          <button type="button" className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6b6b6b]" onClick={() => setQ("")}>
            {t("nav.clearSearch")}
          </button>
        ) : null}
      </label>
      <nav className={cn("mx-4 flex justify-between border-b py-2.5 text-[13px] font-semibold", RULE)} aria-label={t("nav.jumpToLetter")}>
        {letters.map((letter) => (
          <a key={letter} href={`#m-p-${letter}`} className="min-w-[18px] px-0 py-1.5 text-center">
            {letter}
          </a>
        ))}
      </nav>
      {filtered.length === 0 ? (
        <p className="mx-4 mt-6 text-sm text-[#555555]">{t("nav.noProducersMatch", { query: q })}</p>
      ) : (
        groups.map((g) => (
          <section key={g.letter}>
            <h3
              id={`m-p-${g.letter}`}
              className={cn(
                "sticky top-0 z-[2] mx-4 border-b bg-background pb-[7px] pt-[22px] text-xl font-semibold",
                RULE,
              )}
            >
              {g.letter}
            </h3>
            {g.items.map((p) => (
              <a
                key={p.id}
                href={`${shopPrefix}/${p.handle}`}
                className={cn("mx-4 flex min-h-[60px] items-center justify-between gap-3.5 border-b py-2.5", RULE)}
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[15px] font-semibold uppercase tracking-[0.04em]">{p.title}</span>
                  <span className="text-xs text-[#6b6b6b]">
                    {[p.region, wineCountLabel(p.wineCount, locale, t)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span aria-hidden className="text-lg">→</span>
              </a>
            ))}
          </section>
        ))
      )}
      <a
        href={producersPath}
        className={cn("mx-4 mt-8 mb-4 flex min-h-[72px] items-center justify-between gap-3 border-b border-t-[3px]", RULE)}
      >
        <span>
          <span className="block text-[22px] font-semibold tracking-[0.02em]">{t("nav.seeAllProducersMobile")}</span>
          <span className="mt-1 block text-xs text-[#6b6b6b]">{t("nav.seeAllProducersMobileSub")}</span>
        </span>
        <span aria-hidden className="text-xl">→</span>
      </a>
    </div>
  );
}

export function MenuBGrapesAllView({
  grapes,
  locale,
  variant,
  hasColorData,
  onClose,
  t,
  shopPath,
  onVisibleCountChange,
}: {
  grapes: readonly MenuGrapeEntry[];
  locale: AppLocale;
  variant: "desktop" | "mobile";
  hasColorData: boolean;
  onClose: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  shopPath: string;
  /** Prototype: heading count always tracks visible (filtered) rows. */
  onVisibleCountChange?: (count: number) => void;
}) {
  const [q, setQ] = useState("");
  const [color, setColor] = useState<"" | "red" | "white">("");
  const query = q.trim().toLowerCase();

  const filtered = useMemo(() => {
    return grapes.filter((g) => {
      if (color === "red" && g.color !== "red") return false;
      if (color === "white" && g.color !== "white") return false;
      // grey / null only under Alla
      if (!query) return true;
      return g.name.toLowerCase().includes(query);
    });
  }, [grapes, color, query]);

  const letters = useMemo(() => {
    const set = new Set(filtered.map((g) => g.letter));
    return [...set].sort((a, b) => a.localeCompare(b, "sv"));
  }, [filtered]);

  const groups = useMemo(() => groupByLetter(filtered), [filtered]);

  const byName = useMemo(() => {
    const m = new Map<string, MenuGrapeEntry>();
    for (const g of filtered) m.set(g.name, g);
    return m;
  }, [filtered]);

  const { cells, rows } = useMemo(() => {
    const sources = sourcesFromGroups(
      groups.map((g) => ({
        letter: g.letter,
        items: g.items.map((grape) => ({ key: grape.name })),
      })),
      "menu-b-g-",
    );
    return buildColumnMajorCells(sources);
  }, [groups]);

  const count = filtered.length;

  useEffect(() => {
    onVisibleCountChange?.(count);
  }, [count, onVisibleCountChange]);

  const colorFilter =
    hasColorData ? (
      <div
        role="group"
        aria-label={t("nav.filterByColour")}
        className={cn(
          variant === "desktop"
            ? "ml-auto inline-flex h-9 border"
            : "mx-4 mt-3 grid h-11 grid-cols-3 border",
          RULE,
        )}
      >
        {(
          [
            { id: "" as const, label: t("nav.filterAll") },
            { id: "red" as const, label: t("nav.filterRed") },
            { id: "white" as const, label: t("nav.filterWhite") },
          ] as const
        ).map((opt) => {
          const pressed = color === opt.id;
          return (
            <button
              key={opt.id || "all"}
              type="button"
              aria-pressed={pressed}
              onClick={() => setColor(opt.id)}
              className={cn(
                "flex items-center justify-center gap-1.5 px-3 text-xs font-semibold uppercase tracking-[0.06em]",
                variant === "desktop" ? "min-w-[84px]" : "",
                opt.id !== "" && "border-l border-[#0A0A0A]",
                pressed ? "bg-[#0A0A0A] text-[#f0f0f0]" : "bg-[#f7f7f7] text-[#0A0A0A]",
                !pressed && "hover:underline hover:underline-offset-[3px]",
              )}
            >
              {pressed ? <span aria-hidden>✓</span> : null}
              {opt.label}
            </button>
          );
        })}
      </div>
    ) : null;

  if (variant === "desktop") {
    return (
      <div className="flex max-h-[calc(100vh-var(--top-spacing)-3rem)] flex-col" data-testid="menu-b-grapes-all">
        <div className={cn("flex h-14 shrink-0 items-center gap-6 border-b-[3px] px-4", RULE)}>
          <button type="button" className="py-2 text-[13px] font-semibold uppercase tracking-[0.02em]" onClick={onClose}>
            ‹ {t("common.back")}
          </button>
          <h2 className="text-base font-semibold uppercase tracking-[-0.24px]">
            {t("nav.allGrapes")}{" "}
            <span
              className="ml-1.5 font-medium text-[#6b6b6b]"
              data-testid="menu-b-grape-visible-count"
            >
              {count}
            </span>
          </h2>
          {colorFilter}
          <label className={cn("flex h-9 w-[340px] items-center gap-2 border bg-[#f7f7f7] px-2.5", hasColorData ? "ml-0" : "ml-auto", RULE)}>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("nav.searchGrape")}
              aria-label={t("nav.searchGrape")}
              className={cn(SEARCH_INPUT, "text-sm")}
              autoComplete="off"
              spellCheck={false}
            />
            {q ? (
              <button type="button" className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b6b6b]" onClick={() => setQ("")}>
                {t("nav.clearSearch")}
              </button>
            ) : null}
          </label>
        </div>
        <nav className={cn("flex shrink-0 border-b px-2", RULE)} aria-label={t("nav.jumpToLetter")}>
          {letters.map((letter) => (
            <a key={letter} href={`#menu-b-g-${letter}`} className="min-w-[30px] py-2.5 text-center text-[13px] font-semibold">
              {letter}
            </a>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-sm text-[#555555]">{t("nav.noGrapesMatch", { query: q })}</p>
          ) : (
            <div
              className="grid grid-cols-4 grid-flow-col"
              style={{ gridTemplateRows: `repeat(${rows}, 48px)` }}
              data-testid="menu-b-grapes-grid"
            >
              {cells.map((cell, i) => {
                if (cell.kind === "letter") {
                  return (
                    <h3
                      key={`l-${cell.id}`}
                      id={cell.id}
                      className={cn(DESKTOP_CELL, DESKTOP_LETTER)}
                    >
                      {cell.letter}
                    </h3>
                  );
                }
                if (cell.kind === "continue") {
                  return (
                    <div
                      key={`c-${i}-${cell.letter}`}
                      aria-hidden
                      className={cn(DESKTOP_CELL, DESKTOP_LETTER, "text-[#a3a3a3]")}
                    >
                      {cell.letter}
                    </div>
                  );
                }
                if (cell.kind === "spacer" || cell.kind === "fill") {
                  return (
                    <div
                      key={`${cell.kind}-${i}`}
                      aria-hidden
                      className={DESKTOP_CELL}
                    />
                  );
                }
                const g = byName.get(cell.key);
                if (!g) return null;
                return (
                  <a
                    key={g.name}
                    href={grapeHref(g, locale)}
                    className={cn(DESKTOP_CELL, DESKTOP_ROW)}
                  >
                    <span className="truncate text-sm font-medium tracking-[-0.01em]">{g.name}</span>
                    <span className="truncate text-xs text-[#6b6b6b] group-hover:text-[#bdbdbd] group-focus-visible:text-[#bdbdbd]">
                      {wineCountLabel(g.wineCount, locale, t)}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
          <a
            href={shopPath}
            className={cn(
              "mx-4 my-6 flex h-14 items-center justify-between border-b border-t-[3px] text-base font-semibold uppercase tracking-[-0.24px] hover:bg-[#0A0A0A] hover:px-3 hover:text-[#f0f0f0]",
              RULE,
            )}
          >
            <span>{t("nav.seeAllNaturalWines")}</span>
            <span aria-hidden>→</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="menu-b-grapes-all-mobile">
      <label className={cn("mx-4 mt-4 flex h-[46px] items-center gap-2.5 border bg-[#f7f7f7] px-3", RULE)}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("nav.searchGrape")}
          aria-label={t("nav.searchGrape")}
          className={cn(SEARCH_INPUT, "text-base")}
          autoComplete="off"
          spellCheck={false}
        />
        {q ? (
          <button type="button" className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6b6b6b]" onClick={() => setQ("")}>
            {t("nav.clearSearch")}
          </button>
        ) : null}
      </label>
      {colorFilter}
      <nav className={cn("mx-4 flex justify-between border-b py-2.5 text-[13px] font-semibold", RULE)} aria-label={t("nav.jumpToLetter")}>
        {letters.map((letter) => (
          <a key={letter} href={`#m-g-${letter}`} className="min-w-[18px] py-1.5 text-center">
            {letter}
          </a>
        ))}
      </nav>
      {filtered.length === 0 ? (
        <p className="mx-4 mt-6 text-sm text-[#555555]">{t("nav.noGrapesMatch", { query: q })}</p>
      ) : (
        groups.map((g) => (
          <section key={g.letter}>
            <h3
              id={`m-g-${g.letter}`}
              className={cn(
                "sticky top-0 z-[2] mx-4 border-b bg-background pb-[7px] pt-[22px] text-xl font-semibold",
                RULE,
              )}
            >
              {g.letter}
            </h3>
            {g.items.map((grape) => (
              <a
                key={grape.name}
                href={grapeHref(grape, locale)}
                className={cn("mx-4 flex min-h-[60px] items-center justify-between gap-3.5 border-b py-2.5", RULE)}
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[15px] font-semibold uppercase tracking-[0.04em]">{grape.name}</span>
                  <span className="text-xs text-[#6b6b6b]">{wineCountLabel(grape.wineCount, locale, t)}</span>
                </span>
                <span aria-hidden className="text-lg">→</span>
              </a>
            ))}
          </section>
        ))
      )}
      <a
        href={shopPath}
        className={cn("mx-4 mt-8 mb-4 flex min-h-[72px] items-center justify-between gap-3 border-b border-t-[3px]", RULE)}
      >
        <span>
          <span className="block text-[22px] font-semibold tracking-[0.02em]">{t("nav.seeAllWinesMobile")}</span>
          <span className="mt-1 block text-xs text-[#6b6b6b]">{t("nav.seeAllWinesMobileSub")}</span>
        </span>
        <span aria-hidden className="text-xl">→</span>
      </a>
    </div>
  );
}

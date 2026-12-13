"use client";

import { useEffect, useState } from "react";
import { HelpCircle, Info, X } from "lucide-react";

const BULLETS = [
  "Besök = en flik i webbläsaren (inte 30 minuter).",
  "Lade i varukorg = besök där någon lade till vin.",
  "Började i kassan = besök som öppnade kassan.",
  "Tratten är öppen som standard: man kan gå direkt till kassan utan att passera varukorgen (till exempel med den fasta köpknappen).",
  "Stängd tratt kräver att besöket nått varje steg (lista → produkt → varukorg → kassa → köp). Ordning och återbesök spelar ingen roll.",
  "Kassastegen är: postnummer → leverans → ålder och villkor → betalning.",
  "Köpvärde = vin efter rabatt plus frakt. Aldrig orderns totalsumma-fält.",
  "Bottfilter tar bort kända botar och förladdningar innan siffrorna visas.",
  "Misstänkta bottar (geo): Kina/Singapore/Hongkong, direkt utan referrer, högst 1 sidvisning, under 10 sekunder, ingen engagemang/varukorg/sök/kassa. Att använda filter räknas inte som engagemang. Hela länder stängs inte av.",
];

export function HowWeCountButton({
  labeled = false,
}: {
  /** Outline text button (reports list header). Default is the icon control. */
  labeled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        className={
          labeled
            ? "inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-900 hover:bg-gray-50 dark:border-[#1F1F23] dark:bg-[#0F0F12] dark:text-zinc-100 dark:hover:bg-zinc-900"
            : "inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-[#1F1F23] dark:text-gray-300 dark:hover:bg-zinc-900"
        }
        aria-label="Hur vi räknar"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {labeled ? (
          <Info className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <HelpCircle className="h-4 w-4" aria-hidden />
        )}
        {labeled ? "Hur vi räknar" : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-labelledby="analytics-how-count-title"
          className="absolute right-0 z-40 mt-2 w-[min(100vw-2rem,22rem)] rounded-xl border border-gray-200 bg-white p-4 shadow-lg dark:border-[#1F1F23] dark:bg-[#0F0F12]"
        >
          <div className="flex items-start justify-between gap-3">
            <p
              id="analytics-how-count-title"
              className="text-sm font-semibold text-gray-900 dark:text-white"
            >
              Så räknas det
            </p>
            <button
              type="button"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800"
              aria-label="Stäng"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-gray-700 dark:text-zinc-300">
            {BULLETS.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

import Image from "next/image";

import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import { cn } from "@/lib/utils";

/** Same 1px black rule as mobile level-2 (no zebra / no light-gray alternation). */
export const MEGA_RULE = "border-[#0A0A0A]";

/** Meny B desktop: 14px medium, sentence case (prototype desktop-b). */
const ROW_B = cn(
  "flex min-h-12 min-w-0 items-center whitespace-normal border-b px-4 py-2 text-sm font-medium tracking-[-0.01em] text-foreground no-underline",
  MEGA_RULE,
);

export function ShopMegaColumns({
  columns,
  layout,
  onAllAction,
}: {
  columns: readonly MegaMenuColumn[];
  layout: "grid" | "stack";
  onAllAction?: (target: "producers" | "grapes") => void;
}) {
  if (layout === "stack") {
    return (
      <div>
        {columns.map((column) => (
          <section key={column.id}>
            <h2
              className={cn(
                "flex h-12 items-center border-b-[3px] bg-background px-4 font-semibold text-base uppercase text-foreground",
                MEGA_RULE,
              )}
            >
              {column.heading}
            </h2>
            <ul>
              {column.links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className={cn(
                      ROW_B,
                      "hover:bg-foreground hover:text-background",
                    )}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              {column.allAction ? (
                <li>
                  <button
                    type="button"
                    className={cn(
                      ROW_B,
                      "w-full justify-between text-left hover:bg-foreground hover:text-background",
                    )}
                    onClick={() => onAllAction?.(column.allAction!.target)}
                  >
                    <span>{column.allAction.label}</span>
                    <span className="flex items-center gap-2.5">
                      <i className="not-italic text-[13px] text-[#6b6b6b]">
                        {column.allAction.countLabel}
                      </i>
                      <b className="text-lg font-semibold">›</b>
                    </span>
                  </button>
                </li>
              ) : null}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div
      className="grid bg-background"
      style={{
        gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
      }}
    >
      {columns.map((column) => (
        <div key={column.id} className="flex min-w-0 flex-col bg-background">
          <h2
            className={cn(
              "flex h-12 shrink-0 items-center border-b-[3px] bg-background px-4 font-semibold text-base uppercase text-foreground",
              MEGA_RULE,
            )}
          >
            {column.heading}
          </h2>
          {column.links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={cn(ROW_B, "hover:bg-foreground hover:text-background")}
            >
              {link.label}
            </a>
          ))}
          {column.allAction ? (
            <button
              type="button"
              className={cn(
                ROW_B,
                "w-full justify-between text-left hover:bg-foreground hover:text-background",
              )}
              onClick={() => onAllAction?.(column.allAction!.target)}
              aria-controls={`menu-b-all-${column.allAction.target}`}
            >
              <span>{column.allAction.label}</span>
              <span className="flex items-center gap-2.5">
                <i className="not-italic text-[13px] text-[#6b6b6b] group-hover:text-[#bdbdbd]">
                  {column.allAction.countLabel}
                </i>
                <b className="text-lg font-semibold">›</b>
              </span>
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function ShopMegaImageColumn({
  tiles,
  showImages,
}: {
  tiles: readonly { href: string; label: string; src: string }[];
  showImages: boolean;
}) {
  if (tiles.length === 0) return null;
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-l bg-background p-4",
        MEGA_RULE,
      )}
    >
      {tiles.map((tile) => (
        <a key={tile.href} href={tile.href} className="block text-foreground no-underline">
          <span className={cn("relative block aspect-square border", MEGA_RULE)}>
            {showImages ? (
              <Image
                src={tile.src}
                alt=""
                fill
                sizes="240px"
                className="object-cover"
              />
            ) : null}
          </span>
          <span className="mt-2 block font-semibold text-sm uppercase">
            {tile.label}
          </span>
        </a>
      ))}
    </div>
  );
}

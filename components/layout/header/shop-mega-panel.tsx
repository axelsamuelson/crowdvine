import Image from "next/image";

import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import { cn } from "@/lib/utils";

/** Same 1px black rule as mobile level-2 (no zebra / no light-gray alternation). */
export const MEGA_RULE = "border-[#0A0A0A]";

const ROW = cn(
  "flex min-h-12 min-w-0 items-center whitespace-normal border-b px-4 py-2 font-semibold text-sm uppercase leading-snug text-foreground no-underline",
  MEGA_RULE,
);

export function ShopMegaColumns({
  columns,
  layout,
}: {
  columns: readonly MegaMenuColumn[];
  layout: "grid" | "stack";
}) {
  if (layout === "stack") {
    return (
      <div>
        {columns.map((column) => (
          <section key={column.id}>
            <h2
              className={cn(
                "flex h-12 items-center border-b bg-background px-4 font-semibold text-base uppercase text-foreground",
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
                      ROW,
                      "hover:bg-foreground hover:text-background",
                    )}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  // One flex column per mega column so empty cells never paint gray rules
  // or zebra fills — only real rows get the same 1px black border-b.
  return (
    <div
      className="grid bg-background"
      style={{
        gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
      }}
    >
      {columns.map((column, columnIndex) => (
        <div
          key={column.id}
          className={cn(
            "flex min-w-0 flex-col bg-background",
            columnIndex < columns.length - 1 && "border-r",
            columnIndex < columns.length - 1 && MEGA_RULE,
          )}
        >
          <h2
            className={cn(
              "flex h-12 shrink-0 items-center border-b bg-background px-4 font-semibold text-base uppercase text-foreground",
              MEGA_RULE,
            )}
          >
            {column.heading}
          </h2>
          {column.links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={cn(
                ROW,
                "hover:bg-foreground hover:text-background",
              )}
            >
              {link.label}
            </a>
          ))}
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

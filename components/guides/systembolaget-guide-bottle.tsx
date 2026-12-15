"use client";

import Image from "next/image";
import { useState } from "react";

import { SystembolagetBottlePlaceholder } from "@/components/guides/systembolaget-bottle-placeholder";
import {
  systembolagetImageUrl,
  type SystembolagetGuideWine,
} from "@/lib/systembolaget/guide-wines";
import { cn } from "@/lib/utils";

function bottleAlt(wine: SystembolagetGuideWine): string {
  return [wine.producer_name, wine.name_bold, wine.name_thin]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

type Frame = "card" | "table" | "thumb";

const FRAME = {
  card: {
    size: 400 as const,
    wrap: "relative flex h-[268px] w-full items-center justify-center bg-[#faf5ee] md:min-h-[340px] md:h-full",
    img: "relative z-10 h-[244px] w-auto object-contain md:h-[290px]",
    placeholder: "absolute inset-0 mx-auto h-[244px] w-[130px] md:h-[290px] md:w-[155px]",
  },
  /** Compact table thumb: 64px mobile / 80px desktop; CDN size 300 (sharper on retina; 240 404s). */
  table: {
    size: 300 as const,
    wrap: "relative flex h-16 w-[38px] shrink-0 items-center justify-center overflow-clip rounded-md bg-[#faf5ee] md:h-20 md:w-[47px]",
    img: "relative z-10 h-full w-full object-contain",
    placeholder: "absolute inset-0 h-full w-full",
  },
  thumb: {
    size: 100 as const,
    wrap: "relative flex h-14 w-8 shrink-0 items-center justify-center overflow-clip rounded-md bg-[#faf5ee]",
    img: "relative z-10 h-full w-full object-contain",
    placeholder: "absolute inset-0 h-full w-full",
  },
} as const;

/**
 * Bottle on #faf5ee. Card frame for ranked 1–20; table/thumb for compact rows.
 * Placeholder outline only when there is no packshot (avoids ghosting behind photos).
 */
export function SystembolagetGuideBottle({
  wine,
  priority,
  frame,
  styleBadge,
  className,
}: {
  wine: SystembolagetGuideWine;
  priority?: boolean;
  frame: Frame;
  styleBadge?: string | null;
  className?: string;
}) {
  const conf = FRAME[frame];
  const alt = bottleAlt(wine);
  const remote = systembolagetImageUrl(wine.image_url, conf.size);
  const [failed, setFailed] = useState(false);
  const showPhoto = Boolean(remote) && !failed;

  return (
    <div className={cn(conf.wrap, className)}>
      {!showPhoto ? (
        <SystembolagetBottlePlaceholder
          className={cn(conf.placeholder, "text-border")}
        />
      ) : null}
      {showPhoto ? (
        <Image
          src={remote!}
          alt={alt}
          width={frame === "card" ? 160 : 47}
          height={frame === "card" ? 300 : 80}
          className={conf.img}
          sizes={
            frame === "card"
              ? "(min-width: 768px) 160px, 130px"
              : "(min-width: 768px) 47px, 38px"
          }
          priority={priority === true}
          loading={priority ? undefined : "lazy"}
          onError={() => setFailed(true)}
        />
      ) : null}
      {styleBadge && frame === "card" ? (
        <span className="absolute bottom-3 left-3 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          {styleBadge}
        </span>
      ) : null}
    </div>
  );
}

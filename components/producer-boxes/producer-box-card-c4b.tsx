import { ApproxShipToPrice } from "@/components/product/approx-ship-to-price";
import { AddProducerBoxButton } from "@/components/producer-boxes/add-producer-box-button";
import type { ProducerBoxAnalyticsLine } from "@/lib/analytics/producer-box-events";
import type { AppLocale } from "@/lib/i18n/locale";
import type { ProducerBoxDirectDisplay } from "@/lib/producer-boxes/direct-display-pricing";
import { formatMoney } from "@/lib/shopping-context/format";
import { cn } from "@/lib/utils";

type Copy = {
  boxPriceExclShipping: string;
  contentsLabel: string;
  contentsBottles: string;
  perBottleLabel: string;
  perBottleValue: string;
  totalInclShippingLabel: string;
  shippingInCheckout: string;
  add: string;
  adding: string;
  added: string;
  unavailable: string;
  seeBottles: string;
};

type Props = {
  boxId: string;
  locale: AppLocale;
  copy: Copy;
  /** Uppercase profile line (e.g. contents summary or producer). */
  profile: string;
  display: ProducerBoxDirectDisplay | null;
  bottleCount: number;
  items: { variantId: string; quantity: number }[] | null;
  analyticsLines: ProducerBoxAnalyticsLine[] | null;
  className?: string;
};

function money(amount: number, locale: AppLocale): string {
  return formatMoney(amount, "SEK", locale, { round: "round" });
}

/**
 * C4b lower card block (below bottle tiles): profile, box price, detail rows, CTA.
 * Totals must come from the same Direct display resolver as checkout.
 */
export function ProducerBoxCardC4b({
  boxId,
  locale,
  copy,
  profile,
  display,
  bottleCount,
  items,
  analyticsLines,
  className,
}: Props) {
  const boxPriceSek = display?.boxPriceSek ?? null;
  const perBottleSek = display?.perBottleApproxSek ?? null;
  const totalSek = display?.totalSek ?? null;
  const shippingComplete = Boolean(display?.shippingComplete && totalSek != null);

  return (
    <div
      className={cn(
        "flex w-full flex-col bg-white px-4 pb-4 pt-4 font-sans md:px-5 md:pt-5",
        className,
      )}
      data-producer-box-c4b={boxId}
    >
      {profile ? (
        <p className="text-[11px] font-medium uppercase leading-4 tracking-[0.08em] text-muted-foreground">
          {profile}
        </p>
      ) : null}

      {boxPriceSek != null ? (
        <div className={cn("flex items-baseline gap-2.5", profile ? "mt-3" : null)}>
          <p className="text-2xl font-medium leading-8 text-foreground tabular-nums">
            <ApproxShipToPrice sek={boxPriceSek}>
              {money(boxPriceSek, locale)}
            </ApproxShipToPrice>
          </p>
          <p className="text-xs font-normal leading-4 text-muted-foreground">
            {copy.boxPriceExclShipping}
          </p>
        </div>
      ) : null}

      <div className="mt-2.5 border-t border-[#bdbdbd]">
        <DetailRow
          label={copy.contentsLabel}
          value={copy.contentsBottles.replace("{count}", String(bottleCount))}
        />
        <DetailRow
          label={copy.perBottleLabel}
          value={
            perBottleSek != null
              ? copy.perBottleValue.replace("{price}", money(perBottleSek, locale))
              : "—"
          }
          valueSek={perBottleSek}
        />
        <DetailRow
          label={copy.totalInclShippingLabel}
          value={
            shippingComplete && totalSek != null
              ? money(totalSek, locale)
              : copy.shippingInCheckout
          }
          valueSek={shippingComplete ? totalSek : null}
          emphasis
        />
      </div>

      <div className="mt-auto">
        <AddProducerBoxButton
          boxId={boxId}
          items={items}
          analyticsLines={analyticsLines}
          label={copy.add}
          pendingLabel={copy.adding}
          addedLabel={copy.added}
          unavailableLabel={copy.unavailable}
          secondaryLink={{
            href: `#box-${boxId}-flaskor`,
            label: copy.seeBottles,
          }}
        />
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  valueSek,
  emphasis,
}: {
  label: string;
  value: string;
  valueSek?: number | null;
  emphasis?: boolean;
}) {
  const valueNode =
    valueSek != null ? (
      <ApproxShipToPrice sek={valueSek}>{value}</ApproxShipToPrice>
    ) : (
      value
    );

  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 border-b border-[#bdbdbd] py-1",
        emphasis && "font-semibold text-foreground",
      )}
    >
      <span
        className={cn(
          "text-[13px] leading-5",
          emphasis ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "tabular-nums",
          emphasis
            ? "text-sm font-semibold leading-5 text-foreground"
            : "text-sm font-normal leading-5 text-foreground",
        )}
      >
        {valueNode}
      </span>
    </div>
  );
}

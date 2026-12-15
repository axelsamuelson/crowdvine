import Link from "next/link";

import {
  pactLinkLabel,
  type PactGuideLink,
} from "@/lib/systembolaget/guide-pact-links";
import type { AppLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

/**
 * Secondary PACT link under the Systembolaget CTA / in table rows.
 * Same tab. Label includes NBSP before → so the arrow never wraps alone.
 * Default left-aligned (table / desktop cards); pass className to center on mobile cards.
 */
export function SystembolagetPactLink({
  link,
  locale,
  className,
}: {
  link: PactGuideLink;
  locale: AppLocale;
  className?: string;
}) {
  const label = pactLinkLabel(link, locale);
  return (
    <Link
      href={link.href}
      className={cn(
        "relative z-10 inline-flex min-h-11 max-w-full items-center justify-start text-left text-[14px] font-medium text-foreground underline underline-offset-4",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2",
        className,
      )}
    >
      <span className="whitespace-normal">{label}</span>
    </Link>
  );
}

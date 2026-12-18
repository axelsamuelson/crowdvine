"use client";

import { SidebarLinks } from "./sidebar/product-sidebar-links";
import { FooterLogoSvg } from "./footer-logo-svg";
import Link from "next/link";
import { SYSTEMBOLAGET_BEST_UPLINK } from "@/lib/guides/systembolaget-list-links";
import {
  grapeIndexPathForLocale,
  grapesDirectoryContentForLocale,
} from "@/lib/i18n/grapes-directory";
import { useTranslations } from "@/lib/hooks/use-translations";
import { useLocalizedPaths } from "@/lib/hooks/use-localized-paths";
import { FooterShoppingContext } from "@/components/market/header-shopping-context";
import { useB2BModeServerHint } from "@/lib/context/b2b-mode-context";
import { DIRTYWINE_CONTACT_EMAIL } from "@/lib/b2b/brand";
import {
  PACT_FOOTER_COMPANY_EMAIL,
  PACT_FOOTER_COMPANY_SEGMENTS,
  PACT_FOOTER_COMPANY_SEP,
  type PactFooterCompanyLocale,
} from "@/lib/pact-footer-company";
import type { SiteLogos } from "@/lib/context/site-logo-provider";

const footerLogoClass =
  "h-[5.5rem] w-auto max-w-[360px] text-background sm:h-28 sm:max-w-[440px] md:h-32 md:max-w-[520px]";

/** ≥4.5:1 on footer bg-foreground (~#0A0A0A); avoid text-muted-foreground. */
const footerCompanyTextClass =
  "text-sm leading-snug text-background/80";

export function Footer({ initialLogos }: { initialLogos?: SiteLogos }) {
  const { t, context } = useTranslations();
  const paths = useLocalizedPaths();
  const isDirtywineSite = useB2BModeServerHint();
  const year = new Date().getFullYear();
  const companyLocale: PactFooterCompanyLocale =
    context.locale === "en" ? "en" : "sv";
  const companySegments = PACT_FOOTER_COMPANY_SEGMENTS[companyLocale];

  return (
    <footer className="bg-background p-sides" data-site-footer="">
      <div className="w-full md:min-h-[420px] p-sides md:p-11 text-background bg-foreground rounded-[12px] flex flex-col justify-between gap-10 max-md:gap-8">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between md:gap-10 lg:gap-16">
            <FooterLogoSvg className={footerLogoClass} initialLogos={initialLogos} />

            <div className="flex min-w-0 flex-col gap-6 sm:flex-row sm:items-start sm:gap-10 lg:gap-14 md:pt-0.5">
              {/* Sticky ATC hides when this nav enters the viewport (never cover Navigation/Guider). */}
              <nav
                aria-labelledby="footer-navigation-label"
                className="shrink-0"
                data-sticky-hide-sentinel=""
              >
                <div className="flex flex-col gap-3">
                  <p
                    id="footer-navigation-label"
                    className="text-sm font-semibold text-background"
                  >
                    {t("home.navigation")}
                  </p>
                  <div className="flex flex-col gap-2">
                    <Link
                      href={paths.home}
                      className="whitespace-nowrap text-sm text-background/70 hover:text-background transition-colors hover:underline"
                    >
                      {t("common.home")}
                    </Link>
                    <Link
                      href={paths.shop}
                      className="whitespace-nowrap text-sm text-background/70 hover:text-background transition-colors hover:underline"
                    >
                      {t("common.shop")}
                    </Link>
                    {isDirtywineSite ? (
                      <a
                        href={`mailto:${DIRTYWINE_CONTACT_EMAIL}`}
                        className="whitespace-nowrap text-sm text-background/70 hover:text-background transition-colors hover:underline"
                      >
                        Kontakt
                      </a>
                    ) : (
                      <>
                        <Link
                          href={grapeIndexPathForLocale(paths.shop.startsWith("/wine") ? "en" : "sv")}
                          prefetch={false}
                          className="whitespace-nowrap text-sm text-background/70 hover:text-background transition-colors hover:underline"
                        >
                          {grapesDirectoryContentForLocale(paths.shop.startsWith("/wine") ? "en" : "sv").linkLabel}
                        </Link>
                        <Link
                          href={paths.about}
                          className="whitespace-nowrap text-sm text-background/70 hover:text-background transition-colors hover:underline"
                        >
                          {t("common.about")}
                        </Link>
                        <Link
                          href="/profile"
                          className="whitespace-nowrap text-sm text-background/70 hover:text-background transition-colors hover:underline"
                        >
                          {t("common.profile")}
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </nav>

              {!isDirtywineSite ? (
                <nav aria-labelledby="footer-guides-label" className="min-w-0">
                  <div className="flex flex-col gap-3">
                    <p
                      id="footer-guides-label"
                      className="text-sm font-semibold text-background"
                    >
                      {paths.shop.startsWith("/wine") ? "Guides" : "Guider"}
                    </p>
                    <div className="flex flex-col gap-2">
                      {paths.shop.startsWith("/wine") ? (
                        <>
                          <Link
                            href="/guides"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            All guides
                          </Link>
                          <Link
                            href="/guides/worlds-best-natural-wine-producers"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            100 best producers
                          </Link>
                          <Link
                            href="/guides/worlds-best-natural-wines"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            100 best wines
                          </Link>
                          <Link
                            href="/guides/what-is-natural-wine"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            What is natural wine?
                          </Link>
                        </>
                      ) : (
                        <>
                          <Link
                            href="/guider"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Alla guider
                          </Link>
                          <Link
                            href="/guider/varldens-basta-naturvinsproducenter"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            100 bästa producenterna
                          </Link>
                          <Link
                            href="/guider/varldens-basta-naturviner"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            100 bästa vinerna
                          </Link>
                          <Link
                            href="/guider/basta-naturvinerna-pa-systembolaget"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            {SYSTEMBOLAGET_BEST_UPLINK.anchor.sv}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </nav>
              ) : null}

              {isDirtywineSite ? (
                <nav aria-labelledby="footer-legal-label" className="min-w-0">
                  <div className="flex flex-col gap-3">
                    <p
                      id="footer-legal-label"
                      className="text-sm font-semibold text-background"
                    >
                      Juridik
                    </p>
                    <div className="flex flex-col gap-2">
                      <Link
                        href="/integritetspolicy"
                        className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                      >
                        Integritetspolicy
                      </Link>
                    </div>
                  </div>
                </nav>
              ) : (
                <nav aria-labelledby="footer-legal-label" className="min-w-0">
                  <div className="flex flex-col gap-3">
                    <p
                      id="footer-legal-label"
                      className="text-sm font-semibold text-background"
                    >
                      {paths.shop.startsWith("/wine") ? "Legal" : "Juridik"}
                    </p>
                    <div className="flex flex-col gap-2">
                      {paths.shop.startsWith("/wine") ? (
                        <>
                          <Link
                            href="/terms"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Terms of purchase
                          </Link>
                          <Link
                            href="/privacy"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Privacy policy
                          </Link>
                          <Link
                            href="/cookie-policy"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Cookies
                          </Link>
                        </>
                      ) : (
                        <>
                          <Link
                            href="/villkor"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Köpvillkor
                          </Link>
                          <Link
                            href="/integritetspolicy"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Integritetspolicy
                          </Link>
                          <Link
                            href="/cookies"
                            className="text-sm text-background/70 hover:text-background transition-colors hover:underline"
                          >
                            Cookies
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </nav>
              )}

              {!isDirtywineSite ? (
                <div className="flex shrink-0 items-start sm:ml-auto">
                  <FooterShoppingContext />
                </div>
              ) : null}
            </div>
          </div>

          <span className="italic font-semibold text-background/80 md:hidden">
            {t("home.tagline")}
          </span>
        </div>

        <div className="flex flex-col gap-4">
          {!isDirtywineSite ? (
            <p
              className={footerCompanyTextClass}
              data-testid="pact-footer-company"
            >
              {/*
                Below md: three lines, no · between lines.
                md+: one line joined with " · ".
                Single DOM text — separators are hidden md:inline, not duplicated.
              */}
              <span className="block md:inline">{companySegments[0]}</span>
              <span className="hidden md:inline">
                {PACT_FOOTER_COMPANY_SEP}
              </span>
              <span className="block md:inline">{companySegments[1]}</span>
              <span className="hidden md:inline">
                {PACT_FOOTER_COMPANY_SEP}
              </span>
              <span className="block md:inline">
                {companySegments[2]}
                {PACT_FOOTER_COMPANY_SEP}
                <a
                  href={`mailto:${PACT_FOOTER_COMPANY_EMAIL}`}
                  className="text-background/80 hover:text-background transition-colors hover:underline"
                >
                  {PACT_FOOTER_COMPANY_EMAIL}
                </a>
              </span>
            </p>
          ) : null}

          <div className="flex justify-between max-md:flex-col max-md:gap-6">
            <SidebarLinks
              className="max-w-[450px] w-full max-md:flex-col"
              size="base"
              invert
              omitMailto={!isDirtywineSite}
            />
            <div className="flex items-center gap-4 max-md:flex-col max-md:items-start max-md:gap-3">
              <p className="text-base text-background/60">
                {t("home.allRightsReserved", { year })}
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

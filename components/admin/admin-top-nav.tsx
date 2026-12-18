"use client";

import Link from "next/link";
import { useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, PanelLeft } from "lucide-react";
import { AdminBreadcrumbDetailContext } from "@/components/admin/admin-breadcrumb-detail-context";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useAdminNavVisibility } from "@/lib/admin/admin-nav-visibility-context";

interface AdminTopNavProps {
  userEmail: string;
  onSignOut: () => void;
}

function AvatarButton({
  userEmail,
  ...props
}: {
  userEmail: string;
} & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="focus:outline-none flex items-center gap-2 p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-[#1F1F23] transition-colors"
      {...props}
    >
      <div className="h-8 w-8 rounded-full bg-gray-200 dark:bg-[#1F1F23] flex items-center justify-center ring-2 ring-gray-200 dark:ring-[#2B2B30]">
        <span className="text-gray-700 dark:text-gray-300 font-medium text-sm">
          {userEmail.charAt(0).toUpperCase()}
        </span>
      </div>
    </button>
  );
}

/** Tydliga etiketter för vanliga admin-segment (UUID:er m.m. lämnas som korta stubbar). */
const SEGMENT_LABELS: Record<string, string> = {
  analytics: "Analys",
  tratt: "Tratt och kassa",
  kanaler: "Kanaler",
  marknader: "Marknader",
  produkter: "Produkter",
  releaser: "Releaser och anteckningar",
  datakvalitet: "Datakvalitet",
  links: "UTM-länkbyggare",
  reports: "Rapporter",
  operations: "Drift",
  projects: "Projekt",
  tasks: "Uppgifter",
  objectives: "Delmål",
  goals: "Mål",
  "my-work": "Min arbetsyta",
  "strategy-map": "Strategikarta",
  "menu-extraction": "Menyextraktion",
  content: "Sajtinnehåll",
  images: "Bilder",
  "home-concepts": "Home concepts",
  rabattkoder: "Rabattkoder",
  "exkluderade-profiler": "Exkluderade profiler",
  finance: "Finans",
  utfall: "Utfall",
  prisscenarier: "Prisscenarier",
  "fulfillment-costs": "Fulfillment-kostnader",
  seo: "SEO",
  "domain-authority": "Domain authority",
  "b2c-orders": "B2C-ordrar",
  "b2b-orders": "B2B-ordrar",
  "b2b-inquiries": "B2B-förfrågningar",
  producers: "Producenter",
  kallor: "Källor",
  wines: "Viner",
  "wine-tastings": "Vinprovningar",
  "price-sources": "Konkurrentpriser",
  "geo-zones": "Vinzoner & leverans",
  "shipping-regions": "Fraktregioner",
  freight: "Fraktalternativ",
  zones: "Upphämtningszoner",
  pallets: "Pallar",
  settings: "Inställningar",
  new: "Ny",
  edit: "Redigera",
  b2b: "B2B Dirty Wine",
  users: "Användare",
  business: "Företagskonton",
  memberships: "Medlemskap",
  "access-control": "Åtkomstkontroll",
  "producer-boxes": "Producentlådor",
  systembolaget: "Systembolaget",
  email: "E-post",
  "wine-search": "Hitta vin",
  status: "Status",
};

function looksLikeUuid(seg: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    seg
  );
}

function inferResourceLabelForIdSegment(
  prevSegment: string | undefined,
  seg: string
): string | null {
  if (!prevSegment || !looksLikeUuid(seg)) return null;
  switch (prevSegment) {
    case "tasks":
      return "Task";
    case "projects":
      return "Projekt";
    case "objectives":
      return "Objective";
    case "goals":
      return "Goal";
    case "b2c-orders":
      return "Order";
    case "producers":
      return "Producent";
    case "wines":
      return "Vin";
    case "pallets":
      return "Pall";
    default:
      return null;
  }
}

function titleizeSegment(seg: string): string {
  return seg
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

function normalizePath(p: string): string {
  if (p.length > 1 && p.endsWith("/")) return p.slice(0, -1);
  return p;
}

function getBreadcrumbs(
  pathname: string,
  detailOverride: { path: string; title: string } | null
): { label: string; href: string }[] {
  const norm = normalizePath(pathname);
  /** Endast på själva översikt-root ska "Översikt" visas. */
  if (norm === "/admin") {
    return [
      { label: "CrowdVine", href: "/admin" },
      { label: "Översikt", href: "/admin" },
    ];
  }

  /** Driftöversikt leaf — avoid «Drift» twice when segment maps to group name. */
  if (norm === "/admin/operations") {
    return [
      { label: "CrowdVine", href: "/admin" },
      { label: "Driftöversikt", href: "/admin/operations" },
    ];
  }

  /** Analys översikt — show leaf title under Analys. */
  if (norm === "/admin/analytics") {
    return [
      { label: "CrowdVine", href: "/admin" },
      { label: "Analys", href: "/admin/analytics" },
      { label: "Översikt", href: "/admin/analytics" },
    ];
  }

  const segments = pathname.replace(/^\/admin\/?/, "").split("/").filter(Boolean);
  const crumbs: { label: string; href: string }[] = [
    { label: "CrowdVine", href: "/admin" },
  ];
  let href = "/admin";
  let prev: string | undefined;
  for (const seg of segments) {
    href += `/${seg}`;
    const mapped = SEGMENT_LABELS[seg];
    const inferred = inferResourceLabelForIdSegment(prev, seg);
    const label =
      mapped ?? inferred ?? titleizeSegment(seg);
    crumbs.push({ label, href });
    prev = seg;
  }

  if (
    detailOverride &&
    crumbs.length > 0 &&
    normalizePath(detailOverride.path) === norm
  ) {
    const last = crumbs[crumbs.length - 1];
    crumbs[crumbs.length - 1] = {
      ...last,
      label: detailOverride.title,
    };
  }

  return crumbs;
}

export function AdminTopNav({ userEmail, onSignOut }: AdminTopNavProps) {
  const pathname = usePathname();
  const { navHidden, setNavHidden } = useAdminNavVisibility();
  const [menuOpen, setMenuOpen] = useState(false);
  // Mount Radix menu only on the client. ThemeToggle returns null until mounted,
  // which shifts useId ordering and made DropdownMenuTrigger's radix id mismatch
  // SSR vs CSR (Next.js "1 Issue" hydration badge on /admin).
  const [menuMounted, setMenuMounted] = useState(false);
  useEffect(() => {
    setMenuMounted(true);
  }, []);
  const detailCtx = useContext(AdminBreadcrumbDetailContext);
  const breadcrumbs = useMemo(
    () => getBreadcrumbs(pathname, detailCtx?.detail ?? null),
    [pathname, detailCtx?.detail]
  );

  return (
    <nav className="flex h-full items-center justify-between bg-transparent px-2 sm:px-6">
      <div className="font-medium text-sm hidden min-w-0 flex-1 sm:flex sm:flex-wrap sm:items-center sm:gap-x-1 sm:pr-4">
        {navHidden ? (
          <button
            type="button"
            className="mr-2 hidden h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 lg:inline-flex dark:hover:bg-zinc-800 dark:hover:text-white"
            aria-label="Visa menyn"
            title="Visa menyn"
            onClick={() => setNavHidden(false)}
          >
            <PanelLeft className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {breadcrumbs.map((item, index) => (
          <div key={item.href + index} className="flex min-w-0 items-center">
            {index > 0 && (
              <ChevronRight className="mx-1 h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" />
            )}
            {index < breadcrumbs.length - 1 ? (
              <Link
                href={item.href}
                className="shrink-0 text-gray-700 transition-colors hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-100"
              >
                {item.label}
              </Link>
            ) : (
              <span className="min-w-0 break-words text-gray-900 dark:text-gray-100">
                {item.label}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 sm:gap-4 ml-auto">
        <ThemeToggle />
        {menuMounted ? (
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <AvatarButton userEmail={userEmail} />
            </DropdownMenuTrigger>
            {/*
              Mount portal content only while open. Radix portals SSR in-place but
              client-portals to document.body, which shifts the admin shell tree.
            */}
            {menuOpen ? (
              <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="w-72 bg-white dark:bg-[#0F0F12] border border-gray-200 dark:border-[#1F1F23] rounded-lg shadow-lg"
              >
                <div className="p-3 border-b border-gray-100 dark:border-[#1F1F23]">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                    {userEmail}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Admin</p>
                </div>
                <div className="p-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-gray-700 dark:text-gray-300"
                    onClick={onSignOut}
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Logga ut
                  </Button>
                </div>
              </DropdownMenuContent>
            ) : null}
          </DropdownMenu>
        ) : (
          <AvatarButton userEmail={userEmail} aria-hidden="true" tabIndex={-1} />
        )}
      </div>
    </nav>
  );
}

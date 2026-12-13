/** Wrapper class — pair with rules in app/globals.css (.admin-form-fields). */
export const ADMIN_FORM_FIELDS_CLASS = "admin-form-fields";

export const ADMIN_FIELD_CLASS =
  "border-gray-200 bg-white text-gray-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";

/** Chips / badges inside admin forms (e.g. selected grape varieties). */
export const ADMIN_BADGE_CLASS = ADMIN_FIELD_CLASS;

export const ADMIN_LABEL_CLASS = "text-gray-700 dark:text-zinc-300";

export const ADMIN_HELP_TEXT_CLASS =
  "text-xs text-gray-500 dark:text-zinc-400";

/** Primary action on dark admin surfaces (Spara, etc.). */
export const ADMIN_PRIMARY_BUTTON_CLASS =
  "rounded-lg bg-white text-stone-900 hover:bg-stone-100";

/** Primary action on light admin pages (guide §6): Skapa rapport, Spara. */
export const ADMIN_PAGE_PRIMARY_BUTTON_CLASS =
  "rounded-lg text-xs font-medium bg-gray-900 text-white hover:bg-gray-800 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200";

/** Outline / secondary on dark admin surfaces. */
export const ADMIN_OUTLINE_BUTTON_CLASS =
  "rounded-lg border-gray-200 text-gray-900 hover:bg-gray-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700";

/**
 * White outline secondary for Analytics Rapporter (mockup 1).
 * Explicit bg-white so shadcn outline does not pick admin `--background` gray.
 * Reports pages only — do not use on other admin screens.
 */
export const ADMIN_REPORTS_OUTLINE_BUTTON_CLASS =
  "rounded-lg border border-gray-200 !bg-white text-xs font-medium text-gray-900 hover:!bg-gray-50 dark:border-[#1F1F23] dark:!bg-[#0F0F12] dark:text-zinc-100 dark:hover:!bg-zinc-900";

export const ADMIN_TOGGLE_ROW_CLASS =
  "admin-toggle-row flex items-center justify-between";

/** Green = on/active, red = off/inactive (shop visibility, pallet stock, etc.). */
export const ADMIN_ACTIVE_SWITCH_CLASS =
  "data-[state=checked]:bg-emerald-600 dark:data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-red-500 dark:data-[state=unchecked]:bg-red-600";

/** Green = on/active, gray = off (optional boosts / non-critical toggles). */
export const ADMIN_NEUTRAL_SWITCH_CLASS =
  "data-[state=checked]:bg-emerald-600 dark:data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-gray-300 dark:data-[state=unchecked]:bg-zinc-600";

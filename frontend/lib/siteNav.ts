/** Shared top nav destinations (site rewrite PR1 — spec items 6, 13). */

export const SITE_NAV_ITEMS = [
  { id: "map", href: "/", label: "Map" },
  { id: "about", href: "/about", label: "About" },
  { id: "how", href: "/methodology", label: "How it works" },
  { id: "data", href: "/data", label: "Data & sources" },
  { id: "developers", href: "/developers", label: "Get the data" },
] as const;

export type SiteNavId = (typeof SITE_NAV_ITEMS)[number]["id"];

/**
 * LABEL-IN-NAME-1: the brand link is named by its visible text plus a hidden
 * suffix, so the name contains what sighted users see (WCAG 2.5.3).
 */
export const BRAND_WORDMARK = "Scot-LAND";
export const BRAND_TAGLINE = "Land value we all create";
export const BRAND_HIDDEN_SUFFIX = "(home page)";
export const BRAND_ACCESSIBLE_NAME =
  "Scot-LAND Land value we all create (home page)";

/** Exact research-estimate banner (once per page). */
export const RESEARCH_BANNER_LEAD = "Research estimate.";

export const RESEARCH_BANNER_BODY =
  "Annual Ground Rent figures are not shown. They are not a bill or an official valuation.";

export const RESEARCH_BANNER_TEXT = `${RESEARCH_BANNER_LEAD} ${RESEARCH_BANNER_BODY}`;

/**
 * Muted estimate line on the map place card when a rent figure is shown
 * (FRONTEND-BATCH-4 / MAP-HINTS-OFF-1). Tests assert this constant.
 */
export const PLACE_CARD_ESTIMATE_LINE =
  "Research estimate, not a bill or an official valuation.";

/** Map search placeholder / label / title (CARD-CLARITY-31OCT-1A). */
export const SEARCH_PLACEHOLDER = "Search a postcode, or tap the map";

/** Screen-reader hint for the map search input (visible hint removed). */
export const SEARCH_HINT_SR =
  "Type a postcode or place name, or tap the map.";
/** SW-016 collapsed strip (≤768px) — exact one-line copy including expand cue. */
export const RESEARCH_BANNER_STRIP_COLLAPSED =
  "Research estimate. Not a bill or an official valuation. More";

/** /methodology only — includes approved "experimental" sentence. */
export const METHODOLOGY_RESEARCH_BANNER_BODY =
  "Scot-LAND is experimental. Annual Ground Rent figures are not shown. They are not a bill or an official valuation.";

export const METHODOLOGY_RESEARCH_BANNER_TEXT = `${RESEARCH_BANNER_LEAD} ${METHODOLOGY_RESEARCH_BANNER_BODY}`;

/** SKIP-LINK-1: first focusable control on content pages (to the page content). */
export const SKIP_TO_CONTENT_LABEL = "Skip to content";

/** SKIP-LINK-1: first focusable control on the map (to the search input). */
export const SKIP_TO_SEARCH_LABEL = "Skip to search";

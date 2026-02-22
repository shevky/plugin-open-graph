import { plugin } from "@shevky/base";

export const PLUGIN_NAME = "shevky-open-graph";

export const DEFAULT_OG_TYPE = "website";
export const DEFAULT_TWITTER_CARD = "summary_large_image";
export const DEFAULT_SEARCH_ACTION_TARGET = "/?q={search_term_string}";
export const DEFAULT_SEARCH_QUERY_INPUT = "required name=search_term_string";
export const FALLBACK_OWNER = "-";

export const SOCIAL_PROFILE_KEYS = [
  "devto",
  "facebook",
  "github",
  "instagram",
  "linkedin",
  "mastodon",
  "medium",
  "stackoverflow",
  "substack",
  "tiktok",
  "x",
  "youtube",
];

export const COLLECTION_DESCRIPTION_KEYS = {
  [plugin.collection.TAG]: "seo.collections.tag.description",
  [plugin.collection.CATEGORY]: "seo.collections.category.description",
  [plugin.collection.SERIES]: "seo.collections.series.description",
};

export const DEFAULT_PLUGIN_CONFIG = {
  twitterSite: "",
  defaultTwitterCard: DEFAULT_TWITTER_CARD,
  defaultImage: "",
  force: false,
  siteName: "",
  exposePageMeta: true,
  enableSearchAction: null,
  searchActionTarget: DEFAULT_SEARCH_ACTION_TARGET,
  searchActionQueryInput: DEFAULT_SEARCH_QUERY_INPUT,
};

/** @type {Record<string, string>} */
export const FALLBACK_ROLES = { tr: "-", en: "-" };
/** @type {Record<string, string>} */
export const FALLBACK_QUOTES = { tr: "-", en: "-" };
/** @type {Record<string, string>} */
export const FALLBACK_TITLES = { tr: "-", en: "-" };
/** @type {Record<string, string>} */
export const FALLBACK_DESCRIPTIONS = { tr: "-", en: "-" };

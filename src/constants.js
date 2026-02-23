import { plugin } from "@shevky/base";

export const PLUGIN_NAME = "shevky-open-graph";

export const DEFAULT_OG_TYPE = "website";
export const DEFAULT_TWITTER_CARD = "summary_large_image";
export const DEFAULT_SEARCH_ACTION_TARGET = "/?q={search_term_string}";
export const DEFAULT_SEARCH_QUERY_INPUT = "required name=search_term_string";
export const DEFAULT_VALUES = Object.freeze({
  boolean: false,
  number: -1,
  string: "-",
});
export const FALLBACK_OWNER = DEFAULT_VALUES.string;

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
  force: DEFAULT_VALUES.boolean,
  siteName: "",
  publisherType: "person",
  jobCategoryTokens: ["job", "jobs", "ilan", "is-ilani", "kariyer"],
  jobUrlTokens: ["/job/", "job-", "is-ilani", "ilan"],
  faqItemsPaths: [],
  newsItemsPaths: [],
  questionCount: DEFAULT_VALUES.number,
  jobValidThroughDays: 60,
  localityCountryTokens: [
    "tr",
    "turkey",
    "turkiye",
    "türkiye",
    "turkei",
    "turchia",
  ],
  contact: null,
  exposePageMeta: true,
  enableSearchAction: null,
  searchActionTarget: DEFAULT_SEARCH_ACTION_TARGET,
  searchActionQueryInput: DEFAULT_SEARCH_QUERY_INPUT,
};

/** @type {Record<string, string>} */
export const FALLBACK_ROLES = {
  tr: DEFAULT_VALUES.string,
  en: DEFAULT_VALUES.string,
};
/** @type {Record<string, string>} */
export const FALLBACK_QUOTES = {
  tr: DEFAULT_VALUES.string,
  en: DEFAULT_VALUES.string,
};
/** @type {Record<string, string>} */
export const FALLBACK_TITLES = {
  tr: DEFAULT_VALUES.string,
  en: DEFAULT_VALUES.string,
};
/** @type {Record<string, string>} */
export const FALLBACK_DESCRIPTIONS = {
  tr: DEFAULT_VALUES.string,
  en: DEFAULT_VALUES.string,
};

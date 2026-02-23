import { format } from "@shevky/base";

import {
  DEFAULT_OG_TYPE,
  DEFAULT_PLUGIN_CONFIG,
  DEFAULT_SEARCH_ACTION_TARGET,
  DEFAULT_SEARCH_QUERY_INPUT,
  DEFAULT_TWITTER_CARD,
} from "./constants.js";
import helper from "./helpers.js";
import resolver from "./structured/index.js";

/** @param {unknown} value */
function isPlaceholderText(value) {
  const text = format.pickFirstText(value).trim();
  return !text || /^-+$/.test(text);
}

/** @param {...unknown} values */
function pickFirstMeaningfulText(...values) {
  for (const value of values) {
    const text = format.pickFirstText(value);
    if (!isPlaceholderText(text)) {
      return text;
    }
  }

  return "";
}

/** @param {unknown} value */
function normalizePublisherType(value) {
  return format.pickFirstText(value).toLowerCase() === "organization"
    ? "organization"
    : "person";
}

/** @param {unknown} value */
function normalizeTokenList(value) {
  if (Array.isArray(value)) {
    return format.normalizeStringArray(value);
  }

  const text = format.pickFirstText(value);
  if (!text) {
    return [];
  }

  return format.normalizeStringArray(text.split(/[,|;]/g));
}

/** @param {unknown} value */
function normalizeContactConfig(value) {
  const record = format.toRecord(value);
  return record ? { ...record } : null;
}

/** @param {unknown} value */
function normalizeQuestionCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return DEFAULT_PLUGIN_CONFIG.questionCount;
  }

  const rounded = Math.round(num);
  return rounded > 0 ? rounded : DEFAULT_PLUGIN_CONFIG.questionCount;
}

/** @param {unknown} value */
function normalizeDayCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return DEFAULT_PLUGIN_CONFIG.jobValidThroughDays;
  }

  const rounded = Math.round(num);
  return rounded > 0 ? rounded : DEFAULT_PLUGIN_CONFIG.jobValidThroughDays;
}

function buildPageMeta(
  front,
  derived,
  lang,
  slug,
  config,
  pluginConfig,
  runtimeData,
) {
  const runtimeI18n = helper.getRuntimeI18n();
  const baseUrl = format.pickFirstText(config?.identity?.url);
  const frontTwitter = format.toRecord(front?.twitter, {});

  const canonicalUrl = format.resolveUrl(
    front.canonical ?? helper.defaultCanonical(lang, slug, baseUrl),
    baseUrl,
  );

  const pageTitleSource = helper.resolvePageTitle(front);
  const { ogLocale, altLocales } = helper.resolveOgLocales(front, lang);
  const schemaType = helper.resolveSchemaType(front, derived);
  const collectionDescription =
    schemaType === "collection"
      ? helper.resolveCollectionDescription(front, lang)
      : "";
  const notFoundPage = schemaType === "not-found";
  const resolvedDescription = format.pickFirstText(
    front.description,
    collectionDescription,
  );

  const coverSource = helper.resolveCoverSource(front, {
    defaultImage: format.pickFirstText(
      pluginConfig.defaultImage,
      config?.seo?.defaultImage,
    ),
  });
  const ogImage = format.resolveUrl(coverSource, baseUrl);
  const twitterImage = format.resolveUrl(coverSource, baseUrl);

  const alternates = helper.buildAlternateUrlMap(front, lang, canonicalUrl, baseUrl);
  const alternateLinks = helper.buildAlternateLinkList(alternates);

  const { structuredData, isArticle } = resolver.resolve(
    front,
    lang,
    canonicalUrl,
    ogImage,
    derived,
    config,
    pluginConfig,
    runtimeData,
  );

  const ogType = front.ogType ?? (isArticle ? "article" : DEFAULT_OG_TYPE);
  const twitterSite = format.pickFirstText(
    frontTwitter?.site,
    front.twitterSite,
    pluginConfig.twitterSite,
  );
  const defaultRobots = notFoundPage ? "noindex, nofollow" : "index,follow";

  return {
    title: pageTitleSource,
    description: resolvedDescription,
    robots: front.robots ?? defaultRobots,
    canonical: canonicalUrl,
    alternates,
    alternateLinks,
    og: {
      title: front.ogTitle ?? pageTitleSource,
      description: resolvedDescription,
      type: ogType,
      url: canonicalUrl,
      image: ogImage,
      siteName: pickFirstMeaningfulText(
        pluginConfig.siteName,
        runtimeI18n.t(lang, "site.title", ""),
        config?.identity?.name,
        config?.identity?.title,
        config?.identity?.author,
      ),
      locale: front.ogLocale ?? ogLocale,
      altLocale: altLocales,
    },
    twitter: {
      card: front.twitterCard ?? pluginConfig.defaultTwitterCard,
      title: front.twitterTitle ?? pageTitleSource,
      description: resolvedDescription,
      image: twitterImage,
      url: canonicalUrl,
      ...(twitterSite ? { site: twitterSite } : {}),
    },
    structuredData,
  };
}

/** @param {unknown} input */
function normalizePluginConfig(input) {
  if (!format.isObject(input)) {
    return { ...DEFAULT_PLUGIN_CONFIG };
  }

  const source = /** @type {Record<string, unknown>} */ (input);
  const publisherType = normalizePublisherType(
    format.pickFirstText(source.publisherType, source.plublisherType),
  );
  const enableSearchAction = Object.prototype.hasOwnProperty.call(
    source,
    "enableSearchAction",
  )
    ? format.boolean(source.enableSearchAction)
    : null;
  const hasJobCategoryTokens = Object.prototype.hasOwnProperty.call(
    source,
    "jobCategoryTokens",
  );
  const hasJobUrlTokens = Object.prototype.hasOwnProperty.call(
    source,
    "jobUrlTokens",
  );
  const hasLocalityCountryTokens = Object.prototype.hasOwnProperty.call(
    source,
    "localityCountryTokens",
  );
  const hasFaqItemsPaths =
    Object.prototype.hasOwnProperty.call(source, "faqItemsPaths") ||
    Object.prototype.hasOwnProperty.call(source, "faqItemsPath");
  const faqItemsPathSource = Object.prototype.hasOwnProperty.call(
    source,
    "faqItemsPaths",
  )
    ? source.faqItemsPaths
    : source.faqItemsPath;
  const hasNewsItemsPaths =
    Object.prototype.hasOwnProperty.call(source, "newsItemsPaths") ||
    Object.prototype.hasOwnProperty.call(source, "newsItemsPath");
  const newsItemsPathSource = Object.prototype.hasOwnProperty.call(
    source,
    "newsItemsPaths",
  )
    ? source.newsItemsPaths
    : source.newsItemsPath;
  const hasQuestionCount = Object.prototype.hasOwnProperty.call(
    source,
    "questionCount",
  );
  const hasJobValidThroughDays = Object.prototype.hasOwnProperty.call(
    source,
    "jobValidThroughDays",
  );
  const hasContactConfig = Object.prototype.hasOwnProperty.call(source, "contact");

  return {
    ...DEFAULT_PLUGIN_CONFIG,
    twitterSite: format.pickFirstText(source.twitterSite),
    defaultTwitterCard:
      format.pickFirstText(source.defaultTwitterCard) || DEFAULT_TWITTER_CARD,
    defaultImage: format.pickFirstText(source.defaultImage),
    force: Boolean(source.force),
    siteName: format.pickFirstText(source.siteName),
    publisherType,
    ...(hasJobCategoryTokens
      ? { jobCategoryTokens: normalizeTokenList(source.jobCategoryTokens) }
      : {}),
    ...(hasJobUrlTokens
      ? { jobUrlTokens: normalizeTokenList(source.jobUrlTokens) }
      : {}),
    ...(hasLocalityCountryTokens
      ? { localityCountryTokens: normalizeTokenList(source.localityCountryTokens) }
      : {}),
    ...(hasFaqItemsPaths
      ? { faqItemsPaths: normalizeTokenList(faqItemsPathSource) }
      : {}),
    ...(hasNewsItemsPaths
      ? { newsItemsPaths: normalizeTokenList(newsItemsPathSource) }
      : {}),
    ...(hasQuestionCount
      ? { questionCount: normalizeQuestionCount(source.questionCount) }
      : {}),
    ...(hasJobValidThroughDays
      ? { jobValidThroughDays: normalizeDayCount(source.jobValidThroughDays) }
      : {}),
    ...(hasContactConfig ? { contact: normalizeContactConfig(source.contact) } : {}),
    exposePageMeta: source.exposePageMeta !== false,
    enableSearchAction,
    searchActionTarget:
      format.pickFirstText(source.searchActionTarget) ||
      DEFAULT_SEARCH_ACTION_TARGET,
    searchActionQueryInput:
      format.pickFirstText(source.searchActionQueryInput) ||
      DEFAULT_SEARCH_QUERY_INPUT,
  };
}

/** @param {Record<string, any>} front @param {string} key @param {any} value @param {boolean} force */
function upsertValue(front, key, value, force) {
  if (force || front[key] == null || front[key] === "") {
    front[key] = value;
  }
}

/**
 * @param {Record<string, any>} front
 * @param {any} pageMeta
 * @param {string} lang
 * @param {{ force: boolean, twitterSite: string, exposePageMeta: boolean }} pluginConfig
 */
function applyMeta(front, pageMeta, lang, pluginConfig) {
  const currentOg = format.isObject(front.og) ? front.og : {};
  const currentTwitter = format.isObject(front.twitter) ? front.twitter : {};
  const currentAltLocale = format.toLocaleArray(currentOg.altLocale);
  const altLocale =
    currentAltLocale.length > 0
      ? currentAltLocale
      : format.toLocaleArray(pageMeta.og.altLocale);

  front.og = {
    ...currentOg,
    type: format.pickFirstText(currentOg.type, pageMeta.og.type),
    siteName: format.pickFirstText(currentOg.siteName, pageMeta.og.siteName),
    title: format.pickFirstText(currentOg.title, pageMeta.og.title),
    description: format.pickFirstText(
      currentOg.description,
      pageMeta.og.description,
    ),
    image: format.pickFirstText(currentOg.image, pageMeta.og.image),
    secureUrl: format.pickFirstText(currentOg.secureUrl, pageMeta.og.image),
    imageSecureUrl: format.pickFirstText(
      currentOg.imageSecureUrl,
      pageMeta.og.image,
    ),
    url: format.pickFirstText(currentOg.url, pageMeta.og.url),
    locale: format.pickFirstText(currentOg.locale, pageMeta.og.locale),
    altLocale,
  };

  front.twitter = {
    ...currentTwitter,
    card: format.pickFirstText(currentTwitter.card, pageMeta.twitter.card),
    title: format.pickFirstText(currentTwitter.title, pageMeta.twitter.title),
    description: format.pickFirstText(
      currentTwitter.description,
      pageMeta.twitter.description,
    ),
    image: format.pickFirstText(currentTwitter.image, pageMeta.twitter.image),
    url: format.pickFirstText(currentTwitter.url, pageMeta.twitter.url),
    site: format.pickFirstText(
      currentTwitter.site,
      pageMeta.twitter.site,
      pluginConfig.twitterSite,
    ),
  };

  front.structuredData = helper.normalizeStructuredData(
    front.structuredData || pageMeta.structuredData,
  );

  if (pluginConfig.exposePageMeta) {
    front.pageMeta = {
      ...pageMeta,
      og: front.og,
      twitter: front.twitter,
      structuredData: front.structuredData,
    };
  }

  upsertValue(front, "metaTitle", pageMeta.title, pluginConfig.force);
  upsertValue(front, "description", pageMeta.description, pluginConfig.force);
  upsertValue(front, "robots", pageMeta.robots, pluginConfig.force);
  upsertValue(front, "canonical", pageMeta.canonical, pluginConfig.force);

  upsertValue(front, "ogType", front.og.type, pluginConfig.force);
  upsertValue(front, "ogTitle", front.og.title, pluginConfig.force);
  upsertValue(front, "ogLocale", front.og.locale, pluginConfig.force);
  upsertValue(front, "ogAltLocale", front.og.altLocale, pluginConfig.force);

  upsertValue(front, "twitterCard", front.twitter.card, pluginConfig.force);
  upsertValue(front, "twitterTitle", front.twitter.title, pluginConfig.force);

  if (!format.hasText(front.lang)) {
    front.lang = lang;
  }
}

const API = {
  build: buildPageMeta,
  normalizeConfig: normalizePluginConfig,
  apply: applyMeta,
};

export default API;

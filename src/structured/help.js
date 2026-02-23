import { format } from "@shevky/base";

import { DEFAULT_VALUES } from "../constants.js";
import helper from "../helpers.js";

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

/** @param {{ publisherType?: string }} pluginConfig */
function resolvePublisherType(pluginConfig) {
  return format.pickFirstText(pluginConfig?.publisherType).toLowerCase() ===
    "organization"
    ? "organization"
    : "person";
}

function resolveOrganizationLogoObject(config, baseUrl, websiteUrl) {
  const source = format.pickFirstText(config?.identity?.profileImage);
  if (!source) {
    return null;
  }

  const url = format.resolveUrl(source, baseUrl);
  if (!url) {
    return null;
  }

  const width = format.toPositiveInteger(
    config?.identity?.logoWidth ??
      config?.identity?.profileImageWidth ??
      config?.identity?.imageWidth,
  );
  const height = format.toPositiveInteger(
    config?.identity?.logoHeight ??
      config?.identity?.profileImageHeight ??
      config?.identity?.imageHeight,
  );
  const caption = pickFirstMeaningfulText(
    config?.identity?.logoAlt,
    config?.identity?.profileImageAlt,
    config?.identity?.imageAlt,
  );

  return {
    "@type": "ImageObject",
    "@id": helper.buildEntityId(websiteUrl, "logo"),
    url,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(caption ? { caption } : {}),
  };
}

/**
 * @param {unknown} source
 * @param {Array<unknown>} target
 */
function pushFaqSource(source, target) {
  if (Array.isArray(source)) {
    source.forEach((entry) => target.push(entry));
    return;
  }

  const record = format.toRecord(source);
  if (!record) {
    return;
  }

  const hasEntryShape = [
    "question",
    "q",
    "name",
    "title",
    "headline",
    "answer",
    "a",
    "text",
    "content",
    "description",
    "acceptedAnswer",
  ].some((key) => Object.prototype.hasOwnProperty.call(record, key));
  if (hasEntryShape) {
    target.push(record);
    return;
  }

  Object.entries(record).forEach(([question, answer]) => {
    target.push({ question, answer });
  });
}

/** @param {unknown} value */
function normalizeFaqPathList(value) {
  if (Array.isArray(value)) {
    return format.uniqueStringArray(value);
  }

  const text = format.pickFirstText(value);
  if (!text) {
    return [];
  }

  return format.uniqueStringArray(text.split(/[,|;]/g));
}

/** @param {unknown} source @param {string} path */
function resolveValueByPath(source, path) {
  if (!path) {
    return null;
  }

  const segments = path
    .split(".")
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (!segments.length) {
    return null;
  }

  let current = source;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      const index = Number.parseInt(segment, 10);
      if (!Number.isFinite(index) || index < 0 || index >= current.length) {
        return null;
      }
      current = current[index];
      continue;
    }

    const record = format.toRecord(current);
    if (!record || !Object.prototype.hasOwnProperty.call(record, segment)) {
      return null;
    }
    current = record[segment];
  }

  return current;
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {{ faqItemsPaths?: string[] }} pluginConfig
 */
function resolveFaqPathSources(front, derived, pluginConfig) {
  const paths = normalizeFaqPathList(pluginConfig?.faqItemsPaths);
  if (!paths.length) {
    return [];
  }

  /** @type {Array<unknown>} */
  const sources = [];
  paths.forEach((path) => {
    sources.push(resolveValueByPath(front, path));
    sources.push(resolveValueByPath(derived, path));
  });

  return sources;
}

/** @param {unknown} value */
function normalizeFaqQuestionKey(value) {
  return format.slugify(format.pickFirstText(value));
}

/** @param {string} key */
function isBlockedFaqQuestionKey(key) {
  if (!key) {
    return true;
  }

  if (key.length < 3) {
    return true;
  }

  if (key.startsWith("data-")) {
    return true;
  }

  return [
    "class",
    "classes",
    "classname",
    "id",
    "style",
    "meta",
    "dataset",
    "attribute",
    "attributes",
  ].includes(key);
}

/** @param {unknown} value */
function looksLikeCssOrMetaText(value) {
  const text = format.pickFirstText(value).trim();
  if (!text) {
    return true;
  }

  const normalized = text.toLowerCase();
  if (
    normalized === "class" ||
    normalized === "id" ||
    normalized === "meta" ||
    normalized === "style" ||
    normalized.startsWith("data-")
  ) {
    return true;
  }

  const tokens = normalized.split(/\s+/g).filter(Boolean);
  if (!tokens.length || tokens.length > 10) {
    return false;
  }

  const looksLikeTokenList = tokens.every((token) => /^[a-z0-9_-]+$/.test(token));
  const hasMetaToken = tokens.some(
    (token) =>
      token === "class" ||
      token === "id" ||
      token.startsWith("data-") ||
      token === "faq-page" ||
      token === "help-page",
  );

  return looksLikeTokenList && hasMetaToken;
}

/** @param {unknown} value */
function normalizeFaqItem(value) {
  const record = format.toRecord(value);
  if (!record) {
    return null;
  }

  const acceptedAnswer = format.toRecord(record.acceptedAnswer);
  const question = pickFirstMeaningfulText(
    record.question,
    record.q,
    record.name,
    record.title,
    record.headline,
  );
  const answer = pickFirstMeaningfulText(
    record.answer,
    record.a,
    record.text,
    record.content,
    record.description,
    acceptedAnswer?.text,
  );
  if (!question || !answer) {
    return null;
  }

  const questionKey = normalizeFaqQuestionKey(question);
  if (isBlockedFaqQuestionKey(questionKey) || looksLikeCssOrMetaText(answer)) {
    return null;
  }

  return { question, answer };
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {{ faqItemsPaths?: string[] }} pluginConfig
 */
function resolveFaqEntries(front, derived, pluginConfig) {
  const rawSources = [
    ...resolveFaqPathSources(front, derived, pluginConfig),
    front?.faqs,
    derived?.faqs,
    front?.faq,
    derived?.faq,
    front?.questions,
    derived?.questions,
    front?.qna,
    derived?.qna,
    front?.helpFaqs,
    derived?.helpFaqs,
  ];
  /** @type {Array<unknown>} */
  const rawEntries = [];
  rawSources.forEach((source) => pushFaqSource(source, rawEntries));

  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Array<{ question: string, answer: string }>} */
  const entries = [];

  rawEntries.forEach((item) => {
    const normalized = normalizeFaqItem(item);
    if (!normalized) {
      return;
    }
    const key = normalizeFaqQuestionKey(normalized.question);
    if (isBlockedFaqQuestionKey(key)) {
      return;
    }
    if (key && seen.has(key)) {
      return;
    }
    if (key) {
      seen.add(key);
    }
    entries.push(normalized);
  });

  return entries;
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} schemaType
 * @param {string} canonicalUrl
 */
function isHelpLikePage(front, derived, schemaType, canonicalUrl) {
  const explicitType = format
    .pickFirstText(front?.schemaType, derived?.schemaType)
    .toLowerCase();
  if (
    explicitType === "help" ||
    explicitType === "faq" ||
    schemaType === "help" ||
    schemaType === "faq"
  ) {
    return true;
  }

  return /\/(help|faq)(\/|$)/i.test(canonicalUrl);
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} canonicalUrl
 */
function resolveHelpSchemaType(front, derived, canonicalUrl) {
  const explicitType = format
    .pickFirstText(front?.schemaType, derived?.schemaType)
    .toLowerCase();
  if (explicitType === "help" || explicitType === "faq") {
    return explicitType;
  }

  return /\/faq(\/|$)/i.test(canonicalUrl) ? "faq" : "help";
}

/** @param {{ questionCount?: number }} pluginConfig */
function resolveHelpQuestionCount(pluginConfig) {
  const value = Number(pluginConfig?.questionCount);
  if (!Number.isFinite(value)) {
    return DEFAULT_VALUES.number;
  }

  const rounded = Math.round(value);
  return rounded > 0 ? rounded : DEFAULT_VALUES.number;
}

function buildHelpStructuredData(
  front,
  derived,
  lang,
  canonicalUrl,
  config,
  ogImageUrl,
  pluginConfig,
) {
  const siteData = helper.buildSiteData(config, lang);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const publisherType = resolvePublisherType(pluginConfig);
  const personUrl = websiteUrl;
  const organizationUrl = format.resolveUrl(config?.identity?.url, baseUrl);
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const organizationId = helper.buildEntityId(organizationUrl || websiteUrl, "org");
  const publisherId = publisherType === "organization" ? organizationId : personId;
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const organizationName = format.pickFirstText(
    config?.identity?.author,
    config?.identity?.name,
    config?.identity?.title,
    siteData.title,
    DEFAULT_VALUES.string,
  );
  const organizationSameAs = helper.resolveSocialProfiles(config);
  const pageName = helper.resolvePageTitle(front);
  const pageDescription = pickFirstMeaningfulText(
    front.description,
    siteData.description,
  );
  const siteDescription = pickFirstMeaningfulText(
    siteData.description,
    pageDescription,
  );
  const keywordsArray = helper.resolveKeywords(derived, front);
  const cleanedKeywords = format.uniqueStringArray(keywordsArray);
  const dateModified =
    format.lastMod(front.updated) ?? format.lastMod(front.date) ?? "";
  const personJobTitleCandidate = format.pickFirstText(
    config?.identity?.jobTitle,
    siteData.role,
  );
  const personJobTitle =
    personJobTitleCandidate &&
    personJobTitleCandidate !== DEFAULT_VALUES.string
      ? personJobTitleCandidate
      : "";
  const primaryImageObject = helper.resolvePrimaryImageObject(
    front,
    canonicalUrl,
    ogImageUrl,
  );
  const primaryImageId = primaryImageObject?.["@id"] ?? "";
  const personImageObject = helper.resolvePersonImageObject(config, baseUrl, websiteUrl);
  const personImageId = personImageObject?.["@id"] ?? "";
  const organizationLogoObject = resolveOrganizationLogoObject(
    config,
    baseUrl,
    websiteUrl,
  );
  const organizationLogoId = organizationLogoObject?.["@id"] ?? "";
  const pageSchemaType = resolveHelpSchemaType(front, derived, canonicalUrl);
  const questionCount = resolveHelpQuestionCount(pluginConfig);
  const faqEntries = resolveFaqEntries(front, derived, pluginConfig);
  const limitedFaqEntries =
    pageSchemaType === "help" && questionCount > 0
      ? faqEntries.slice(0, questionCount)
      : faqEntries;
  const pageTypes = limitedFaqEntries.length ? ["WebPage", "FAQPage"] : ["WebPage"];
  const mainEntity = limitedFaqEntries.map((entry) => ({
    "@type": "Question",
    name: entry.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: entry.answer,
    },
  }));

  /** @type {Array<Record<string, any>>} */
  const graph = [
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: websiteUrl,
      name: siteData.title ?? "",
      inLanguage: helper.resolveLanguageTag(lang),
      ...(siteDescription ? { description: siteDescription } : {}),
      publisher: { "@id": publisherId },
    },
    {
      "@type": pageTypes,
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      ...(pageDescription ? { description: pageDescription } : {}),
      isPartOf: { "@id": websiteId },
      about: { "@id": publisherId },
      ...(mainEntity.length ? { mainEntity } : {}),
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
      ...(dateModified ? { dateModified } : {}),
      ...(primaryImageId ? { primaryImageOfPage: { "@id": primaryImageId } } : {}),
    },
  ];

  if (publisherType === "organization") {
    graph.splice(1, 0, {
      "@type": "Organization",
      "@id": organizationId,
      name: organizationName,
      url: organizationUrl || websiteUrl,
      ...(organizationSameAs.length ? { sameAs: organizationSameAs } : {}),
      ...(organizationLogoId ? { logo: { "@id": organizationLogoId } } : {}),
    });
  } else {
    graph.splice(1, 0, {
      "@type": "Person",
      "@id": personId,
      name: format.pickFirstText(config?.identity?.author),
      url: personUrl,
      sameAs: helper.resolveSocialProfiles(config),
      ...(personImageId ? { image: { "@id": personImageId } } : {}),
      ...(personJobTitle ? { jobTitle: personJobTitle } : {}),
    });
  }

  if (primaryImageId && primaryImageObject) {
    graph.push(primaryImageObject);
  }
  if (publisherType === "organization") {
    if (organizationLogoId && organizationLogoObject) {
      graph.push(organizationLogoObject);
    }
  } else if (personImageId && personImageObject) {
    graph.push(personImageObject);
  }

  return format.serializeForInlineScript({
    "@context": "https://schema.org",
    "@graph": graph,
  });
}

const API = {
  id: "help",
  match: isHelpLikePage,
  build: buildHelpStructuredData,
};

export default API;

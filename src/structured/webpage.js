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

function resolveCollectionLabel(front) {
  return format.pickFirstText(
    front.categoryLabel,
    front.seriesTitle,
    front.tagLabel,
    front.category,
    front.series,
    front.tag,
    front.listKey,
  );
}

function resolveCollectionTitleSuffix(collectionType, lang, runtimeI18n) {
  const normalizedType = format.pickFirstText(collectionType).toLowerCase();
  const keyByType = {
    tag: "seo.collections.tag.titleSuffix",
    series: "seo.collections.series.titleSuffix",
    category: "seo.collections.category.titleSuffix",
  };
  const legacyKeyByType = {
    tag: "seo.collections.tags.titleSuffix",
  };
  const key = keyByType[normalizedType] ?? "";
  const legacyKey = legacyKeyByType[normalizedType] ?? "";
  return format.pickFirstText(
    key ? runtimeI18n.t(lang, key, "") : "",
    legacyKey ? runtimeI18n.t(lang, legacyKey, "") : "",
  );
}

function resolveCollectionPageName(front, collectionType, lang, runtimeI18n) {
  const explicitName = helper.resolvePageTitle(front);
  const label = resolveCollectionLabel(front);
  const suffix = resolveCollectionTitleSuffix(collectionType, lang, runtimeI18n);
  if (!suffix) {
    return explicitName;
  }

  const normalizedExplicit = explicitName.toLowerCase();
  const normalizedSuffix = suffix.toLowerCase();
  if (
    normalizedExplicit.includes(`- ${normalizedSuffix}`) ||
    normalizedExplicit.includes(`| ${normalizedSuffix}`) ||
    normalizedExplicit.endsWith(normalizedSuffix)
  ) {
    return explicitName;
  }

  if (label && explicitName === label) {
    return `${label} - ${suffix}`;
  }

  if (label && explicitName === DEFAULT_VALUES.string) {
    return `${label} - ${suffix}`;
  }

  return explicitName;
}

function resolveCollectionItemListName(
  front,
  collectionType,
  lang,
  runtimeI18n,
  fallbackName,
) {
  const label = format.pickFirstText(
    resolveCollectionLabel(front),
    fallbackName,
  );

  const normalizedType = format.pickFirstText(collectionType).toLowerCase();
  const keyByType = {
    tag: "seo.collections.tag.itemList.name",
    series: "seo.collections.series.itemList.name",
    category: "seo.collections.category.itemList.name",
  };
  const legacyKeyByType = {
    tag: "seo.collections.itemList.tag",
    series: "seo.collections.itemList.series",
    category: "seo.collections.itemList.category",
  };
  const key = keyByType[normalizedType] ?? "seo.collections.default.itemList.name";
  const legacyKey = legacyKeyByType[normalizedType] ?? "seo.collections.itemList.default";
  const template = format.pickFirstText(
    runtimeI18n.t(lang, key, ""),
    runtimeI18n.t(lang, legacyKey, ""),
    runtimeI18n.t(lang, "seo.collections.default.itemList.name", ""),
    runtimeI18n.t(lang, "seo.collections.itemList.default", ""),
  );
  if (template && label) {
    const resolved = template.replace(/\{\{label\}\}/g, label);
    return format.pickFirstText(resolved, DEFAULT_VALUES.string);
  }

  const languageFallback = label
    ? lang === "tr"
      ? `${label} yazıları`
      : `${label} posts`
    : "";
  return format.pickFirstText(
    languageFallback,
    fallbackName,
    DEFAULT_VALUES.string,
  );
}

function resolveCollectionItemListOrder(collectionType) {
  const normalizedType = format.pickFirstText(collectionType).toLowerCase();
  if (normalizedType === "series") {
    return "https://schema.org/ItemListOrderAscending";
  }

  return "https://schema.org/ItemListOrderDescending";
}

function buildCollectionStructuredData(
  front,
  derived,
  lang,
  canonicalUrl,
  config,
  runtimeData,
  collectionType,
  ogImageUrl,
) {
  const runtimeI18n = helper.getRuntimeI18n();
  const siteData = helper.buildSiteData(config, lang);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const personUrl = websiteUrl;
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const pageName = resolveCollectionPageName(front, collectionType, lang, runtimeI18n);
  const collectionDescription = helper.resolveCollectionDescription(front, lang);
  const pageDescription = format.pickFirstText(front.description, collectionDescription);
  const siteDescription = format.pickFirstText(siteData.description, pageDescription);
  const keywordsArray = helper.resolveKeywords(derived, front);
  const cleanedKeywords = format.uniqueStringArray(keywordsArray);
  const listingData = helper.resolveHomeListingData(
    front,
    lang,
    config,
    runtimeData,
    baseUrl,
    { dedupeByUrl: true },
  );
  const itemListName = resolveCollectionItemListName(
    front,
    collectionType,
    lang,
    runtimeI18n,
    pageName,
  );
  const itemListOrder = resolveCollectionItemListOrder(collectionType);
  const itemList = helper.buildHomeItemList(
    listingData.entries,
    lang,
    baseUrl,
    personId,
    websiteId,
    listingData.startIndex + 1,
    itemListName,
    itemListOrder,
  );
  const dateModified = helper.resolveHomeDateModified(front, listingData.entries);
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

  /** @type {Array<Record<string, any>>} */
  const graph = [
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: websiteUrl,
      name: siteData.title ?? "",
      inLanguage: helper.resolveLanguageTag(lang),
      description: siteDescription,
      publisher: { "@id": personId },
    },
    {
      "@type": "Person",
      "@id": personId,
      name: format.pickFirstText(config?.identity?.author),
      url: personUrl,
      sameAs: helper.resolveSocialProfiles(config),
      ...(personImageId ? { image: { "@id": personImageId } } : {}),
      ...(personJobTitle ? { jobTitle: personJobTitle } : {}),
    },
    {
      "@type": ["WebPage", "CollectionPage"],
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      description: pageDescription,
      isPartOf: { "@id": websiteId },
      about: { "@id": personId },
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
      ...(listingData.hasPrev && listingData.prevPage
        ? { prevPage: listingData.prevPage }
        : {}),
      ...(listingData.hasNext && listingData.nextPage
        ? { nextPage: listingData.nextPage }
        : {}),
      ...(itemList ? { mainEntity: itemList } : {}),
      ...(dateModified ? { dateModified } : {}),
      ...(primaryImageId ? { primaryImageOfPage: { "@id": primaryImageId } } : {}),
    },
  ];

  if (primaryImageId && primaryImageObject) {
    graph.push(primaryImageObject);
  }
  if (personImageId && personImageObject) {
    graph.push(personImageObject);
  }

  return format.serializeForInlineScript({
    "@context": "https://schema.org",
    "@graph": graph,
  });
}

function buildPolicyStructuredData(front, derived, lang, canonicalUrl, config) {
  const siteData = helper.buildSiteData(config, lang);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const personUrl = websiteUrl;
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const pageName = helper.resolvePageTitle(front);
  const pageDescription = format.pickFirstText(front.description, siteData.description);
  const siteDescription = format.pickFirstText(siteData.description, pageDescription);
  const keywordsArray = helper.resolveKeywords(derived, front);
  const cleanedKeywords = format.uniqueStringArray(keywordsArray);
  const personJobTitleCandidate = format.pickFirstText(
    config?.identity?.jobTitle,
    siteData.role,
  );
  const personJobTitle =
    personJobTitleCandidate &&
    personJobTitleCandidate !== DEFAULT_VALUES.string
      ? personJobTitleCandidate
      : "";
  const datePublished =
    format.lastMod(front.date) ?? format.lastMod(derived?.date) ?? "";
  const dateModified =
    format.lastMod(front.updated) ??
    format.lastMod(derived?.updated) ??
    datePublished;
  const policyType = helper.resolvePolicyType(front, derived, lang);
  const genre = helper.resolvePolicyGenre(front, derived, lang, policyType);

  /** @type {Array<Record<string, any>>} */
  const graph = [
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: websiteUrl,
      name: siteData.title ?? "",
      inLanguage: helper.resolveLanguageTag(lang),
      description: siteDescription,
      publisher: { "@id": personId },
    },
    {
      "@type": "Person",
      "@id": personId,
      name: format.pickFirstText(config?.identity?.author),
      url: personUrl,
      sameAs: helper.resolveSocialProfiles(config),
      ...(personJobTitle ? { jobTitle: personJobTitle } : {}),
    },
    {
      "@type": "WebPage",
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      description: pageDescription,
      isPartOf: { "@id": websiteId },
      about: [{ "@id": websiteId }, { "@id": personId }],
      ...(genre.length ? { genre } : {}),
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
      ...(datePublished ? { datePublished } : {}),
      ...(dateModified ? { dateModified } : {}),
    },
  ];

  return format.serializeForInlineScript({
    "@context": "https://schema.org",
    "@graph": graph,
  });
}

function buildWebPageStructuredData(
  front,
  lang,
  canonicalUrl,
  derived,
  config,
  pluginConfig,
  schemaType,
  runtimeData,
  collectionType,
  ogImageUrl,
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

  const isPolicy =
    schemaType === "policy" ||
    (format.isBoolean(derived?.isPolicy)
      ? derived.isPolicy
      : format.pickFirstText(front.category) === "policy");
  const isCollectionPage = schemaType === "collection";
  if (isPolicy) {
    return buildPolicyStructuredData(front, derived, lang, canonicalUrl, config);
  }
  if (isCollectionPage) {
    return buildCollectionStructuredData(
      front,
      derived,
      lang,
      canonicalUrl,
      config,
      runtimeData,
      collectionType,
      ogImageUrl,
    );
  }

  const pageName = pickFirstMeaningfulText(
    helper.resolvePageTitle(front),
    front?.title,
    siteData.title,
  );
  const pageDescription = pickFirstMeaningfulText(
    front?.description,
    siteData.description,
  );
  const siteDescription = pickFirstMeaningfulText(
    siteData.description,
    pageDescription,
  );
  const keywordsArray = helper.resolveKeywords(derived, front);
  const cleanedKeywords = format.uniqueStringArray(keywordsArray);
  const datePublished =
    format.lastMod(front.date) ?? format.lastMod(derived?.date) ?? "";
  const dateModified =
    format.lastMod(front.updated) ??
    format.lastMod(derived?.updated) ??
    datePublished;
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
  const organizationName = format.pickFirstText(
    config?.identity?.author,
    config?.identity?.name,
    config?.identity?.title,
    siteData.title,
    DEFAULT_VALUES.string,
  );
  const organizationSameAs = helper.resolveSocialProfiles(config);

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
      "@type": "WebPage",
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      ...(pageDescription ? { description: pageDescription } : {}),
      isPartOf: { "@id": websiteId },
      about: { "@id": publisherId },
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
      ...(datePublished ? { datePublished } : {}),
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
  id: "webpage",
  build: buildWebPageStructuredData,
};

export default API;

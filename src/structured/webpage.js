import { format } from "@shevky/base";

import helper from "../helpers.js";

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

  if (label && explicitName === "Untitled") {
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
    return format.pickFirstText(resolved, "-");
  }

  const languageFallback = label
    ? lang === "tr"
      ? `${label} yazıları`
      : `${label} posts`
    : "";
  return format.pickFirstText(languageFallback, fallbackName, "-");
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
    personJobTitleCandidate && personJobTitleCandidate !== "-"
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
    personJobTitleCandidate && personJobTitleCandidate !== "-"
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
  schemaType,
  runtimeData,
  collectionType,
  ogImageUrl,
) {
  const authorName = format.pickFirstText(config?.identity?.author);
  const authorUrl = format.pickFirstText(config?.identity?.url);
  const keywordsArray = helper.resolveKeywords(derived, front);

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

  const collectionDescription = isCollectionPage
    ? helper.resolveCollectionDescription(front, lang)
    : "";

  const structured = {
    "@context": "https://schema.org",
    "@type": isCollectionPage ? "CollectionPage" : "WebPage",
    headline: front.title ?? "",
    description: front.description
      ? front.description
      : isCollectionPage
        ? collectionDescription
        : "",
    publisher: {
      "@type": "Person",
      name: authorName,
      url: authorUrl,
    },
    inLanguage: helper.resolveLanguageTag(lang),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
  };

  const cleanedKeywords = format.normalizeStringArray(keywordsArray);
  if (cleanedKeywords.length) {
    structured.keywords = cleanedKeywords;
  }

  return format.serializeForInlineScript(structured);
}

const API = {
  id: "webpage",
  build: buildWebPageStructuredData,
};

export default API;

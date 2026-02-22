import { i18n as baseI18n, plugin, format } from "@shevky/base";

import {
  COLLECTION_DESCRIPTION_KEYS,
  FALLBACK_DESCRIPTIONS,
  FALLBACK_OWNER,
  FALLBACK_QUOTES,
  FALLBACK_ROLES,
  FALLBACK_TITLES,
  SOCIAL_PROFILE_KEYS,
} from "./constants.js";

let runtimeI18n = baseI18n;
/** @type {Record<string, Record<string, Array<Record<string, any>>>>} */
let runtimeCollections = {};

function getRuntimeI18n() {
  return runtimeI18n;
}

function getRuntimeCollections() {
  return runtimeCollections;
}

function normalizeAlternateLocales(value, fallback = []) {
  const primary = format.toLocaleArray(value);
  const fallbackList = format.toLocaleArray(fallback);
  const source = primary.length ? primary : fallbackList;
  return format.uniqueStringArray(source);
}

/** @param {unknown} input */
function normalizeStructuredData(input) {
  if (input == null) {
    return "";
  }

  if (format.isString(input)) {
    const trimmed = input.trim();
    if (!trimmed) {
      return "";
    }

    try {
      return format.serializeForInlineScript(JSON.parse(trimmed));
    } catch {
      return trimmed;
    }
  }

  return format.serializeForInlineScript(input);
}

/** @param {string} lang */
function resolveLanguageHomePath(lang) {
  if (format.isFunction(runtimeI18n.homePath)) {
    const resolved = runtimeI18n.homePath(lang);
    if (format.hasText(resolved)) {
      return resolved.trim();
    }
  }

  if (!lang || lang === runtimeI18n.default) {
    return "/";
  }

  return `/${lang}/`.replace(/\/+/g, "/");
}

/** @param {string} lang */
function resolveLanguageTag(lang) {
  const culture = format.pickFirstText(runtimeI18n.culture(lang), lang);
  return culture ? culture.replace(/_/g, "-") : "en";
}

/** @param {string} baseUrl @param {string} fragment */
function buildEntityId(baseUrl, fragment) {
  const normalized = format.resolveUrl(baseUrl, "");
  if (!normalized) {
    return `#${fragment}`;
  }

  return `${normalized}#${fragment}`;
}

/** @param {{ content?: Record<string, any> }} config @param {string} lang */
function resolvePaginationSegment(config, lang) {
  const segmentMap = format.toRecord(config?.content?.pagination?.segment, {});
  return format.pickFirstText(
    segmentMap[lang],
    segmentMap[runtimeI18n.default],
    "page",
  );
}

/** @param {string} slug @param {string} segment */
function resolvePageIndexFromSlug(slug, segment) {
  if (!slug || !segment) {
    return 1;
  }

  const matcher = new RegExp(`(?:^|/)${format.escapeRegExp(segment)}-(\\d+)$`);
  const match = slug.replace(/\/+$/, "").match(matcher);
  const pageNumber = match ? Number.parseInt(match[1], 10) : Number.NaN;
  return Number.isFinite(pageNumber) && pageNumber > 1 ? pageNumber : 1;
}

/** @param {Record<string, any> | null | undefined} front */
function resolveListingKey(front) {
  const schemaType = format.pickFirstText(front?.schemaType).toLowerCase();
  if (schemaType === "home") {
    return format.slugify(format.pickFirstText(front?.listKey, "home"));
  }

  const candidates = [front?.listKey, front?.category, front?.slug, front?.id];

  for (const candidate of candidates) {
    const normalized = format.slugify(format.pickFirstText(candidate));
    if (normalized) {
      return normalized;
    }
  }

  return "";
}

/** @param {string} slug @param {string} segment */
function stripPaginationSuffix(slug, segment) {
  const normalizedSlug = format.pickFirstText(slug).replace(/\/+$/, "");
  if (!normalizedSlug || !segment) {
    return normalizedSlug;
  }

  const matcher = new RegExp(`(?:^|/)${format.escapeRegExp(segment)}-\\d+$`);
  return normalizedSlug.replace(matcher, "").replace(/\/+$/, "");
}

/** @param {string} baseSlug @param {string} segment @param {number} pageIndex */
function buildPaginatedSlug(baseSlug, segment, pageIndex) {
  const safeSegment = format.pickFirstText(segment, "page");
  const safeBase = format.pickFirstText(baseSlug).replace(/\/+$/, "");
  if (pageIndex <= 1) {
    return safeBase;
  }

  return safeBase
    ? `${safeBase}/${safeSegment}-${pageIndex}`
    : `${safeSegment}-${pageIndex}`;
}

/**
 * @param {Array<Record<string, any>>} entries
 * @param {string} baseUrl
 */
function dedupeEntriesByUrl(entries, baseUrl) {
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Array<Record<string, any>>} */
  const deduped = [];

  entries.forEach((entry) => {
    if (!format.isRecord(entry)) {
      return;
    }

    const urlSource = format.pickFirstText(entry.canonical, entry.url);
    if (!urlSource) {
      deduped.push(entry);
      return;
    }

    const resolvedUrl = format.resolveUrl(urlSource, baseUrl);
    const key = format.pickFirstText(resolvedUrl, urlSource);
    if (key && seen.has(key)) {
      return;
    }

    if (key) {
      seen.add(key);
    }
    deduped.push(entry);
  });

  return deduped;
}

/**
 * @param {Record<string, any>} front
 * @param {string} canonicalUrl
 * @param {string} imageUrl
 */
function resolvePrimaryImageObject(front, canonicalUrl, imageUrl) {
  if (!imageUrl) {
    return null;
  }

  const imageId = buildEntityId(canonicalUrl, "primaryimage");
  const width = format.toPositiveInteger(
    front.primaryImageWidth ?? front.ogImageWidth ?? front.coverWidth,
  );
  const height = format.toPositiveInteger(
    front.primaryImageHeight ?? front.ogImageHeight ?? front.coverHeight,
  );
  const caption = format.pickFirstText(
    front.primaryImageCaption,
    front.ogImageCaption,
    front.coverCaption,
  );

  return {
    "@type": "ImageObject",
    "@id": imageId,
    url: imageUrl,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(caption ? { caption } : {}),
  };
}

/**
 * @param {{ identity?: Record<string, any> }} config
 * @param {string} baseUrl
 * @param {string} websiteUrl
 */
function resolvePersonImageObject(config, baseUrl, websiteUrl) {
  const source = format.pickFirstText(
    config?.identity?.profileImage,
    config?.identity?.image,
  );
  if (!source) {
    return null;
  }

  const url = format.resolveUrl(source, baseUrl);
  if (!url) {
    return null;
  }

  const width = format.toPositiveInteger(
    config?.identity?.profileImageWidth ?? config?.identity?.imageWidth,
  );
  const height = format.toPositiveInteger(
    config?.identity?.profileImageHeight ?? config?.identity?.imageHeight,
  );
  const caption = format.pickFirstText(
    config?.identity?.profileImageCaption,
    config?.identity?.imageCaption,
    config?.identity?.profileImageAlt,
    config?.identity?.imageAlt,
  );

  return {
    "@type": "ImageObject",
    "@id": buildEntityId(websiteUrl, "profileimage"),
    url,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(caption ? { caption } : {}),
  };
}

/**
 * @param {Record<string, any>} front
 * @param {string} lang
 * @param {{ content?: Record<string, any> }} config
 * @param {{ pages?: Record<string, Record<string, Array<Record<string, any>>>> } | undefined} runtimeData
 * @param {string} baseUrl
 * @param {{ dedupeByUrl?: boolean }} [options]
 */
function resolveHomeListingData(front, lang, config, runtimeData, baseUrl, options) {
  const emptyResult = {
    entries: [],
    pageIndex: 1,
    totalPages: 1,
    startIndex: 0,
    hasPrev: false,
    prevPage: "",
    hasNext: false,
    nextPage: "",
  };

  const sourcePages = format.toRecord(runtimeData?.pages, runtimeCollections);
  const langCollections = format.toRecord(
    sourcePages?.[lang],
    sourcePages?.[runtimeI18n.default],
  );
  if (!langCollections) {
    return emptyResult;
  }

  const listingKey = resolveListingKey(front);
  if (!listingKey) {
    return emptyResult;
  }

  const sourceEntries = Array.isArray(langCollections[listingKey])
    ? langCollections[listingKey]
    : [];
  const normalizedEntries = options?.dedupeByUrl
    ? dedupeEntriesByUrl(sourceEntries, baseUrl)
    : sourceEntries;
  if (!normalizedEntries.length) {
    return emptyResult;
  }

  const pageSizeValue = Number(config?.content?.pagination?.pageSize);
  const pageSize =
    Number.isFinite(pageSizeValue) && pageSizeValue > 0 ? pageSizeValue : 5;
  const totalItems = normalizedEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const segment = resolvePaginationSegment(config, lang);
  const currentSlug = format.pickFirstText(front.slug);
  const baseSlug = stripPaginationSuffix(currentSlug, segment);
  const pageIndex = resolvePageIndexFromSlug(
    currentSlug,
    segment,
  );
  const start = Math.max(0, (pageIndex - 1) * pageSize);
  const end = start + pageSize;
  const entries = normalizedEntries
    .slice(start, end)
    .filter((entry) => format.isObject(entry));
  const hasPrev = pageIndex > 1;
  const prevSlug = hasPrev
    ? pageIndex === 2
      ? baseSlug
      : buildPaginatedSlug(baseSlug, segment, pageIndex - 1)
    : "";
  const prevPage = hasPrev
    ? format.resolveUrl(prevSlug || "/", baseUrl)
    : "";
  const hasNext = pageIndex < totalPages;
  const nextPage = hasNext
    ? format.resolveUrl(
        buildPaginatedSlug(baseSlug, segment, pageIndex + 1),
        baseUrl,
      )
    : "";

  return {
    entries,
    pageIndex,
    totalPages,
    startIndex: start,
    hasPrev,
    prevPage,
    hasNext,
    nextPage,
  };
}

/**
 * @param {Array<Record<string, any>>} entries
 * @param {string} lang
 * @param {string} baseUrl
 * @param {string} personId
 * @param {string} websiteId
 * @param {number} [startPosition]
 * @param {string} [listName]
 * @param {"https://schema.org/ItemListOrderAscending" | "https://schema.org/ItemListOrderDescending"} [itemListOrder]
 */
function buildHomeItemList(
  entries,
  lang,
  baseUrl,
  personId,
  websiteId,
  startPosition = 1,
  listName = "",
  itemListOrder = "https://schema.org/ItemListOrderDescending",
) {
  if (!entries.length) {
    return null;
  }

  const itemListElement = entries
    .map((entry, index) => {
      const urlSource = format.pickFirstText(entry.canonical, entry.url);
      const headline = format.pickFirstText(
        entry.title,
        entry.headline,
        entry.name,
        entry.metaTitle,
      );
      if (!urlSource || !headline) {
        return null;
      }
      const url = format.resolveUrl(urlSource, baseUrl);

      const description = format.pickFirstText(entry.description);
      const datePublished = format.lastMod(entry.date);
      const dateModified = format.lastMod(entry.updated);
      const imageSource = format.pickFirstText(entry.cover, entry.image);
      const image = imageSource ? format.resolveUrl(imageSource, baseUrl) : "";
      const timeRequired = format.toDurationIso(entry.readingTime);
      const blogPosting = {
        "@type": "BlogPosting",
        "@id": `${url}#blogposting`,
        headline,
        url,
        ...(description ? { description } : {}),
        ...(datePublished ? { datePublished } : {}),
        ...(dateModified ? { dateModified } : {}),
        ...(image ? { image } : {}),
        ...(timeRequired ? { timeRequired } : {}),
        ...(personId ? { author: { "@id": personId } } : {}),
        ...(personId ? { publisher: { "@id": personId } } : {}),
        ...(websiteId ? { isPartOf: { "@id": websiteId } } : {}),
      };

      return {
        "@type": "ListItem",
        position: startPosition + index,
        item: blogPosting,
      };
    })
    .filter((entry) => entry != null);

  if (!itemListElement.length) {
    return null;
  }

  const defaultLabel = lang === "tr" ? "Son yazılar" : "Latest posts";
  const itemListName = format.pickFirstText(listName, defaultLabel);

  return {
    "@type": "ItemList",
    name: itemListName,
    itemListOrder,
    numberOfItems: itemListElement.length,
    itemListElement,
  };
}

/** @param {Record<string, any>} front @param {Array<Record<string, any>>} entries */
function resolveHomeDateModified(front, entries) {
  const latestFromFront =
    format.lastMod(front.updated) ?? format.lastMod(front.date) ?? "";
  const latestFromEntries = entries.reduce((latest, entry) => {
    const entryDate = format.lastMod(entry.updated) ?? format.lastMod(entry.date);
    if (!entryDate) {
      return latest;
    }

    return !latest || entryDate > latest ? entryDate : latest;
  }, "");

  if (!latestFromFront) {
    return latestFromEntries;
  }

  if (!latestFromEntries) {
    return latestFromFront;
  }

  return latestFromEntries > latestFromFront ? latestFromEntries : latestFromFront;
}

/** @param {{ identity?: Record<string, any>, ui?: Record<string, any> }} config @param {string} lang */
function buildSiteData(config, lang) {
  const fallbackOwner = FALLBACK_OWNER;
  const author = format.pickFirstText(config?.identity?.author);
  const owner = runtimeI18n.t(lang, "site.owner", fallbackOwner);
  const title = runtimeI18n.t(
    lang,
    "site.title",
    FALLBACK_TITLES[lang] ??
      FALLBACK_TITLES[runtimeI18n.default] ??
      fallbackOwner,
  );
  const description = runtimeI18n.t(
    lang,
    "site.description",
    FALLBACK_DESCRIPTIONS[lang] ??
      FALLBACK_DESCRIPTIONS[runtimeI18n.default] ??
      "",
  );
  const role = runtimeI18n.t(
    lang,
    "site.role",
    FALLBACK_ROLES[lang] ??
      FALLBACK_ROLES[runtimeI18n.default] ??
      FALLBACK_ROLES.en,
  );
  const quote = runtimeI18n.t(
    lang,
    "site.quote",
    FALLBACK_QUOTES[lang] ??
      FALLBACK_QUOTES[runtimeI18n.default] ??
      FALLBACK_QUOTES.en,
  );
  const currentCulture = runtimeI18n.culture(lang);
  const langConfig = runtimeI18n.build?.[lang];
  const currentCanonical = langConfig?.canonical
    ? langConfig.canonical
    : format.resolveUrl(
        lang === runtimeI18n.default ? "/" : `/${lang}/`,
        config?.identity?.url ?? "",
      );

  return {
    title,
    description,
    author,
    owner,
    role,
    quote,
    home: resolveLanguageHomePath(lang),
    url: format.pickFirstText(config?.identity?.url),
    ui: config?.ui ?? {},
    currentLanguage: lang,
    currentCulture,
    currentCanonical,
    currentLangLabel:
      format.isFunction(runtimeI18n.languageLabel)
        ? runtimeI18n.languageLabel(lang)
        : lang,
    themeColor: config?.identity?.themeColor,
    year: new Date().getFullYear(),
    languages: {
      supported: runtimeI18n.supported,
      default: runtimeI18n.default,
      cultures: runtimeI18n.supported.reduce((acc, code) => {
        acc[code] = runtimeI18n.culture(code);
        return acc;
      }, /** @type {Record<string, string>} */ ({})),
    },
    languagesCsv: runtimeI18n.supported.join(","),
    defaultLanguage: runtimeI18n.default,
  };
}

/** @param {Record<string, any> | null | undefined} front */
function resolvePageTitle(front) {
  return format.pickFirstText(front?.metaTitle, front?.title, "Untitled");
}

/** @param {Record<string, any> | null | undefined} front @param {{ defaultImage?: string }} options */
function resolveCoverSource(front, options) {
  return format.pickFirstText(front?.cover, options.defaultImage);
}

/** @param {Record<string, any> | null | undefined} front @param {string} lang */
function resolveOgLocales(front, lang) {
  const langConfig = runtimeI18n.build?.[lang] ?? {};
  const ogLocale = langConfig.ogLocale ?? runtimeI18n.culture(lang);
  const defaultAltLocales =
    langConfig.altLocale ??
    runtimeI18n.supported
      .filter((code) => code !== lang)
      .map((code) => runtimeI18n.culture(code));
  const altLocales = normalizeAlternateLocales(
    front?.ogAltLocale,
    defaultAltLocales,
  );
  return { ogLocale, altLocales };
}

/**
 * @param {Record<string, any> | null | undefined} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveCollectionType(front, derived) {
  return format.pickFirstText(derived?.collectionType, front?.collectionType);
}

/**
 * @param {Record<string, any> | null | undefined} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveSchemaType(front, derived) {
  const explicitSchemaType = format
    .pickFirstText(front?.schemaType, derived?.schemaType)
    .toLowerCase();
  if (plugin.isSchemaType(explicitSchemaType)) {
    return explicitSchemaType;
  }

  const collectionType = resolveCollectionType(front, derived);
  const isCollectionPage =
    format.isBoolean(derived?.isCollectionPage)
      ? derived.isCollectionPage
      : plugin.isCollectionType(collectionType);
  if (isCollectionPage) {
    return "collection";
  }

  return "page";
}

/** @param {string} key @param {string} lang */
function resolveArticleSectionFromI18n(key, lang) {
  const lookupKeys = format.buildLookupKeyVariants(key);
  for (const lookupKey of lookupKeys) {
    const label = runtimeI18n.t(lang, `seo.articleSections.${lookupKey}`, "");
    if (format.hasText(label)) {
      return format.text(label);
    }
  }

  return "";
}

/**
 * @param {Record<string, any> | null | undefined} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 */
function resolveArticleSection(front, derived, lang) {
  const explicitSection = format.pickFirstText(
    front?.articleSection,
    derived?.articleSection,
  );
  if (explicitSection) {
    return format.normalizeLabel(explicitSection, lang);
  }

  const sectionCandidate = format.pickFirstText(
    front?.categoryLabel,
    derived?.categoryLabel,
    front?.category,
    derived?.category,
  );
  if (!sectionCandidate) {
    return "";
  }

  const localized = resolveArticleSectionFromI18n(sectionCandidate, lang);
  if (localized) {
    return localized;
  }

  return format.normalizeLabel(sectionCandidate, lang);
}

/**
 * @param {Record<string, any> | null | undefined} source
 * @param {Record<string, any> | null | undefined} [fallback]
 */
function resolveKeywords(source, fallback) {
  if (source && Array.isArray(source.keywords) && source.keywords.length) {
    return source.keywords;
  }
  if (
    fallback &&
    Array.isArray(fallback.keywords) &&
    fallback.keywords.length
  ) {
    return fallback.keywords;
  }
  return [];
}

/** @param {unknown} value @param {string} lang */
function normalizeI18nStringList(value, lang) {
  if (Array.isArray(value)) {
    return format.uniqueStringArray(value);
  }

  if (format.hasText(value)) {
    return format.uniqueStringArray(format.toLocaleArray(value));
  }

  if (format.isRecord(value)) {
    if (Array.isArray(value[lang])) {
      return format.uniqueStringArray(value[lang]);
    }
    if (Array.isArray(value[runtimeI18n.default])) {
      return format.uniqueStringArray(value[runtimeI18n.default]);
    }

    const localized = format.pickFirstText(
      value[lang],
      value[runtimeI18n.default],
    );
    if (localized) {
      return format.uniqueStringArray(format.toLocaleArray(localized));
    }

    const firstArray = Object.values(value).find((item) => Array.isArray(item));
    if (Array.isArray(firstArray)) {
      return format.uniqueStringArray(firstArray);
    }
  }

  return [];
}

/** @param {unknown} value */
function normalizePolicyTypeKey(value) {
  return format.slugify(format.pickFirstText(value).toLowerCase());
}

/** @param {unknown} value */
function normalizePolicyHintToken(value) {
  return format.slugify(
    format
      .pickFirstText(value)
      .replace(/İ/g, "I")
      .replace(/ı/g, "i")
      .toLowerCase(),
  );
}

/** @param {string} lang */
function resolvePolicyHintsMap(lang) {
  /** @type {Record<string, string[]>} */
  const result = {};
  const hintsRoot = runtimeI18n.t(lang, "seo.policy.hints", {});

  if (format.isRecord(hintsRoot)) {
    Object.keys(hintsRoot).forEach((typeKey) => {
      const normalizedType = normalizePolicyTypeKey(typeKey);
      if (!normalizedType || normalizedType === "default") {
        return;
      }

      const hints = format.uniqueStringArray(
        normalizeI18nStringList(hintsRoot[typeKey], lang).map((token) =>
          normalizePolicyHintToken(token),
        ),
      );
      if (hints.length) {
        result[normalizedType] = hints;
      }
    });
  }

  const cookieFallback = format.uniqueStringArray(
    normalizeI18nStringList(
      runtimeI18n.t(lang, "seo.policy.hints.cookie", ["cookie", "cerez", "çerez"]),
      lang,
    ).map((token) => normalizePolicyHintToken(token)),
  );
  if (cookieFallback.length) {
    result.cookie = format.uniqueStringArray([
      ...(result.cookie ?? []),
      ...cookieFallback,
    ]);
  }

  return result;
}

/**
 * @param {Record<string, any> | null | undefined} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 */
function resolvePolicyType(front, derived, lang) {
  const explicitType = normalizePolicyTypeKey(
    format.pickFirstText(
      front?.policyType,
      derived?.policyType,
      front?.legalType,
      derived?.legalType,
    ),
  );
  if (explicitType) {
    return explicitType;
  }

  const hintsMap = resolvePolicyHintsMap(lang);
  const policyTypes = Object.keys(hintsMap);
  if (!policyTypes.length) {
    return "default";
  }

  const candidates = [
    front?.title,
    front?.metaTitle,
    front?.slug,
    front?.category,
    front?.categoryLabel,
    derived?.title,
    derived?.metaTitle,
    derived?.slug,
    derived?.category,
    derived?.categoryLabel,
  ]
    .map((value) => normalizePolicyHintToken(value))
    .filter((value) => value.length > 0);

  let resolvedType = "";
  let bestScore = 0;

  policyTypes.forEach((type) => {
    const hints = hintsMap[type] ?? [];
    hints.forEach((hint) => {
      const token = normalizePolicyHintToken(hint);
      if (!token) {
        return;
      }

      const matched = candidates.some((candidate) => candidate.includes(token));
      if (!matched) {
        return;
      }

      if (token.length > bestScore) {
        bestScore = token.length;
        resolvedType = type;
      }
    });
  });

  return resolvedType || "default";
}

/**
 * @param {Record<string, any> | null | undefined} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 * @param {string} policyType
 */
function resolvePolicyGenre(front, derived, lang, policyType) {
  const explicitGenre = format.uniqueStringArray(
    format.toLocaleArray(front?.genre ?? derived?.genre),
  );
  if (explicitGenre.length) {
    return explicitGenre;
  }

  const normalizedType = normalizePolicyTypeKey(policyType);
  if (normalizedType && normalizedType !== "default") {
    const typeGenre = normalizeI18nStringList(
      runtimeI18n.t(lang, `seo.policy.genre.${normalizedType}`, []),
      lang,
    );
    if (typeGenre.length) {
      return typeGenre;
    }
  }

  const fallback = ["Policy", "Legal"];
  const defaultGenre = normalizeI18nStringList(
    runtimeI18n.t(lang, "seo.policy.genre.default", fallback),
    lang,
  );
  return defaultGenre.length ? defaultGenre : fallback;
}

/** @param {{ identity?: Record<string, any> }} config */
function resolveSocialProfiles(config) {
  return format.normalizeStringArray(
    SOCIAL_PROFILE_KEYS.map((key) => config?.identity?.social?.[key]),
  );
}

/** @param {Record<string, any> | null | undefined} front @param {string} lang */
function resolveCollectionDescription(front, lang) {
  const collectionType = format.pickFirstText(front?.collectionType);
  if (!collectionType) {
    return "";
  }

  const key = COLLECTION_DESCRIPTION_KEYS[collectionType];
  if (!key) {
    return "";
  }

  const legacyKey =
    collectionType === plugin.collection.TAG
      ? "seo.collections.tags.description"
      : "";
  const description = format.pickFirstText(
    runtimeI18n.t(lang, key, ""),
    legacyKey ? runtimeI18n.t(lang, legacyKey, "") : "",
  );

  return String(description ?? "").replace(
    "{{label}}",
    String(front?.listKey ?? ""),
  );
}

/** @param {string} lang @param {string} slug @param {string} baseUrl */
function defaultCanonical(lang, slug, baseUrl) {
  const cleanedSlug = (slug ?? "").replace(/^\/+/, "").replace(/\/+$/, "");
  const langConfig = runtimeI18n.build?.[lang];

  let base = langConfig?.canonical;
  if (!base) {
    const fallbackPath = lang === runtimeI18n.default ? "/" : `/${lang}/`;
    base = format.resolveUrl(fallbackPath, baseUrl);
  }

  const normalizedBase = base.replace(/\/+$/, "/");
  if (!cleanedSlug) {
    return normalizedBase;
  }

  return `${normalizedBase}${cleanedSlug}/`;
}

/** @param {unknown} alternate @param {string} lang @param {string} baseUrl */
function normalizeAlternateOverrides(alternate, lang, baseUrl) {
  if (!alternate) {
    return {};
  }

  if (format.hasText(alternate)) {
    const fallbackLang =
      runtimeI18n.supported.find((code) => code !== lang) ??
      runtimeI18n.default ??
      null;
    if (!fallbackLang) {
      return {};
    }

    return { [fallbackLang]: format.resolveUrl(format.text(alternate), baseUrl) };
  }

  if (format.isRecord(alternate)) {
    const alternateRecord = /** @type {Record<string, unknown>} */ (alternate);
    /** @type {Record<string, string>} */
    const map = {};

    Object.keys(alternateRecord).forEach((code) => {
      if (!runtimeI18n.supported.includes(code)) {
        return;
      }

      const value = alternateRecord[code];
      if (format.hasText(value)) {
        map[code] = format.resolveUrl(format.text(value), baseUrl);
      }
    });

    return map;
  }

  return {};
}

/** @param {Record<string, any> | null | undefined} front @param {string} lang @param {string} canonicalUrl @param {string} baseUrl */
function buildAlternateUrlMap(front, lang, canonicalUrl, baseUrl) {
  const overrides = normalizeAlternateOverrides(
    front?.alternate,
    lang,
    baseUrl,
  );
  /** @type {{ base: Record<string, string>, default?: string, [key: string]: string | Record<string, string> | undefined }} */
  const result = { base: {} };

  runtimeI18n.supported.forEach((code) => {
    const langConfig = runtimeI18n.build?.[code];
    const fallbackPath = code === runtimeI18n.default ? "/" : `/${code}/`;
    const base = langConfig?.canonical
      ? format.ensureDirectoryTrailingSlash(langConfig.canonical)
      : format.resolveUrl(fallbackPath, baseUrl);

    result.base[code] = base;

    if (code === lang) {
      result[code] = canonicalUrl;
      return;
    }

    if (overrides[code]) {
      result[code] = overrides[code];
      return;
    }

    if (langConfig?.canonical) {
      result[code] = langConfig.canonical;
      return;
    }

    result[code] = format.resolveUrl(fallbackPath, baseUrl);
  });

  result.default = canonicalUrl;
  return result;
}

/** @param {{ base?: Record<string, string>, default?: string, [key: string]: string | Record<string, string> | undefined } | null | undefined} alternateMap */
function buildAlternateLinkList(alternateMap) {
  if (!alternateMap) {
    return [];
  }

  const baseMap = alternateMap.base ?? {};
  return runtimeI18n.supported.map((code) => ({
    lang: code,
    hreflang: code,
    url: alternateMap[code] ?? alternateMap.default ?? "",
    label:
      format.isFunction(runtimeI18n.languageLabel)
        ? runtimeI18n.languageLabel(code)
        : code,
    baseUrl: baseMap[code] ?? baseMap[runtimeI18n.default] ?? "",
  }));
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 * @param {string} canonicalUrl
 * @param {string} ogImageUrl
 * @param {{ identity?: Record<string, any> }} config
 */
function resolveListingPageName(front, lang, pageIndex, isHomePage) {
  const baseName = resolvePageTitle(front);
  if (isHomePage || pageIndex <= 1) {
    return baseName;
  }

  const suffix = lang === "tr" ? `Sayfa ${pageIndex}` : `Page ${pageIndex}`;
  if (baseName.includes(suffix)) {
    return baseName;
  }

  return `${baseName} | ${suffix}`;
}

/** @param {string} lang @param {number} pageIndex */
function resolveHomeItemListName(lang, pageIndex) {
  const defaultBase = lang === "tr" ? "Son yazılar" : "Latest posts";
  const baseName = format.pickFirstText(
    runtimeI18n.t(lang, "seo.home.itemList.name", defaultBase),
    defaultBase,
  );
  if (pageIndex <= 1) {
    return baseName;
  }

  const defaultPattern =
    lang === "tr"
      ? "Son yazılar - Sayfa {{page}}"
      : "Latest posts - Page {{page}}";
  const pattern = format.pickFirstText(
    runtimeI18n.t(lang, "seo.home.itemList.pageName", defaultPattern),
    defaultPattern,
  );

  return pattern.replace("{{page}}", String(pageIndex));
}

/** @param {import("@shevky/base").BasePluginContext} ctx */
function useRuntimeI18n(ctx) {
  if (
    format.isRecord(ctx?.i18n) &&
    format.isFunction(ctx.i18n.t)
  ) {
    runtimeI18n = ctx.i18n;
    return;
  }

  runtimeI18n = baseI18n;
}
/** @param {unknown} value */
function useRuntimeCollections(value) {
  const record = format.toRecord(value);
  if (record) {
    runtimeCollections = record;
  }
}

const API = {
  normalizeAlternateLocales,
  normalizeStructuredData,
  resolveLanguageHomePath,
  resolveLanguageTag,
  buildEntityId,
  resolvePaginationSegment,
  resolvePageIndexFromSlug,
  resolveListingKey,
  stripPaginationSuffix,
  buildPaginatedSlug,
  resolvePrimaryImageObject,
  resolvePersonImageObject,
  resolveHomeListingData,
  buildHomeItemList,
  resolveHomeDateModified,
  buildSiteData,
  resolvePageTitle,
  resolveCoverSource,
  resolveOgLocales,
  resolveCollectionType,
  resolveSchemaType,
  resolveArticleSectionFromI18n,
  resolveArticleSection,
  resolveKeywords,
  resolvePolicyHintsMap,
  resolvePolicyType,
  resolvePolicyGenre,
  resolveSocialProfiles,
  resolveCollectionDescription,
  defaultCanonical,
  normalizeAlternateOverrides,
  buildAlternateUrlMap,
  buildAlternateLinkList,
  resolveListingPageName,
  resolveHomeItemListName,
  useRuntimeI18n,
  useRuntimeCollections,
  getRuntimeI18n,
  getRuntimeCollections,
};

export default API;
export {
  normalizeAlternateLocales,
  normalizeStructuredData,
  resolveLanguageHomePath,
  resolveLanguageTag,
  buildEntityId,
  resolvePaginationSegment,
  resolvePageIndexFromSlug,
  resolveListingKey,
  stripPaginationSuffix,
  buildPaginatedSlug,
  resolvePrimaryImageObject,
  resolvePersonImageObject,
  resolveHomeListingData,
  buildHomeItemList,
  resolveHomeDateModified,
  buildSiteData,
  resolvePageTitle,
  resolveCoverSource,
  resolveOgLocales,
  resolveCollectionType,
  resolveSchemaType,
  resolveArticleSectionFromI18n,
  resolveArticleSection,
  resolveKeywords,
  resolvePolicyHintsMap,
  resolvePolicyType,
  resolvePolicyGenre,
  resolveSocialProfiles,
  resolveCollectionDescription,
  defaultCanonical,
  normalizeAlternateOverrides,
  buildAlternateUrlMap,
  buildAlternateLinkList,
  resolveListingPageName,
  resolveHomeItemListName,
  useRuntimeI18n,
  useRuntimeCollections,
  getRuntimeI18n,
  getRuntimeCollections,
};

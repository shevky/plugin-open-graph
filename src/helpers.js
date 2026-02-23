import { i18n as baseI18n, plugin, format } from "@shevky/base";

import {
  COLLECTION_DESCRIPTION_KEYS,
  DEFAULT_VALUES,
  DEFAULT_PLUGIN_CONFIG,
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
/** @type {Record<string, any>} */
let runtimePluginConfig = { ...DEFAULT_PLUGIN_CONFIG };

function getRuntimeI18n() {
  return runtimeI18n;
}

function getRuntimeCollections() {
  return runtimeCollections;
}

function getRuntimePluginConfig() {
  return runtimePluginConfig;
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
    hasPrev: DEFAULT_VALUES.boolean,
    prevPage: "",
    hasNext: DEFAULT_VALUES.boolean,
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
 * @param {Record<string, any>} entry
 * @param {string} key
 */
function resolveEntryRecord(entry, key) {
  const header = format.toRecord(entry.header);
  const raw = format.toRecord(header?.raw);
  const frontMatter = format.toRecord(entry.frontMatter);
  const derivedFrontMatter = format.toRecord(entry.derivedFrontMatter);
  return format.pickFirstRecord(
    entry[key],
    frontMatter?.[key],
    derivedFrontMatter?.[key],
    raw?.[key],
    header?.[key],
  );
}

/**
 * @param {Record<string, any>} entry
 * @param {string} key
 */
function resolveEntryValue(entry, key) {
  const header = format.toRecord(entry.header);
  const raw = format.toRecord(header?.raw);
  const frontMatter = format.toRecord(entry.frontMatter);
  const derivedFrontMatter = format.toRecord(entry.derivedFrontMatter);
  const candidates = [
    entry[key],
    frontMatter?.[key],
    derivedFrontMatter?.[key],
    raw?.[key],
    header?.[key],
  ];

  return candidates.find((value) => value != null);
}

/**
 * @param {Record<string, any>} entry
 * @param {...string} keys
 */
function resolveEntryText(entry, ...keys) {
  const header = format.toRecord(entry.header);
  const raw = format.toRecord(header?.raw);
  const frontMatter = format.toRecord(entry.frontMatter);
  const derivedFrontMatter = format.toRecord(entry.derivedFrontMatter);
  /** @type {unknown[]} */
  const candidates = [];

  keys.forEach((key) => {
    candidates.push(
      entry[key],
      frontMatter?.[key],
      derivedFrontMatter?.[key],
      raw?.[key],
      header?.[key],
    );
  });

  return format.pickFirstText(...candidates);
}

/** @param {unknown} value */
function normalizeScalarText(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  return format.pickFirstText(value);
}

/**
 * @param {Record<string, any>} entry
 * @param {...string} keys
 */
function resolveEntryScalarText(entry, ...keys) {
  for (const key of keys) {
    const normalized = normalizeScalarText(resolveEntryValue(entry, key));
    if (normalized) {
      return normalized;
    }
  }

  return "";
}

/**
 * @param {unknown} value
 * @returns {"post" | "job-post" | ""}
 */
function normalizeListingSchemaType(value) {
  const normalized = format.pickFirstText(value).toLowerCase().replace(/_/g, "-");
  if (
    normalized === "job-post" ||
    normalized === "jobposting" ||
    normalized === "job-posting"
  ) {
    return "job-post";
  }

  if (
    normalized === "post" ||
    normalized === "blog-post" ||
    normalized === "blogposting" ||
    normalized === "blog-posting"
  ) {
    return "post";
  }

  return "";
}

/**
 * @param {string} value
 * @param {Array<string>} tokens
 */
function includesAnyToken(value, tokens) {
  const normalized = format.slugify(value);
  if (!normalized) {
    return DEFAULT_VALUES.boolean;
  }

  return tokens.some((token) => {
    const normalizedToken = format.slugify(token);
    return normalizedToken
      ? normalized.includes(normalizedToken)
      : DEFAULT_VALUES.boolean;
  });
}

/**
 * @param {Record<string, any>} entry
 * @returns {boolean}
 */
function isLikelyJobEntry(entry) {
  const categoryTokens = format.normalizeStringArray(
    runtimePluginConfig.jobCategoryTokens,
  );
  const urlTokens = format.normalizeStringArray(runtimePluginConfig.jobUrlTokens);
  const categorySource = resolveEntryText(
    entry,
    "category",
    "collectionType",
    "section",
    "contentType",
    "type",
  );
  if (includesAnyToken(categorySource, categoryTokens)) {
    return true;
  }

  const urlSource = resolveEntryText(entry, "canonical", "url", "slug");
  if (includesAnyToken(urlSource, urlTokens)) {
    return true;
  }

  const signalCompany = Boolean(
    resolveListingCompanyName(entry, "") || resolveEntryRecord(entry, "hiringOrganization"),
  );
  const signalEmployment = Boolean(
    resolveEntryText(
      entry,
      "employmentType",
      "employment",
      "workType",
      "jobType",
      "contractType",
      "positionType",
      "employmentTypeSchema",
      "schemaEmploymentType",
    ),
  );
  const signalLocation = Boolean(
    resolveListingLocality(entry) ||
      resolveEntryText(entry, "country", "addressCountry") ||
      resolveEntryRecord(entry, "jobLocation"),
  );

  const score = Number(signalCompany) + Number(signalEmployment) + Number(signalLocation);
  return score >= 2;
}

/**
 * @param {Record<string, any>} entry
 * @returns {"post" | "job-post"}
 */
function resolveEntrySchemaType(entry) {
  const explicit = normalizeListingSchemaType(
    resolveEntryText(entry, "schemaType", "contentType", "type"),
  );
  if (explicit) {
    return explicit;
  }

  if (isLikelyJobEntry(entry)) {
    return "job-post";
  }

  return "post";
}

/** @param {Record<string, any>} entry */
function resolveListingEntryTitle(entry) {
  return resolveEntryText(
    entry,
    "position",
    "jobTitle",
    "title",
    "headline",
    "name",
    "metaTitle",
  );
}

/**
 * @param {Record<string, any>} entry
 * @param {string} fallbackName
 */
function resolveListingCompanyName(entry, fallbackName) {
  const hiringOrganization = resolveEntryRecord(entry, "hiringOrganization");
  return format.pickFirstText(
    hiringOrganization?.name,
    resolveEntryText(
      entry,
      "hiringOrganizationName",
      "companyName",
      "companyLabel",
      "company",
      "employer",
    ),
    fallbackName,
  );
}

/** @param {Record<string, any>} entry */
function resolveListingLocality(entry) {
  const jobLocation = resolveEntryRecord(entry, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  const rawLocality = format.pickFirstText(
    address?.addressLocality,
    jobLocation?.addressLocality,
    jobLocation?.name,
    resolveEntryText(
      entry,
      "addressLocality",
      "locationCity",
      "city",
      "locationName",
      "location",
    ),
  );

  const trimmed = rawLocality.trim();
  if (!trimmed) {
    return "";
  }

  const primary = trimmed.split(/[|/]/)[0].trim();
  const parts = primary.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) {
    return primary;
  }

  const countryTokens = format.normalizeStringArray(
    runtimePluginConfig.localityCountryTokens,
  ).map((token) => format.slugify(token));
  const filtered = parts.filter((part) => {
    const normalized = format.slugify(part);
    return normalized && !countryTokens.includes(normalized);
  });

  return filtered[0] || parts[0] || primary;
}

/**
 * @param {Record<string, any>} entry
 * @param {string} lang
 */
function resolveListingCountry(entry, lang) {
  const jobLocation = resolveEntryRecord(entry, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  const rawCountry = format.pickFirstText(
    address?.addressCountry,
    jobLocation?.addressCountry,
    resolveEntryText(entry, "addressCountry", "country"),
  );

  return resolveCountryCode(rawCountry, lang);
}

/** @param {unknown} value */
function normalizeCountryToken(value) {
  return format.slugify(
    format
      .pickFirstText(value)
      .replace(/İ/g, "I")
      .replace(/ı/g, "i")
      .toLowerCase(),
  );
}

/**
 * @param {unknown} value
 * @param {string} [lang]
 */
function resolveCountryCode(value, lang = runtimeI18n.default) {
  const text = format.pickFirstText(value).trim();
  if (!text) {
    return DEFAULT_VALUES.string;
  }

  if (/^[A-Za-z]{2}$/.test(text)) {
    return text.toUpperCase();
  }

  const normalizedToken = normalizeCountryToken(text);
  const fromI18n = resolveCountryCodeFromI18n(lang, normalizedToken);
  if (fromI18n) {
    return fromI18n;
  }

  return DEFAULT_VALUES.string;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function toAlpha2CountryCode(value) {
  const text = format.pickFirstText(value).trim();
  if (!text) {
    return "";
  }

  if (/^[A-Za-z]{2}$/.test(text)) {
    return text.toUpperCase();
  }

  return "";
}

/**
 * @param {string} lang
 * @param {string} normalizedToken
 */
function resolveCountryCodeFromI18n(lang, normalizedToken) {
  if (!normalizedToken) {
    return "";
  }

  const map = format.toRecord(runtimeI18n.t(lang, "seo.jobs.countryCodeMap", null));
  if (!map) {
    return "";
  }

  for (const [mapKey, mapValue] of Object.entries(map)) {
    if (normalizeCountryToken(mapKey) !== normalizedToken) {
      continue;
    }

    const normalized = toAlpha2CountryCode(mapValue);
    if (normalized) {
      return normalized;
    }
  }

  return "";
}

/** @param {unknown} value */
function normalizeEmploymentTypeEnum(value) {
  const normalized = format
    .slugify(format.pickFirstText(value))
    .replace(/-/g, "_")
    .toUpperCase();
  return /^[A-Z][A-Z0-9_]*$/.test(normalized) ? normalized : "";
}

/** @param {string} source @param {string} lang */
function resolveListingEmploymentTypeFromI18n(source, lang) {
  const normalizedSource = normalizeScalarText(source);
  if (!normalizedSource) {
    return "";
  }

  const normalizedNumber = Number(normalizedSource);
  const numericKey = Number.isFinite(normalizedNumber)
    ? String(Math.trunc(normalizedNumber))
    : "";
  const sourceCandidates = format.uniqueStringArray([
    normalizedSource,
    numericKey,
  ]);

  for (const key of sourceCandidates) {
    const keyValue = format.pickFirstText(
      runtimeI18n.t(lang, `seo.home.jobs.employmentTypes.${key}`, ""),
    );
    if (keyValue) {
      return keyValue;
    }
  }

  const map = format.toRecord(runtimeI18n.t(lang, "seo.jobs.employmentTypeMap", null));
  if (!map) {
    return "";
  }

  if (map[normalizedSource] != null) {
    return format.pickFirstText(map[normalizedSource]);
  }

  const normalizedLookup = format.slugify(normalizedSource);
  for (const [mapKey, mapValue] of Object.entries(map)) {
    if (format.slugify(mapKey) !== normalizedLookup) {
      continue;
    }
    return format.pickFirstText(mapValue);
  }

  return "";
}

/**
 * @param {Record<string, any>} entry
 */
function resolveListingEmploymentType(entry) {
  const schemaValue = resolveEntryText(
    entry,
    "schemaEmploymentType",
    "employmentTypeSchema",
    "employmentSchema",
    "jobEmploymentType",
  );
  if (schemaValue) {
    const normalizedSchema = normalizeEmploymentTypeEnum(schemaValue);
    return format.pickFirstText(normalizedSchema, schemaValue, DEFAULT_VALUES.string);
  }

  const rawValue = resolveEntryScalarText(
    entry,
    "employmentType",
    "employment",
    "workType",
    "jobType",
    "contractType",
    "positionType",
  );
  if (!rawValue) {
    return DEFAULT_VALUES.string;
  }

  const lang = format.pickFirstText(resolveEntryText(entry, "lang"), runtimeI18n.default);
  const mapped = resolveListingEmploymentTypeFromI18n(rawValue, lang);
  const normalizedEnum = normalizeEmploymentTypeEnum(
    format.pickFirstText(mapped, rawValue),
  );
  return format.pickFirstText(normalizedEnum, mapped, rawValue, DEFAULT_VALUES.string);
}

/**
 * @param {Record<string, any>} entry
 * @param {string} baseUrl
 */
function resolveListingCompanyUrl(entry, baseUrl) {
  const hiringOrganization = resolveEntryRecord(entry, "hiringOrganization");
  const source = format.pickFirstText(
    hiringOrganization?.url,
    resolveEntryText(entry, "hiringOrganizationUrl", "companyUrl", "employerUrl"),
  );
  return source ? format.resolveUrl(source, baseUrl) : "";
}

/** @param {Record<string, any>} entry */
function resolveListingCompanySameAs(entry) {
  const hiringOrganization = resolveEntryRecord(entry, "hiringOrganization");
  const candidates = [
    hiringOrganization?.sameAs,
    resolveEntryValue(entry, "companySameAs"),
    resolveEntryValue(entry, "employerSameAs"),
    resolveEntryValue(entry, "sameAs"),
  ];

  for (const candidate of candidates) {
    const normalized = format.normalizeStringArray(candidate);
    if (normalized.length) {
      return normalized;
    }
  }

  return [];
}

/**
 * @param {Record<string, any>} entry
 * @param {string} url
 */
function resolveListingIdentifierValue(entry, url) {
  const explicit = resolveEntryText(
    entry,
    "jobId",
    "jobIdentifier",
    "identifier",
    "id",
    "slug",
  );
  if (explicit) {
    return format.slugify(explicit);
  }

  const match = url.match(/\/([^/]+)\/?$/);
  return match?.[1] ?? "";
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
 * @param {{ defaultHiringOrganizationName?: string, defaultIdentifierName?: string }} [options]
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
  options,
) {
  if (!entries.length) {
    return null;
  }

  const defaultHiringOrganizationName = format.pickFirstText(
    options?.defaultHiringOrganizationName,
  );
  const defaultIdentifierName = format.pickFirstText(
    options?.defaultIdentifierName,
    defaultHiringOrganizationName,
  );

  const itemListElement = entries
    .map((entry, index) => {
      const urlSource = resolveEntryText(entry, "canonical", "url");
      const title = resolveListingEntryTitle(entry);
      if (!urlSource || !title) {
        return null;
      }
      const url = format.resolveUrl(urlSource, baseUrl);
      const schemaType = resolveEntrySchemaType(entry);

      if (schemaType === "job-post") {
        const companyName = resolveListingCompanyName(
          entry,
          defaultHiringOrganizationName,
        );
        const companyUrl = resolveListingCompanyUrl(entry, baseUrl);
        const companySameAs = resolveListingCompanySameAs(entry);
        const locality = resolveListingLocality(entry);
        const country = resolveListingCountry(entry, lang);
        const countryCode = country === DEFAULT_VALUES.string ? "" : country;
        const employmentType = resolveListingEmploymentType(entry);
        const datePosted =
          format.lastMod(
            resolveEntryText(entry, "datePosted", "datePublished", "date"),
          ) ??
          "";
        const description = resolveEntryText(
          entry,
          "description",
          "summary",
          "excerpt",
        );
        const identifierValue = resolveListingIdentifierValue(entry, url);
        /** @type {Record<string, any>} */
        const jobPosting = {
          "@type": "JobPosting",
          "@id": `${url}#jobposting`,
          title,
          ...(companyName
            ? {
                hiringOrganization: {
                  "@type": "Organization",
                  name: companyName,
                  ...(companyUrl ? { url: companyUrl } : {}),
                  ...(companySameAs.length ? { sameAs: companySameAs } : {}),
                },
              }
            : {}),
          ...((locality || countryCode) && {
            jobLocation: {
              "@type": "Place",
              address: {
                "@type": "PostalAddress",
                ...(locality ? { addressLocality: locality } : {}),
                ...(countryCode ? { addressCountry: countryCode } : {}),
              },
            },
          }),
          ...(employmentType ? { employmentType } : {}),
          ...(datePosted ? { datePosted } : {}),
          ...(identifierValue
            ? {
                identifier: {
                  "@type": "PropertyValue",
                  name: format.pickFirstText(defaultIdentifierName, "Job"),
                  value: identifierValue,
                },
              }
            : {}),
          ...(description ? { description } : {}),
          url,
        };

        return {
          "@type": "ListItem",
          position: startPosition + index,
          item: jobPosting,
        };
      }

      const description = resolveEntryText(entry, "description", "summary", "excerpt");
      const datePublished = format.lastMod(resolveEntryText(entry, "datePublished", "date"));
      const dateModified = format.lastMod(resolveEntryText(entry, "dateModified", "updated"));
      const imageSource = resolveEntryText(entry, "cover", "image");
      const image = imageSource ? format.resolveUrl(imageSource, baseUrl) : "";
      const timeRequired = format.toDurationIso(
        resolveEntryText(entry, "readingTime"),
      );
      const blogPosting = {
        "@type": "BlogPosting",
        "@id": `${url}#blogposting`,
        headline: title,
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
  const configuredSiteName = format.pickFirstText(
    config?.identity?.name,
    config?.identity?.title,
    author,
  );
  const owner = runtimeI18n.t(lang, "site.owner", fallbackOwner);
  const titleFromI18n = runtimeI18n.t(
    lang,
    "site.title",
    FALLBACK_TITLES[lang] ??
      FALLBACK_TITLES[runtimeI18n.default] ??
      fallbackOwner,
  );
  const normalizedTitleFromI18n = format.pickFirstText(titleFromI18n).trim();
  const title =
    normalizedTitleFromI18n && !/^-+$/.test(normalizedTitleFromI18n)
      ? normalizedTitleFromI18n
      : format.pickFirstText(configuredSiteName, DEFAULT_VALUES.string);
  const description = runtimeI18n.t(
    lang,
    "site.description",
    FALLBACK_DESCRIPTIONS[lang] ??
      FALLBACK_DESCRIPTIONS[runtimeI18n.default] ??
      DEFAULT_VALUES.string,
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
  return format.pickFirstText(
    front?.metaTitle,
    front?.title,
    DEFAULT_VALUES.string,
  );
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
  let bestScore = DEFAULT_VALUES.number;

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
  const baseName = format.pickFirstText(
    runtimeI18n.t(lang, "seo.home.page.name", ""),
    runtimeI18n.t(lang, "seo.listing.page.name", ""),
    resolvePageTitle(front),
    DEFAULT_VALUES.string,
  );
  if (isHomePage || pageIndex <= 1) {
    return baseName;
  }

  const pattern = format.pickFirstText(
    runtimeI18n.t(lang, "seo.home.page.pageName", ""),
    runtimeI18n.t(lang, "seo.listing.page.pageName", ""),
    DEFAULT_VALUES.string,
  );
  if (pattern === DEFAULT_VALUES.string) {
    return pattern;
  }

  return pattern
    .replace(/\{\{page\}\}/g, String(pageIndex))
    .replace(/\{\{name\}\}/g, baseName);
}

/** @param {Array<Record<string, any>>} entries */
function resolveListingTypeForEntries(entries) {
  let jobCount = 0;
  let postCount = 0;
  entries.forEach((entry) => {
    const type = resolveEntrySchemaType(entry);
    if (type === "job-post") {
      jobCount += 1;
      return;
    }
    if (type === "post") {
      postCount += 1;
    }
  });

  if (!jobCount && !postCount) {
    return "post";
  }

  if (jobCount >= postCount && jobCount > 0) {
    return "job-post";
  }

  return "post";
}

/**
 * @param {string} lang
 * @param {number} pageIndex
 * @param {Array<Record<string, any>>} [entries]
 */
function resolveHomeItemListName(lang, pageIndex, entries = []) {
  const listingType = resolveListingTypeForEntries(entries);
  const isJobListing = listingType === "job-post";
  const baseName = isJobListing
    ? format.pickFirstText(
        runtimeI18n.t(lang, "seo.home.jobs.itemList.name", ""),
        runtimeI18n.t(lang, "seo.home.itemList.name", ""),
        runtimeI18n.t(lang, "seo.listing.itemList.name", ""),
        DEFAULT_VALUES.string,
      )
    : format.pickFirstText(
        runtimeI18n.t(lang, "seo.home.itemList.name", ""),
        runtimeI18n.t(lang, "seo.listing.itemList.name", ""),
        DEFAULT_VALUES.string,
      );
  if (pageIndex <= 1) {
    return baseName;
  }

  const pattern = isJobListing
    ? format.pickFirstText(
        runtimeI18n.t(lang, "seo.home.jobs.itemList.pageName", ""),
        runtimeI18n.t(lang, "seo.home.itemList.pageName", ""),
        runtimeI18n.t(lang, "seo.listing.itemList.pageName", ""),
        DEFAULT_VALUES.string,
      )
    : format.pickFirstText(
        runtimeI18n.t(lang, "seo.home.itemList.pageName", ""),
        runtimeI18n.t(lang, "seo.listing.itemList.pageName", ""),
        DEFAULT_VALUES.string,
      );
  if (pattern === DEFAULT_VALUES.string) {
    return pattern;
  }

  return pattern
    .replace(/\{\{page\}\}/g, String(pageIndex))
    .replace(/\{\{name\}\}/g, baseName);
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

/** @param {unknown} value */
function useRuntimePluginConfig(value) {
  const record = format.toRecord(value);
  runtimePluginConfig = record
    ? { ...DEFAULT_PLUGIN_CONFIG, ...record }
    : { ...DEFAULT_PLUGIN_CONFIG };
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
  useRuntimePluginConfig,
  getRuntimeI18n,
  getRuntimeCollections,
  getRuntimePluginConfig,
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
  useRuntimePluginConfig,
  getRuntimeI18n,
  getRuntimeCollections,
  getRuntimePluginConfig,
};

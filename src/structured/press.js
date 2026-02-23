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

/** @param {unknown} value */
function isUrlLike(value) {
  const text = format.pickFirstText(value);
  return (
    text.startsWith("http://") ||
    text.startsWith("https://") ||
    text.startsWith("/") ||
    text.startsWith("~/") ||
    text.startsWith("./") ||
    text.startsWith("../")
  );
}

/**
 * @param {unknown} source
 * @param {Array<unknown>} target
 */
function pushPressSource(source, target) {
  if (Array.isArray(source)) {
    source.forEach((entry) => target.push(entry));
    return;
  }

  const record = format.toRecord(source);
  if (!record) {
    return;
  }

  const groupedKeys = [
    "items",
    "entries",
    "list",
    "pressItems",
    "mentions",
    "coverage",
    "articles",
    "news",
  ];
  groupedKeys.forEach((key) => {
    if (Array.isArray(record[key])) {
      record[key].forEach((entry) => target.push(entry));
    }
  });

  const hasEntryShape = [
    "headline",
    "title",
    "name",
    "url",
    "link",
    "href",
    "canonical",
  ].some((key) => Object.prototype.hasOwnProperty.call(record, key));
  if (hasEntryShape) {
    target.push(record);
    return;
  }

  Object.entries(record).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((entry) => target.push(entry));
      return;
    }

    if (isUrlLike(value)) {
      target.push({ headline: key, url: value });
      return;
    }

    const nested = format.toRecord(value);
    if (!nested) {
      return;
    }

    target.push({
      ...nested,
      headline: pickFirstMeaningfulText(
        nested.headline,
        nested.title,
        nested.name,
        key,
      ),
    });
  });
}

/** @param {unknown} value */
function normalizeNewsPathList(value) {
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
 * @param {{ newsItemsPaths?: string[] }} pluginConfig
 */
function resolveNewsPathSources(front, derived, pluginConfig) {
  const paths = normalizeNewsPathList(pluginConfig?.newsItemsPaths);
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
function normalizePressItemType(value) {
  const normalized = format.pickFirstText(value).toLowerCase();
  if (normalized === "article") {
    return "Article";
  }

  if (normalized === "newsarticle" || normalized === "news-article") {
    return "NewsArticle";
  }

  return "NewsArticle";
}

/** @param {unknown} value */
function resolvePublisherName(value) {
  const text = pickFirstMeaningfulText(value);
  if (!text || /^https?:\/\//i.test(text)) {
    return "";
  }

  return text;
}

/** @param {string} value */
function isValidDateParts(year, month, day) {
  const yyyy = Number(year);
  const mm = Number(month);
  const dd = Number(day);
  if (!Number.isFinite(yyyy) || !Number.isFinite(mm) || !Number.isFinite(dd)) {
    return false;
  }

  if (yyyy < 1900 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) {
    return false;
  }

  const date = new Date(Date.UTC(yyyy, mm - 1, dd));
  return (
    date.getUTCFullYear() === yyyy &&
    date.getUTCMonth() === mm - 1 &&
    date.getUTCDate() === dd
  );
}

/** @param {string} url */
function resolveDatePublishedFromUrl(url) {
  const normalized = format.pickFirstText(url);
  if (!normalized) {
    return "";
  }

  const slashPattern = /(?:^|\/)(\d{4})\/(\d{2})\/(\d{2})(?:\/|$)/;
  const slashMatch = normalized.match(slashPattern);
  if (slashMatch && isValidDateParts(slashMatch[1], slashMatch[2], slashMatch[3])) {
    return `${slashMatch[1]}-${slashMatch[2]}-${slashMatch[3]}`;
  }

  const dashPattern = /(?:^|\/)(\d{4})-(\d{2})-(\d{2})(?:\/|$)/;
  const dashMatch = normalized.match(dashPattern);
  if (dashMatch && isValidDateParts(dashMatch[1], dashMatch[2], dashMatch[3])) {
    return `${dashMatch[1]}-${dashMatch[2]}-${dashMatch[3]}`;
  }

  return "";
}

/** @param {unknown} value @param {string} baseUrl */
function normalizePressItem(value, baseUrl) {
  const record = format.toRecord(value);
  if (!record) {
    return null;
  }

  const headline = pickFirstMeaningfulText(
    record.headline,
    record.title,
    record.name,
  );
  const url = format.resolveUrl(
    format.pickFirstText(record.url, record.link, record.href, record.canonical),
    baseUrl,
  );
  if (!headline || !url) {
    return null;
  }

  const publisherRecord = format.toRecord(record.publisher);
  const publisherName = resolvePublisherName(
    pickFirstMeaningfulText(
      record.publisherName,
      publisherRecord?.name,
      format.isString(record.publisher) ? record.publisher : "",
      record.sourceName,
      record.source,
    ),
  );
  const explicitDate =
    format.lastMod(
      format.pickFirstText(
        record.datePublished,
        record.publishedAt,
        record.published,
        record.publishDate,
        record.date,
      ),
    ) ?? "";
  const datePublished = explicitDate || resolveDatePublishedFromUrl(url);

  return {
    type: normalizePressItemType(
      format.pickFirstText(
        record.itemType,
        record.articleType,
        record.schemaType,
        record.type,
      ),
    ),
    headline,
    url,
    datePublished,
    publisherName,
  };
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} baseUrl
 * @param {{ newsItemsPaths?: string[] }} pluginConfig
 */
function resolvePressEntries(front, derived, baseUrl, pluginConfig) {
  const rawSources = [
    ...resolveNewsPathSources(front, derived, pluginConfig),
    front?.pressItems,
    derived?.pressItems,
    front?.pressList,
    derived?.pressList,
    front?.press,
    derived?.press,
    front?.mediaMentions,
    derived?.mediaMentions,
    front?.mediaCoverage,
    derived?.mediaCoverage,
    front?.news,
    derived?.news,
  ];

  /** @type {Array<unknown>} */
  const rawEntries = [];
  rawSources.forEach((source) => pushPressSource(source, rawEntries));

  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Array<{ type: string, headline: string, url: string, datePublished: string, publisherName: string }>} */
  const entries = [];

  rawEntries.forEach((item) => {
    const normalized = normalizePressItem(item, baseUrl);
    if (!normalized) {
      return;
    }

    const key = format.pickFirstText(
      normalized.url,
      format.slugify(normalized.headline),
    );
    if (key && seen.has(key)) {
      return;
    }
    if (key) {
      seen.add(key);
    }
    entries.push(normalized);
  });

  entries.sort((a, b) => {
    const left = format.pickFirstText(b.datePublished, b.headline);
    const right = format.pickFirstText(a.datePublished, a.headline);
    return left.localeCompare(right);
  });

  return entries;
}

/** @param {string} value */
function isMeaningfulText(value) {
  const text = format.pickFirstText(value).trim();
  return Boolean(text) && !/^[-]+$/.test(text);
}

/** @param {string} lang @param {string} pageName */
function resolvePressItemListName(lang, pageName) {
  const runtimeI18n = helper.getRuntimeI18n();
  const candidate = format.pickFirstText(
    runtimeI18n.t(lang, "seo.press.itemList.name", ""),
    runtimeI18n.t(lang, "seo.press.itemList.title", ""),
    runtimeI18n.t(lang, "seo.press.itemList.defaultName", ""),
    runtimeI18n.t(lang, "seo.press.page.itemList.name", ""),
  );

  if (isMeaningfulText(candidate)) {
    return candidate;
  }

  return isMeaningfulText(pageName) ? pageName : "";
}

/**
 * @param {{ type: string, headline: string, url: string, datePublished: string, publisherName: string }[]} entries
 * @param {string} canonicalUrl
 * @param {string} websiteUrl
 * @param {string} pageName
 */
function filterPressEntries(entries, canonicalUrl, websiteUrl, pageName) {
  const normalizedCanonical = format.resolveUrl(canonicalUrl, "");
  const normalizedWebsite = format.resolveUrl(websiteUrl, "");
  const normalizedPageName = format.slugify(pageName);

  return entries.filter((entry) => {
    const normalizedUrl = format.resolveUrl(entry.url, "");
    if (!normalizedUrl) {
      return false;
    }

    if (
      normalizedUrl === normalizedCanonical ||
      normalizedUrl === normalizedWebsite
    ) {
      return false;
    }

    const headlineKey = format.slugify(entry.headline);
    if (normalizedPageName && headlineKey === normalizedPageName) {
      return false;
    }

    return true;
  });
}

/**
 * @param {Array<{ type: string, headline: string, url: string, datePublished: string, publisherName: string }>} entries
 * @param {string} lang
 * @param {string} pageName
 */
function buildPressItemList(entries, lang, pageName) {
  if (!entries.length) {
    return null;
  }

  const itemListName = resolvePressItemListName(lang, pageName);

  return {
    "@type": "ItemList",
    ...(itemListName ? { name: itemListName } : {}),
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    numberOfItems: entries.length,
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": entry.type,
        "@id": entry.url,
        headline: entry.headline,
        url: entry.url,
        ...(entry.datePublished ? { datePublished: entry.datePublished } : {}),
        ...(entry.publisherName
          ? {
              publisher: {
                "@type": "Organization",
                name: entry.publisherName,
              },
            }
          : {}),
      },
    })),
  };
}

function buildPressStructuredData(
  front,
  derived,
  lang,
  canonicalUrl,
  ogImage,
  config,
  pluginConfig,
) {
  const siteData = helper.buildSiteData(config, lang);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const publisherType = resolvePublisherType(pluginConfig);
  const personUrl = websiteUrl;
  const organizationUrl = format.resolveUrl(config?.identity?.url, baseUrl);
  const organizationName = format.pickFirstText(
    config?.identity?.author,
    config?.identity?.name,
    config?.identity?.title,
    siteData.title,
    DEFAULT_VALUES.string,
  );
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const organizationId = helper.buildEntityId(organizationUrl || websiteUrl, "org");
  const publisherId = publisherType === "organization" ? organizationId : personId;
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");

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
  const personJobTitleCandidate = format.pickFirstText(
    config?.identity?.jobTitle,
    siteData.role,
  );
  const personJobTitle =
    personJobTitleCandidate &&
    personJobTitleCandidate !== DEFAULT_VALUES.string
      ? personJobTitleCandidate
      : "";
  const dateModified =
    format.lastMod(front.updated) ?? format.lastMod(front.date) ?? "";
  const primaryImageObject = helper.resolvePrimaryImageObject(front, canonicalUrl, ogImage);
  const primaryImageId = primaryImageObject?.["@id"] ?? "";
  const personImageObject = helper.resolvePersonImageObject(config, baseUrl, websiteUrl);
  const personImageId = personImageObject?.["@id"] ?? "";
  const organizationLogoObject = resolveOrganizationLogoObject(
    config,
    baseUrl,
    websiteUrl,
  );
  const organizationLogoId = organizationLogoObject?.["@id"] ?? "";
  const organizationSameAs = helper.resolveSocialProfiles(config);
  const pressEntries = filterPressEntries(
    resolvePressEntries(front, derived, baseUrl, pluginConfig),
    canonicalUrl,
    websiteUrl,
    pageName,
  );
  const itemList = buildPressItemList(pressEntries, lang, pageName);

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
      "@type": ["WebPage", "CollectionPage"],
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      ...(pageDescription ? { description: pageDescription } : {}),
      isPartOf: { "@id": websiteId },
      about: { "@id": publisherId },
      ...(itemList ? { mainEntity: itemList } : {}),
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
  id: "press",
  build: buildPressStructuredData,
};

export default API;

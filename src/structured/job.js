import { format } from "@shevky/base";

import { DEFAULT_VALUES } from "../constants.js";
import helper from "../helpers.js";

const DEFAULT_VALID_THROUGH_DAYS = 60;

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
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string[]} keys
 */
function resolveValue(front, derived, keys) {
  for (const key of keys) {
    if (front?.[key] != null) {
      return front[key];
    }
    if (derived?.[key] != null) {
      return derived[key];
    }
  }

  return null;
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {...string} keys
 */
function resolveText(front, derived, ...keys) {
  const values = keys.map((key) => resolveValue(front, derived, [key]));
  return pickFirstMeaningfulText(...values);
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
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {...string} keys
 */
function resolveRecord(front, derived, ...keys) {
  for (const key of keys) {
    const record = format.toRecord(resolveValue(front, derived, [key]));
    if (record) {
      return record;
    }
  }

  return null;
}

/** @param {unknown} value */
function normalizeStringList(value) {
  if (Array.isArray(value)) {
    return format.uniqueStringArray(value);
  }

  const text = format.pickFirstText(value);
  if (text) {
    return format.uniqueStringArray(format.toLocaleArray(text));
  }

  return [];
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

/** @param {unknown} value */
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

/** @param {string} lang @param {string} normalizedToken */
function resolveCountryCodeFromI18n(lang, normalizedToken) {
  if (!normalizedToken) {
    return "";
  }

  const map = format.toRecord(
    helper.getRuntimeI18n().t(lang, "seo.jobs.countryCodeMap", null),
  );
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

/** @param {unknown} value @param {string} lang */
function resolveCountryCode(value, lang) {
  const text = format.pickFirstText(value).trim();
  if (!text) {
    return "";
  }

  const direct = toAlpha2CountryCode(text);
  if (direct) {
    return direct;
  }

  return resolveCountryCodeFromI18n(lang, normalizeCountryToken(text));
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {{ localityCountryTokens?: string[] }} pluginConfig
 */
function resolveJobLocality(front, derived, pluginConfig) {
  const jobLocation = resolveRecord(front, derived, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  const rawLocality = pickFirstMeaningfulText(
    address?.addressLocality,
    jobLocation?.addressLocality,
    jobLocation?.name,
    resolveText(
      front,
      derived,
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
    pluginConfig?.localityCountryTokens,
  ).map((token) => format.slugify(token));
  const filtered = parts.filter((part) => {
    const normalized = format.slugify(part);
    return normalized && !countryTokens.includes(normalized);
  });

  return filtered[0] || parts[0] || primary;
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 */
function resolveJobCountry(front, derived, lang) {
  const jobLocation = resolveRecord(front, derived, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  const rawCountry = pickFirstMeaningfulText(
    address?.addressCountry,
    jobLocation?.addressCountry,
    resolveText(front, derived, "addressCountry", "country"),
  );

  return resolveCountryCode(rawCountry, lang);
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveJobRegion(front, derived) {
  const jobLocation = resolveRecord(front, derived, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  return pickFirstMeaningfulText(
    address?.addressRegion,
    jobLocation?.addressRegion,
    resolveText(front, derived, "addressRegion", "region", "state", "province"),
  );
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveJobStreetAddress(front, derived) {
  const jobLocation = resolveRecord(front, derived, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  return pickFirstMeaningfulText(
    address?.streetAddress,
    jobLocation?.streetAddress,
    resolveText(
      front,
      derived,
      "streetAddress",
      "addressText",
      "addressLine1",
      "addressLine",
      "street",
      "locationAddress",
    ),
  );
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveJobPostalCode(front, derived) {
  const jobLocation = resolveRecord(front, derived, "jobLocation");
  const address = format.toRecord(jobLocation?.address);
  return pickFirstMeaningfulText(
    address?.postalCode,
    jobLocation?.postalCode,
    resolveText(front, derived, "postalCode", "zip", "zipcode", "zipCode"),
  );
}

/** @param {unknown} value */
function normalizeEmploymentTypeEnum(value) {
  const normalized = format
    .slugify(format.pickFirstText(value))
    .replace(/-/g, "_")
    .toUpperCase();
  return /^[A-Z][A-Z0-9_]*$/.test(normalized) ? normalized : "";
}

/** @param {unknown} value @param {string} lang */
function resolveEmploymentTypeFromI18n(value, lang) {
  const source = normalizeScalarText(value);
  if (!source) {
    return "";
  }

  const normalizedNumber = Number(source);
  const numericKey = Number.isFinite(normalizedNumber)
    ? String(Math.trunc(normalizedNumber))
    : "";
  const sourceCandidates = format.uniqueStringArray([source, numericKey]);

  for (const key of sourceCandidates) {
    const keyValue = format.pickFirstText(
      helper.getRuntimeI18n().t(lang, `seo.home.jobs.employmentTypes.${key}`, ""),
    );
    if (keyValue) {
      return keyValue;
    }
  }

  const map = format.toRecord(
    helper.getRuntimeI18n().t(lang, "seo.jobs.employmentTypeMap", null),
  );
  if (!map) {
    return "";
  }

  if (map[source] != null) {
    return format.pickFirstText(map[source]);
  }

  const normalizedSource = format.slugify(source);
  for (const [mapKey, mapValue] of Object.entries(map)) {
    if (format.slugify(mapKey) !== normalizedSource) {
      continue;
    }
    return format.pickFirstText(mapValue);
  }

  return "";
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 */
function resolveEmploymentType(front, derived, lang) {
  const schemaValue = normalizeScalarText(
    resolveValue(front, derived, [
      "schemaEmploymentType",
      "employmentTypeSchema",
      "employmentSchema",
      "jobEmploymentType",
    ]),
  );
  if (schemaValue) {
    const normalizedSchema = normalizeEmploymentTypeEnum(schemaValue);
    return pickFirstMeaningfulText(normalizedSchema, schemaValue);
  }

  const rawValue = normalizeScalarText(
    resolveValue(front, derived, [
      "employmentType",
      "employment",
      "workType",
      "jobType",
      "contractType",
      "positionType",
    ]),
  );
  const source = pickFirstMeaningfulText(schemaValue, rawValue);
  if (!source) {
    return "";
  }

  const mapped = resolveEmploymentTypeFromI18n(source, lang);
  const normalizedEnum = normalizeEmploymentTypeEnum(mapped || source);
  return pickFirstMeaningfulText(normalizedEnum, mapped, source);
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveDatePosted(front, derived) {
  return (
    format.lastMod(
      resolveText(front, derived, "datePosted", "publishedAt", "datePublished", "date"),
    ) ?? ""
  );
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveJobDescription(front, derived) {
  return pickFirstMeaningfulText(
    resolveText(
      front,
      derived,
      "description",
      "jobDescription",
      "summary",
      "excerpt",
    ),
  );
}

/** @param {string} dateText @param {number} dayOffset */
function offsetDate(dateText, dayOffset) {
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  date.setUTCDate(date.getUTCDate() + dayOffset);
  return date.toISOString().split("T")[0];
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} datePosted
 * @param {{ jobValidThroughDays?: number }} pluginConfig
 */
function resolveValidThrough(front, derived, datePosted, pluginConfig) {
  const explicit =
    format.lastMod(
      resolveText(
        front,
        derived,
        "validThrough",
        "expirationDate",
        "expiresAt",
        "expiryDate",
        "applicationDeadline",
        "closingDate",
      ),
    ) ?? "";
  if (explicit) {
    return explicit;
  }

  const configuredDayCount = Number(pluginConfig?.jobValidThroughDays);
  const dayCount =
    Number.isFinite(configuredDayCount) && configuredDayCount > 0
      ? Math.round(configuredDayCount)
      : DEFAULT_VALID_THROUGH_DAYS;

  const baseDate = datePosted || new Date().toISOString().split("T")[0];
  return offsetDate(baseDate, dayCount);
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} baseUrl
 * @param {string} fallbackName
 */
function resolveHiringOrganization(front, derived, baseUrl, fallbackName) {
  const hiringOrganizationRecord = resolveRecord(front, derived, "hiringOrganization");
  const name = pickFirstMeaningfulText(
    hiringOrganizationRecord?.name,
    resolveText(
      front,
      derived,
      "hiringOrganizationName",
      "companyName",
      "companyLabel",
      "company",
      "employer",
    ),
    fallbackName,
  );

  const urlSource = pickFirstMeaningfulText(
    hiringOrganizationRecord?.url,
    resolveText(front, derived, "hiringOrganizationUrl", "companyUrl", "employerUrl"),
  );
  const url = urlSource ? format.resolveUrl(urlSource, baseUrl) : "";

  const sameAs = normalizeStringList(
    hiringOrganizationRecord?.sameAs ??
      resolveValue(front, derived, ["companySameAs", "employerSameAs", "sameAs"]),
  );

  const logoSource = pickFirstMeaningfulText(
    hiringOrganizationRecord?.logo,
    resolveText(front, derived, "hiringOrganizationLogo", "companyLogo", "employerLogo"),
  );
  const logo = logoSource ? format.resolveUrl(logoSource, baseUrl) : "";

  if (!name && !url && !sameAs.length && !logo) {
    return null;
  }

  const organizationId = url ? helper.buildEntityId(url, "organization") : "";
  return {
    "@type": "Organization",
    ...(organizationId ? { "@id": organizationId } : {}),
    ...(name ? { name } : {}),
    ...(url ? { url } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(logo ? { logo } : {}),
  };
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveIdentifierValue(front, derived) {
  const explicit = resolveText(
    front,
    derived,
    "jobId",
    "jobIdentifier",
    "identifier",
    "id",
    "uuid",
    "slug",
  );
  if (explicit) {
    return explicit;
  }

  return "";
}

/** @param {unknown} value */
function parseBooleanLike(value) {
  if (format.isBoolean(value)) {
    return value;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    if (value === 1) {
      return true;
    }
    if (value === 0) {
      return false;
    }
  }

  const text = format.pickFirstText(value).toLowerCase();
  if (!text) {
    return null;
  }

  if (["true", "1", "yes", "y"].includes(text)) {
    return true;
  }
  if (["false", "0", "no", "n"].includes(text)) {
    return false;
  }

  return null;
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveDirectApply(front, derived) {
  const value = resolveValue(front, derived, [
    "directApply",
    "applyDirect",
    "direct_apply",
    "isDirectApply",
  ]);
  return parseBooleanLike(value);
}

/** @param {unknown} value */
function toFiniteNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 */
function resolveBaseSalary(front, derived) {
  const baseSalaryRecord = resolveRecord(front, derived, "baseSalary");
  if (baseSalaryRecord && baseSalaryRecord.currency && baseSalaryRecord.value) {
    return baseSalaryRecord;
  }

  const currency = resolveText(front, derived, "salaryCurrency", "currency");
  if (!currency) {
    return null;
  }

  const salaryValue = toFiniteNumber(
    resolveValue(front, derived, ["salary", "salaryValue", "baseSalaryValue"]),
  );
  const minValue = toFiniteNumber(
    resolveValue(front, derived, ["salaryMin", "salaryFrom", "minSalary"]),
  );
  const maxValue = toFiniteNumber(
    resolveValue(front, derived, ["salaryMax", "salaryTo", "maxSalary"]),
  );
  const unitText = resolveText(
    front,
    derived,
    "salaryUnit",
    "salaryUnitText",
    "salaryPeriod",
  );

  if (salaryValue == null && minValue == null && maxValue == null) {
    return null;
  }

  return {
    "@type": "MonetaryAmount",
    currency,
    value: {
      "@type": "QuantitativeValue",
      ...(salaryValue != null ? { value: salaryValue } : {}),
      ...(minValue != null ? { minValue } : {}),
      ...(maxValue != null ? { maxValue } : {}),
      ...(unitText ? { unitText } : {}),
    },
  };
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 * @param {{ localityCountryTokens?: string[] }} pluginConfig
 */
function resolveJobLocation(front, derived, lang, pluginConfig) {
  const locality = resolveJobLocality(front, derived, pluginConfig);
  const country = resolveJobCountry(front, derived, lang);
  const region = resolveJobRegion(front, derived);
  const streetAddress = resolveJobStreetAddress(front, derived);
  const postalCode = resolveJobPostalCode(front, derived);
  if (!locality && !country && !region && !streetAddress && !postalCode) {
    return null;
  }

  return {
    "@type": "Place",
    address: {
      "@type": "PostalAddress",
      ...(streetAddress ? { streetAddress } : {}),
      ...(locality ? { addressLocality: locality } : {}),
      ...(region ? { addressRegion: region } : {}),
      ...(postalCode ? { postalCode } : {}),
      ...(country ? { addressCountry: country } : {}),
    },
  };
}

function buildJobStructuredData(
  front,
  derived,
  lang,
  canonicalUrl,
  ogImageUrl,
  config,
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
  const jobPostingId = helper.buildEntityId(canonicalUrl, "jobposting");
  const organizationName = format.pickFirstText(
    config?.identity?.author,
    config?.identity?.name,
    config?.identity?.title,
    siteData.title,
    DEFAULT_VALUES.string,
  );
  const organizationSameAs = helper.resolveSocialProfiles(config);
  const pageName = helper.resolvePageTitle(front);
  const title = pickFirstMeaningfulText(
    resolveText(front, derived, "position", "jobTitle", "title", "headline", "name"),
    pageName,
  );
  const description = resolveJobDescription(front, derived);
  const pageDescription = pickFirstMeaningfulText(front.description, description);
  const siteDescription = pickFirstMeaningfulText(
    siteData.description,
    pageDescription,
  );
  const datePosted = resolveDatePosted(front, derived);
  const validThrough = resolveValidThrough(front, derived, datePosted, pluginConfig);
  const employmentType = resolveEmploymentType(front, derived, lang);
  const hiringOrganization = resolveHiringOrganization(
    front,
    derived,
    baseUrl,
    organizationName,
  );
  const jobLocation = resolveJobLocation(front, derived, lang, pluginConfig);
  const identifierValue = pickFirstMeaningfulText(
    resolveIdentifierValue(front, derived),
  );
  const identifierFallback = canonicalUrl.match(/\/([^/]+)\/?$/)?.[1] ?? "";
  const identifier = pickFirstMeaningfulText(identifierValue, identifierFallback);
  const directApply = resolveDirectApply(front, derived);
  const baseSalary = resolveBaseSalary(front, derived);
  const keywordsArray = helper.resolveKeywords(derived, front);
  const cleanedKeywords = format.uniqueStringArray(keywordsArray);
  const dateModified =
    format.lastMod(front.updated) ??
    format.lastMod(derived?.updated) ??
    datePosted;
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
      "@type": ["WebPage"],
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      ...(pageDescription ? { description: pageDescription } : {}),
      isPartOf: { "@id": websiteId },
      about: { "@id": publisherId },
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
      ...(dateModified ? { dateModified } : {}),
      ...(primaryImageId ? { primaryImageOfPage: { "@id": primaryImageId } } : {}),
    },
    {
      "@type": "JobPosting",
      "@id": jobPostingId,
      title,
      ...(description ? { description } : {}),
      url: canonicalUrl,
      mainEntityOfPage: { "@id": webpageId },
      inLanguage: helper.resolveLanguageTag(lang),
      ...(datePosted ? { datePosted } : {}),
      ...(validThrough ? { validThrough } : {}),
      ...(employmentType ? { employmentType } : {}),
      ...(hiringOrganization ? { hiringOrganization } : {}),
      ...(jobLocation ? { jobLocation } : {}),
      ...(identifier
        ? {
            identifier: {
              "@type": "PropertyValue",
              name: pickFirstMeaningfulText(siteData.title, "Job"),
              value: identifier,
            },
          }
        : {}),
      ...(directApply == null ? {} : { directApply }),
      ...(baseSalary ? { baseSalary } : {}),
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
  id: "job-post",
  build: buildJobStructuredData,
};

export default API;

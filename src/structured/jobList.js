import { format } from "@shevky/base";
import {
  DEFAULT_VALUES,
  DEFAULT_SEARCH_ACTION_TARGET,
  DEFAULT_SEARCH_QUERY_INPUT,
} from "../constants.js";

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

/** @param {{ publisherType?: string, jobCategoryTokens?: string[], jobUrlTokens?: string[], localityCountryTokens?: string[], contact?: Record<string, any> | null }} pluginConfig */
function resolvePublisherType(pluginConfig) {
  return format.pickFirstText(pluginConfig?.publisherType).toLowerCase() ===
    "organization"
    ? "organization"
    : "person";
}

function resolveOrganizationImageObject(config, baseUrl, websiteUrl) {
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

function buildHomeListingStructuredData(
  front,
  lang,
  canonicalUrl,
  config,
  pluginConfig,
  ogImage,
  runtimeData,
  options,
) {
  const isHomePage = Boolean(options?.includeHomePageType);
  const siteData = helper.buildSiteData(config, lang);
  const authorName = format.pickFirstText(config?.identity?.author);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const personUrl = websiteUrl;
  const organizationUrl = format.resolveUrl(config?.identity?.url, baseUrl);
  const publisherType = resolvePublisherType(pluginConfig);
  const websiteName = pickFirstMeaningfulText(
    pluginConfig.siteName,
    siteData.title,
    config?.identity?.name,
    config?.identity?.title,
    authorName,
    "Website",
  );
  const organizationName = pickFirstMeaningfulText(
    authorName,
    websiteName,
  );
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const organizationId = helper.buildEntityId(organizationUrl || websiteUrl, "org");
  const publisherId = publisherType === "organization" ? organizationId : personId;
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const listingData = helper.resolveHomeListingData(
    front,
    lang,
    config,
    runtimeData,
    baseUrl,
    { dedupeByUrl: true },
  );
  const pageName = helper.resolveListingPageName(
    front,
    lang,
    listingData.pageIndex,
    isHomePage,
  );
  const itemListName = helper.resolveHomeItemListName(
    lang,
    listingData.pageIndex,
    listingData.entries,
  );
  const itemListPersonId = publisherType === "person" ? personId : "";
  const itemList = helper.buildHomeItemList(
    listingData.entries,
    lang,
    baseUrl,
    itemListPersonId,
    websiteId,
    listingData.startIndex + 1,
    itemListName,
    undefined,
    {
      defaultHiringOrganizationName: organizationName,
      defaultIdentifierName: organizationName,
    },
  );
  const dateModified = helper.resolveHomeDateModified(front, listingData.entries);
  const description = format.pickFirstText(front.description, siteData.description);
  const primaryImageObject = helper.resolvePrimaryImageObject(front, canonicalUrl, ogImage);
  const primaryImageId = primaryImageObject?.["@id"] ?? "";
  const personImageObject = helper.resolvePersonImageObject(config, baseUrl, websiteUrl);
  const personImageId = personImageObject?.["@id"] ?? "";
  const organizationImageObject = resolveOrganizationImageObject(
    config,
    baseUrl,
    websiteUrl,
  );
  const organizationImageId = organizationImageObject?.["@id"] ?? "";
  const organizationSameAs = helper.resolveSocialProfiles(config);
  const searchEnabled =
    format.isBoolean(pluginConfig.enableSearchAction)
      ? pluginConfig.enableSearchAction
      : format.boolean(config?.features?.search);
  const potentialAction = searchEnabled
    ? {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: format.resolveUrl(
            format.pickFirstText(
              pluginConfig.searchActionTarget,
              DEFAULT_SEARCH_ACTION_TARGET,
            ),
            baseUrl,
          ),
        },
        "query-input": format.pickFirstText(
          pluginConfig.searchActionQueryInput,
          DEFAULT_SEARCH_QUERY_INPUT,
        ),
      }
    : null;
  const personJobTitleCandidate = format.pickFirstText(
    config?.identity?.jobTitle,
    siteData.role,
  );
  const personJobTitle =
    personJobTitleCandidate &&
    personJobTitleCandidate !== DEFAULT_VALUES.string
      ? personJobTitleCandidate
      : "";
  /** @type {Array<Record<string, any>>} */
  const graph = [
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: websiteUrl,
      name: websiteName,
      inLanguage: helper.resolveLanguageTag(lang),
      description,
      publisher: { "@id": publisherId },
      ...(potentialAction ? { potentialAction } : {}),
    },
    {
      "@type": isHomePage
        ? ["WebPage", "CollectionPage", "HomePage"]
        : ["WebPage", "CollectionPage"],
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      description,
      isPartOf: { "@id": websiteId },
      about: { "@id": publisherId },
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

  if (publisherType === "organization") {
    graph.splice(1, 0, {
      "@type": "Organization",
      "@id": organizationId,
      name: organizationName,
      url: organizationUrl || websiteUrl,
      ...(organizationSameAs.length ? { sameAs: organizationSameAs } : {}),
      ...(organizationImageId ? { logo: { "@id": organizationImageId } } : {}),
    });
  } else {
    graph.splice(1, 0, {
      "@type": "Person",
      "@id": personId,
      name: authorName,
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
    if (organizationImageId && organizationImageObject) {
      graph.push(organizationImageObject);
    }
  } else if (personImageId && personImageObject) {
    graph.push(personImageObject);
  }

  const structured = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  return format.serializeForInlineScript(structured);
}

/**
 * @param {Record<string, any>} front
 * @param {string} lang
 * @param {string} canonicalUrl
 * @param {{ identity?: Record<string, any>, ui?: Record<string, any>, content?: Record<string, any>, features?: Record<string, any> }} config
 * @param {{ enableSearchAction?: boolean | null, searchActionTarget?: string, searchActionQueryInput?: string, publisherType?: string, siteName?: string, jobCategoryTokens?: string[], jobUrlTokens?: string[], localityCountryTokens?: string[], contact?: Record<string, any> | null }} pluginConfig
 * @param {string} ogImage
 * @param {{ pages?: Record<string, Record<string, Array<Record<string, any>>>> } | undefined} runtimeData
 */
function buildHomeStructuredData(
  front,
  lang,
  canonicalUrl,
  config,
  pluginConfig,
  ogImage,
  runtimeData,
) {
  return buildHomeListingStructuredData(
    front,
    lang,
    canonicalUrl,
    config,
    pluginConfig,
    ogImage,
    runtimeData,
    { includeHomePageType: true },
  );
}

/**
 * @param {Record<string, any>} front
 * @param {string} lang
 * @param {string} canonicalUrl
 * @param {{ identity?: Record<string, any>, ui?: Record<string, any>, content?: Record<string, any>, features?: Record<string, any> }} config
 * @param {{ enableSearchAction?: boolean | null, searchActionTarget?: string, searchActionQueryInput?: string, publisherType?: string, siteName?: string, jobCategoryTokens?: string[], jobUrlTokens?: string[], localityCountryTokens?: string[], contact?: Record<string, any> | null }} pluginConfig
 * @param {string} ogImage
 * @param {{ pages?: Record<string, Record<string, Array<Record<string, any>>>> } | undefined} runtimeData
 */
function buildPaginatedHomeStructuredData(
  front,
  lang,
  canonicalUrl,
  config,
  pluginConfig,
  ogImage,
  runtimeData,
) {
  return buildHomeListingStructuredData(
    front,
    lang,
    canonicalUrl,
    config,
    pluginConfig,
    ogImage,
    runtimeData,
    { includeHomePageType: DEFAULT_VALUES.boolean },
  );
}

const API = {
  id: "job-listing",
  build: buildPaginatedHomeStructuredData,
  buildHome: buildHomeStructuredData,
  buildListing: buildHomeListingStructuredData,
};

export default API;

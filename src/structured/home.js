import { format } from "@shevky/base";
import {
  DEFAULT_SEARCH_ACTION_TARGET,
  DEFAULT_SEARCH_QUERY_INPUT,
} from "../constants.js";

import helper from "../helpers.js";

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
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const listingData = helper.resolveHomeListingData(
    front,
    lang,
    config,
    runtimeData,
    baseUrl,
  );
  const pageName = helper.resolveListingPageName(
    front,
    lang,
    listingData.pageIndex,
    isHomePage,
  );
  const itemListName = helper.resolveHomeItemListName(lang, listingData.pageIndex);
  const itemList = helper.buildHomeItemList(
    listingData.entries,
    lang,
    baseUrl,
    personId,
    websiteId,
    listingData.startIndex + 1,
    itemListName,
  );
  const dateModified = helper.resolveHomeDateModified(front, listingData.entries);
  const description = format.pickFirstText(front.description, siteData.description);
  const primaryImageObject = helper.resolvePrimaryImageObject(front, canonicalUrl, ogImage);
  const primaryImageId = primaryImageObject?.["@id"] ?? "";
  const personImageObject = helper.resolvePersonImageObject(config, baseUrl, websiteUrl);
  const personImageId = personImageObject?.["@id"] ?? "";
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
    personJobTitleCandidate && personJobTitleCandidate !== "-"
      ? personJobTitleCandidate
      : "";
  /** @type {Array<Record<string, any>>} */
  const graph = [
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: websiteUrl,
      name: siteData.title ?? "",
      inLanguage: helper.resolveLanguageTag(lang),
      description,
      publisher: { "@id": personId },
      ...(potentialAction ? { potentialAction } : {}),
    },
    {
      "@type": "Person",
      "@id": personId,
      name: authorName,
      url: personUrl,
      sameAs: helper.resolveSocialProfiles(config),
      ...(personImageId ? { image: { "@id": personImageId } } : {}),
      ...(personJobTitle ? { jobTitle: personJobTitle } : {}),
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
      about: { "@id": personId },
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
 * @param {{ enableSearchAction?: boolean | null, searchActionTarget?: string, searchActionQueryInput?: string }} pluginConfig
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
 * @param {{ enableSearchAction?: boolean | null, searchActionTarget?: string, searchActionQueryInput?: string }} pluginConfig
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
    { includeHomePageType: false },
  );
}

const API = {
  id: "home",
  build: buildHomeStructuredData,
  buildPaginated: buildPaginatedHomeStructuredData,
  buildListing: buildHomeListingStructuredData,
};

export default API;

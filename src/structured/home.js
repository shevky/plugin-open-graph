import jobList from "./jobList.js";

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
  return jobList.buildHome(
    front,
    lang,
    canonicalUrl,
    config,
    pluginConfig,
    ogImage,
    runtimeData,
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
  return jobList.build(
    front,
    lang,
    canonicalUrl,
    config,
    pluginConfig,
    ogImage,
    runtimeData,
  );
}

const API = {
  id: "home",
  build: buildHomeStructuredData,
  buildPaginated: buildPaginatedHomeStructuredData,
  buildListing: jobList.buildListing,
};

export default API;

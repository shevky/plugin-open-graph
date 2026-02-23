import { format } from "@shevky/base";

import { DEFAULT_VALUES } from "../constants.js";
import helper from "../helpers.js";

/** @param {{ publisherType?: string }} pluginConfig */
function resolvePublisherType(pluginConfig) {
  return format.pickFirstText(pluginConfig?.publisherType).toLowerCase() ===
    "organization"
    ? "organization"
    : "person";
}

function buildNotFoundStructuredData(
  front,
  _derived,
  lang,
  canonicalUrl,
  _ogImage,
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
  const pageDescription = format.pickFirstText(front?.description, siteData.description);
  const siteDescription = format.pickFirstText(siteData.description);
  const socialProfiles = helper.resolveSocialProfiles(config);

  /** @type {Array<Record<string, any>>} */
  const graph = [
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: websiteUrl,
      name: siteData.title ?? "",
      inLanguage: helper.resolveLanguageTag(lang),
      ...(siteDescription && siteDescription !== DEFAULT_VALUES.string
        ? { description: siteDescription }
        : {}),
      publisher: { "@id": publisherId },
    },
    {
      "@type": "WebPage",
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      ...(pageDescription && pageDescription !== DEFAULT_VALUES.string
        ? { description: pageDescription }
        : {}),
      isPartOf: { "@id": websiteId },
      about: { "@id": publisherId },
    },
  ];

  if (publisherType === "organization") {
    graph.splice(1, 0, {
      "@type": "Organization",
      "@id": organizationId,
      name: organizationName,
      url: organizationUrl || websiteUrl,
      ...(socialProfiles.length ? { sameAs: socialProfiles } : {}),
    });
  } else {
    graph.splice(1, 0, {
      "@type": "Person",
      "@id": personId,
      name: format.pickFirstText(config?.identity?.author),
      url: personUrl,
      ...(socialProfiles.length ? { sameAs: socialProfiles } : {}),
    });
  }

  return format.serializeForInlineScript({
    "@context": "https://schema.org",
    "@graph": graph,
  });
}

const API = {
  id: "not-found",
  build: buildNotFoundStructuredData,
};

export default API;

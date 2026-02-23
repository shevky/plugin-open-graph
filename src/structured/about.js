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

function buildAboutStructuredData(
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
  const cleanedKeywords = format.normalizeStringArray(keywordsArray);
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
      "@type": ["WebPage", "AboutPage"],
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
  id: "about",
  build: buildAboutStructuredData,
};

export default API;

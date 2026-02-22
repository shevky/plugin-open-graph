import { format } from "@shevky/base";

import helper from "../helpers.js";

function buildContactStructuredData(
  front,
  derived,
  lang,
  canonicalUrl,
  ogImage,
  config,
) {
  const siteData = helper.buildSiteData(config, lang);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const personUrl = websiteUrl;
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const authorEmail = format.pickFirstText(config?.identity?.email);

  const pageName = helper.resolvePageTitle(front);
  const pageDescription = format.pickFirstText(
    front.description,
    siteData.description,
  );
  const siteDescription = format.pickFirstText(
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
    personJobTitleCandidate && personJobTitleCandidate !== "-"
      ? personJobTitleCandidate
      : "";
  const availableLanguages = helper.getRuntimeI18n().supported
    .map((code) => helper.resolveLanguageTag(code));
  const cleanedAvailableLanguages = format.uniqueStringArray(availableLanguages);
  const dateModified =
    format.lastMod(front.updated) ?? format.lastMod(front.date) ?? "";
  const primaryImageObject = helper.resolvePrimaryImageObject(front, canonicalUrl, ogImage);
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
      ...(authorEmail ? { email: authorEmail } : {}),
      ...(authorEmail
        ? {
            contactPoint: [
              {
                "@type": "ContactPoint",
                contactType: "general inquiry",
                email: authorEmail,
                ...(cleanedAvailableLanguages.length > 0
                  ? { availableLanguage: cleanedAvailableLanguages }
                  : {}),
              },
            ],
          }
        : {}),
    },
    {
      "@type": ["WebPage", "ContactPage"],
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      description: pageDescription,
      isPartOf: { "@id": websiteId },
      about: { "@id": personId },
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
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

const API = {
  id: "contact",
  build: buildContactStructuredData,
};

export default API;

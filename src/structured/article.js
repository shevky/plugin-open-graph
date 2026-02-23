import { format } from "@shevky/base";

import { DEFAULT_VALUES } from "../constants.js";
import helper from "../helpers.js";

function buildArticleStructuredData(
  front,
  derived,
  lang,
  canonicalUrl,
  ogImageUrl,
  config,
) {
  const runtimeI18n = helper.getRuntimeI18n();
  const siteData = helper.buildSiteData(config, lang);
  const baseUrl = format.pickFirstText(config?.identity?.url, canonicalUrl);
  const websiteUrl = format.resolveUrl("/", baseUrl);
  const personUrl = websiteUrl;
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const blogPostingId = helper.buildEntityId(canonicalUrl, "blogposting");
  const categoryUrlSource = format.pickFirstText(
    front.categoryUrl,
    derived?.categoryUrl,
  );
  const categoryUrl = categoryUrlSource
    ? format.resolveUrl(categoryUrlSource, baseUrl)
    : "";
  const categoryWebpageId = categoryUrl
    ? helper.buildEntityId(categoryUrl, "webpage")
    : "";
  const categoryLabel = format.pickFirstText(
    front.categoryLabel,
    derived?.categoryLabel,
  );
  const homeLabelFallback = lang === "tr" ? "Ana Sayfa" : "Home";
  const homeLabel = format.pickFirstText(
    runtimeI18n.t(lang, "menu.home", homeLabelFallback),
    homeLabelFallback,
  );
  const articleSection = helper.resolveArticleSection(front, derived, lang);
  const keywordsArray = helper.resolveKeywords(derived, front);
  const cleanedKeywords = format.uniqueStringArray(keywordsArray);
  const pageName = helper.resolvePageTitle(front);
  const pageDescription = format.pickFirstText(front.description, siteData.description);
  const siteDescription = format.pickFirstText(siteData.description, pageDescription);
  const datePublished =
    format.lastMod(front.date) ?? format.lastMod(derived?.date) ?? "";
  const dateModified =
    format.lastMod(front.updated) ??
    format.lastMod(derived?.updated) ??
    datePublished;
  const wordCount = format.toPositiveInteger(
    front.wordCount ?? derived?.wordCount,
  );
  const timeRequired = format.toDurationIso(
    format.toPositiveInteger(front.readingTime ?? derived?.readingTime),
  );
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
  const breadcrumb =
    categoryUrl && categoryLabel
      ? {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: homeLabel,
              item: websiteUrl,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: categoryLabel,
              item: categoryUrl,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: pageName,
              item: canonicalUrl,
            },
          ],
        }
      : null;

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
    },
    {
      "@type": ["WebPage"],
      "@id": webpageId,
      url: canonicalUrl,
      name: pageName,
      inLanguage: helper.resolveLanguageTag(lang),
      description: pageDescription,
      isPartOf: { "@id": websiteId },
      about: { "@id": personId },
      ...(breadcrumb ? { breadcrumb } : {}),
      ...(datePublished ? { datePublished } : {}),
      ...(dateModified ? { dateModified } : {}),
      ...(primaryImageId ? { primaryImageOfPage: { "@id": primaryImageId } } : {}),
    },
    {
      "@type": "BlogPosting",
      "@id": blogPostingId,
      headline: pageName,
      description: pageDescription,
      inLanguage: helper.resolveLanguageTag(lang),
      ...(datePublished ? { datePublished } : {}),
      ...(dateModified ? { dateModified } : {}),
      author: { "@id": personId },
      publisher: { "@id": personId },
      mainEntityOfPage: { "@id": webpageId },
      ...(articleSection ? { articleSection } : {}),
      ...(categoryWebpageId ? { about: { "@id": categoryWebpageId } } : {}),
      ...(cleanedKeywords.length ? { keywords: cleanedKeywords } : {}),
      ...(primaryImageId ? { image: { "@id": primaryImageId } } : {}),
      isPartOf: { "@id": websiteId },
      ...(wordCount ? { wordCount } : {}),
      ...(timeRequired ? { timeRequired } : {}),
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
  id: "post",
  build: buildArticleStructuredData,
};

export default API;

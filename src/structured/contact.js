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
function normalizeContactTypeKey(value) {
  return format.slugify(format.pickFirstText(value).toLowerCase());
}

/** @param {string} key */
function resolveContactType(key) {
  const normalized = normalizeContactTypeKey(key);
  const map = {
    general: "general inquiry",
    inquiry: "general inquiry",
    info: "general inquiry",
    support: "customer support",
    customersupport: "customer support",
    customer: "customer support",
    sales: "sales",
    legal: "legal",
    press: "press",
    corporate: "corporate",
    business: "corporate",
    personal: "personal",
    whatsapp: "WhatsApp",
  };

  return map[normalized] ?? format.normalizeLabel(key || "general inquiry", "en");
}

/** @param {unknown} emailsSource */
function resolveEmailEntries(emailsSource) {
  /** @type {Array<{ contactType: string, email: string }>} */
  const entries = [];

  if (format.hasText(emailsSource)) {
    const email = format.pickFirstText(emailsSource);
    if (email) {
      entries.push({ contactType: "general inquiry", email });
    }
    return entries;
  }

  if (Array.isArray(emailsSource)) {
    format.normalizeStringArray(emailsSource).forEach((email) => {
      entries.push({ contactType: "general inquiry", email });
    });
    return entries;
  }

  const record = format.toRecord(emailsSource);
  if (!record) {
    return entries;
  }

  Object.entries(record).forEach(([key, value]) => {
    const emails = Array.isArray(value)
      ? format.normalizeStringArray(value)
      : format.normalizeStringArray(format.toLocaleArray(value));
    emails.forEach((email) => {
      entries.push({
        contactType: resolveContactType(key),
        email,
      });
    });
  });

  return entries;
}

/** @param {unknown} value */
function normalizeWhatsappUrl(value) {
  const digits = format.pickFirstText(value).replace(/\D+/g, "");
  return digits ? `https://wa.me/${digits}` : "";
}

/** @param {{ contact?: Record<string, any> | null }} pluginConfig */
function resolveContactConfig(pluginConfig) {
  const source = format.toRecord(pluginConfig?.contact);
  if (!source) {
    return null;
  }

  const emailsRecord = format.toRecord(source.emails, {});
  const phonesRecord = format.toRecord(source.phones, {});
  const emailEntries = resolveEmailEntries(source.emails);
  const generalEmail = format.pickFirstText(
    emailsRecord.general,
    emailsRecord.main,
    emailsRecord.info,
    emailEntries[0]?.email,
  );
  const mainPhone = format.pickFirstText(
    phonesRecord.main,
    phonesRecord.primary,
    source.telephone,
    source.phone,
  );
  const whatsappPhone = format.pickFirstText(
    phonesRecord.whatsapp,
    phonesRecord.wa,
    source.whatsapp,
  );

  return {
    generalEmail,
    mainPhone,
    whatsappPhone,
    emailEntries,
  };
}

/** @param {{ emailEntries: Array<{ contactType: string, email: string }>, whatsappPhone: string } | null} contactConfig @param {string[]} availableLanguages */
function buildOrganizationContactPoints(contactConfig, availableLanguages) {
  if (!contactConfig) {
    return [];
  }

  const languagePayload = availableLanguages.length
    ? { availableLanguage: availableLanguages }
    : {};

  const points = contactConfig.emailEntries.map((entry) => ({
    "@type": "ContactPoint",
    contactType: entry.contactType,
    email: entry.email,
    ...languagePayload,
  }));

  if (contactConfig.whatsappPhone) {
    const whatsappUrl = normalizeWhatsappUrl(contactConfig.whatsappPhone);
    points.push({
      "@type": "ContactPoint",
      contactType: "WhatsApp",
      telephone: contactConfig.whatsappPhone,
      ...(whatsappUrl ? { url: whatsappUrl } : {}),
      ...languagePayload,
    });
  }

  return points;
}

function buildContactStructuredData(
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
  const websiteId = helper.buildEntityId(websiteUrl, "website");
  const personId = helper.buildEntityId(websiteUrl, "person");
  const organizationId = helper.buildEntityId(organizationUrl || websiteUrl, "org");
  const publisherId = publisherType === "organization" ? organizationId : personId;
  const webpageId = helper.buildEntityId(canonicalUrl, "webpage");
  const authorEmail = format.pickFirstText(config?.identity?.email);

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
  const availableLanguages = helper.getRuntimeI18n().supported
    .map((code) => helper.resolveLanguageTag(code));
  const cleanedAvailableLanguages = format.uniqueStringArray(availableLanguages);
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
  const organizationName = format.pickFirstText(
    config?.identity?.author,
    config?.identity?.name,
    config?.identity?.title,
    siteData.title,
    DEFAULT_VALUES.string,
  );
  const organizationSameAs = helper.resolveSocialProfiles(config);
  const contactConfig = resolveContactConfig(pluginConfig);
  const organizationContactPoints = buildOrganizationContactPoints(
    contactConfig,
    cleanedAvailableLanguages,
  );
  const organizationEmail = pickFirstMeaningfulText(contactConfig?.generalEmail);
  const organizationTelephone = format.pickFirstText(contactConfig?.mainPhone);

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
      "@type": ["WebPage", "ContactPage"],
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
      ...(organizationEmail ? { email: organizationEmail } : {}),
      ...(organizationTelephone ? { telephone: organizationTelephone } : {}),
      ...(organizationContactPoints.length
        ? { contactPoint: organizationContactPoints }
        : {}),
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
  id: "contact",
  build: buildContactStructuredData,
};

export default API;

import { format } from "@shevky/base";

import { PLUGIN_NAME } from "./constants.js";
import helper from "./helpers.js";
import meta from "./meta.js";

/** @param {unknown} file */
function resolveFrontTargets(file) {
  const fileRecord = format.toRecord(file);
  if (!fileRecord) {
    return { front: null, header: null };
  }

  const header = format.toRecord(fileRecord.header);
  const front = format.pickFirstRecord(header?.raw, header);
  if (front && header) {
    return { front, header };
  }

  return { front: null, header: null };
}

/** @param {unknown} value */
function resolveRawFront(value) {
  const record = format.toRecord(value);
  return record ? format.pickFirstRecord(record.raw, record) : null;
}

/**
 * Keep computed plugin fields visible on ContentHeader-like objects that expose `raw`.
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null} header
 */
function syncPluginFieldsToHeader(front, header) {
  if (!header || header === front) {
    return;
  }

  const fieldNames = [
    "pageMeta",
    "og",
    "twitter",
    "structuredData",
    "ogType",
    "ogTitle",
    "ogLocale",
    "ogAltLocale",
    "twitterCard",
    "twitterTitle",
  ];

  fieldNames.forEach((name) => {
    try {
      header[name] = front[name];
    } catch {
      // Ignore read-only host objects; raw front matter still contains the value.
    }
  });
}

/** @param {import("@shevky/base").BasePluginContext} ctx */
function resolvePluginConfig(ctx) {
  helper.useRuntimeI18n(ctx);
  const pluginConfig = meta.normalizeConfig(ctx.config.get(PLUGIN_NAME));
  helper.useRuntimePluginConfig(pluginConfig);
  return pluginConfig;
}

/**
 * @param {Record<string, any>} front
 * @param {unknown[]} langCandidates
 * @param {unknown[]} slugCandidates
 * @param {unknown} derivedCandidate
 */
function resolveMetaBuildTarget(
  front,
  langCandidates,
  slugCandidates,
  derivedCandidate,
) {
  const runtimeI18n = helper.getRuntimeI18n();
  const lang =
    format.pickFirstText(...langCandidates, runtimeI18n.default) ||
    runtimeI18n.default;
  const slug = format.pickFirstText(...slugCandidates);
  const derived = format.isObject(derivedCandidate)
    ? /** @type {Record<string, any>} */ (derivedCandidate)
    : front;

  return { front, derived, lang, slug };
}

/** @param {unknown} file */
function resolveContentBuildTarget(file) {
  const { front, header } = resolveFrontTargets(file);
  if (!front) {
    return null;
  }

  const fileRecord = format.isObject(file)
    ? /** @type {Record<string, any>} */ (file)
    : {};

  return {
    ...resolveMetaBuildTarget(
      front,
      [front.lang, fileRecord.lang],
      [front.slug, fileRecord.slug],
      file,
    ),
    header,
  };
}

/**
 * @param {import("@shevky/base").BasePluginContext & { frontMatter?: Record<string, any>, derivedFrontMatter?: Record<string, any>, lang?: string, slug?: string }} ctx
 */
function resolvePageBuildTarget(ctx) {
  const front = resolveRawFront(ctx.frontMatter);
  if (!front) {
    return null;
  }

  return resolveMetaBuildTarget(
    front,
    [ctx.lang, front.lang],
    [ctx.slug, front.slug],
    ctx.derivedFrontMatter,
  );
}

/**
 * @param {Record<string, any>} front
 * @param {Record<string, any> | null | undefined} derived
 * @param {string} lang
 * @param {string} slug
 * @param {{ identity?: Record<string, any>, seo?: Record<string, any>, ui?: Record<string, any>, content?: Record<string, any> }} config
 * @param {{ force: boolean, twitterSite: string, exposePageMeta: boolean, defaultTwitterCard: string, defaultImage: string, siteName: string, publisherType?: string, jobCategoryTokens?: string[], jobUrlTokens?: string[], faqItemsPaths?: string[], newsItemsPaths?: string[], questionCount?: number, jobValidThroughDays?: number, localityCountryTokens?: string[], contact?: Record<string, any> | null, enableSearchAction?: boolean | null, searchActionTarget?: string, searchActionQueryInput?: string }} pluginConfig
 * @param {{ pages?: Record<string, Record<string, Array<Record<string, any>>>> } | undefined} runtimeData
 */
function buildAndApplyMeta(
  front,
  derived,
  lang,
  slug,
  config,
  pluginConfig,
  runtimeData,
) {
  const pageMeta = meta.build(
    front,
    derived,
    lang,
    slug,
    config,
    pluginConfig,
    runtimeData,
  );
  meta.apply(front, pageMeta, lang, pluginConfig);
  return pageMeta;
}

/** @param {import("@shevky/base").BasePluginContext & { contentFiles?: unknown[], pages?: Record<string, Record<string, Array<Record<string, any>>>> }} ctx */
async function buildForContent(ctx) {
  const pluginConfig = resolvePluginConfig(ctx);
  helper.useRuntimeCollections(ctx.pages);

  const files = Array.isArray(ctx.contentFiles) ? ctx.contentFiles : [];
  if (!files.length) {
    ctx.log.debug(`[${PLUGIN_NAME}] Skipping: no content files in context.`);
    return;
  }

  let processed = 0;

  for (const file of files) {
    if (format.isObject(file) && "isValid" in file && !file.isValid) {
      continue;
    }

    const target = resolveContentBuildTarget(file);
    if (!target) {
      continue;
    }

    buildAndApplyMeta(
      target.front,
      target.derived,
      target.lang,
      target.slug,
      ctx.config,
      pluginConfig,
      { pages: helper.getRuntimeCollections() },
    );
    syncPluginFieldsToHeader(target.front, target.header);
    processed += 1;
  }

  ctx.log.debug(
    `[${PLUGIN_NAME}] Meta data prepared for ${processed} content file(s).`,
  );
}

/** @param {import("@shevky/base").BasePluginContext & { frontMatter?: Record<string, any>, derivedFrontMatter?: Record<string, any>, lang?: string, slug?: string, setPageMeta?: (meta: Record<string, any>) => void, pages?: Record<string, Record<string, Array<Record<string, any>>>> }} ctx */
async function buildForPage(ctx) {
  const pluginConfig = resolvePluginConfig(ctx);
  helper.useRuntimeCollections(ctx.pages);
  const target = resolvePageBuildTarget(ctx);
  if (!target) {
    return;
  }

  const pageMeta = buildAndApplyMeta(
    target.front,
    target.derived,
    target.lang,
    target.slug,
    ctx.config,
    pluginConfig,
    { pages: helper.getRuntimeCollections() },
  );

  if (format.isFunction(ctx.setPageMeta)) {
    ctx.setPageMeta(pageMeta);
  }

  ctx.pageMeta = pageMeta;
}

const API = {
  buildForContent,
  buildForPage,
};

export default API;

export { buildForContent, buildForPage };

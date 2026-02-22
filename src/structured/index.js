import helper from "../helpers.js";

import about from "./about.js";
import article from "./article.js";
import contact from "./contact.js";
import home from "./home.js";
import webpage from "./webpage.js";

/**
 * @typedef StructuredFactoryContext
 * @property {Record<string, any>} front
 * @property {Record<string, any> | null | undefined} derived
 * @property {string} lang
 * @property {string} canonicalUrl
 * @property {string} ogImage
 * @property {{ identity?: Record<string, any>, ui?: Record<string, any>, content?: Record<string, any>, features?: Record<string, any> }} config
 * @property {{ enableSearchAction?: boolean | null, searchActionTarget?: string, searchActionQueryInput?: string }} pluginConfig
 * @property {{ pages?: Record<string, Record<string, Array<Record<string, any>>>> } | undefined} runtimeData
 * @property {string} schemaType
 * @property {string} collectionType
 */

/**
 * @typedef StructuredFactoryResult
 * @property {string} structuredData
 * @property {boolean} isArticle
 * @property {string} schemaType
 */

/** @type {Array<{ id: string, match: (ctx: StructuredFactoryContext) => boolean, build: (ctx: StructuredFactoryContext) => string, isArticle?: boolean }>} */
const STRATEGIES = [
  {
    id: "post",
    match: (ctx) => ctx.schemaType === "post",
    build: (ctx) =>
      article.build(
        ctx.front,
        ctx.derived,
        ctx.lang,
        ctx.canonicalUrl,
        ctx.ogImage,
        ctx.config,
      ),
    isArticle: true,
  },
  {
    id: "home",
    match: (ctx) => ctx.schemaType === "home",
    build: (ctx) =>
      home.build(
        ctx.front,
        ctx.lang,
        ctx.canonicalUrl,
        ctx.config,
        ctx.pluginConfig,
        ctx.ogImage,
        ctx.runtimeData,
      ),
  },
  {
    id: "home-paginated",
    match: (ctx) =>
      ctx.schemaType === "collection" && ctx.collectionType === "home",
    build: (ctx) =>
      home.buildPaginated(
        ctx.front,
        ctx.lang,
        ctx.canonicalUrl,
        ctx.config,
        ctx.pluginConfig,
        ctx.ogImage,
        ctx.runtimeData,
      ),
  },
  {
    id: "about",
    match: (ctx) => ctx.schemaType === "about",
    build: (ctx) =>
      about.build(
        ctx.front,
        ctx.derived,
        ctx.lang,
        ctx.canonicalUrl,
        ctx.ogImage,
        ctx.config,
      ),
  },
  {
    id: "contact",
    match: (ctx) => ctx.schemaType === "contact",
    build: (ctx) =>
      contact.build(
        ctx.front,
        ctx.derived,
        ctx.lang,
        ctx.canonicalUrl,
        ctx.ogImage,
        ctx.config,
      ),
  },
];

/** @param {StructuredFactoryContext} ctx */
function buildDefaultStructuredData(ctx) {
  return webpage.build(
    ctx.front,
    ctx.lang,
    ctx.canonicalUrl,
    ctx.derived,
    ctx.config,
    ctx.schemaType,
    ctx.runtimeData,
    ctx.collectionType,
    ctx.ogImage,
  );
}

/** @param {StructuredFactoryContext} ctx */
function resolveWithFactory(ctx) {
  const strategy = STRATEGIES.find((item) => item.match(ctx));
  if (!strategy) {
    return {
      structuredData: buildDefaultStructuredData(ctx),
      isArticle: false,
      schemaType: ctx.schemaType,
    };
  }

  return {
    structuredData: strategy.build(ctx),
    isArticle: Boolean(strategy.isArticle),
    schemaType: ctx.schemaType,
  };
}

function resolveStructuredData(
  front,
  lang,
  canonicalUrl,
  ogImage,
  derived,
  config,
  pluginConfig,
  runtimeData,
) {
  const schemaType = helper.resolveSchemaType(front, derived);
  const collectionType = helper.resolveCollectionType(front, derived).toLowerCase();

  return resolveWithFactory({
    front,
    derived,
    lang,
    canonicalUrl,
    ogImage,
    config,
    pluginConfig,
    runtimeData,
    schemaType,
    collectionType,
  });
}

const API = {
  resolve: resolveStructuredData,
};

export default API;

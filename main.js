import { plugin } from "@shevky/base";

import { PLUGIN_NAME } from "./src/constants.js";
import pipeline from "./src/pipeline.js";

const PLUGIN_VERSION = "0.0.1";

/** @type {import("@shevky/base").PluginHooks} */
const hooks = {
  [plugin.hooks.CONTENT_READY]: async function (ctx) {
    await pipeline.buildForContent(ctx);
  },
  [plugin.hooks.PAGE_META]: async function (ctx) {
    await pipeline.buildForPage(ctx);
  },
};

const PLUGIN = { name: PLUGIN_NAME, version: PLUGIN_VERSION, hooks };
export default PLUGIN;

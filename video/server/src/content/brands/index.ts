export type {
  BrandHookStyle,
  BrandHookTemplate,
  BrandNiche,
  BrandScriptTemplate,
  ChannelBrandPack,
} from "./types.js";
export {
  XAM_NHUNG_CO_TAM,
  XAM_PILOT_TOPIC,
  isXamBrandHint,
  pickXamNicheTopic,
  renderXamHook,
  renderXamScript,
} from "./xamNhungCoTam.js";
export { buildBrandAwareScripts, resolveBrandId } from "./brandScripts.js";
export {
  listBrandPacks,
  listBrandSummaries,
  getBrandPack,
  buildBrandStyleHint,
  resolveBrandTopic,
  parseBrandHintTokens,
  type BrandSummary,
} from "./registry.js";
export {
  readBrandPreference,
  writeBrandPreference,
  type BrandPreference,
} from "./brandSettings.js";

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

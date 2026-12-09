/** Epidemic epic-music status for Settings Free board — honest MCP / LQ / file-key labels. */

export type EpidemicSoundProvider = {
  configured?: boolean;
  enabled?: boolean;
  allowPreview?: boolean;
  role?: string;
  docs?: string;
  keyFile?: string;
  license?: string;
};

export type EpidemicMusicUi = {
  ready: boolean;
  disabledByEnv: boolean;
  allowPreview: boolean;
  keyFile: string;
  docsUrl: string;
  statusKey: "epidemicReady" | "epidemicMissing" | "epidemicDisabled";
};

export function epidemicMusicUiFromProvider(
  epidemic: EpidemicSoundProvider | null | undefined
): EpidemicMusicUi {
  const configured = Boolean(epidemic?.configured);
  const enabled = epidemic?.enabled !== false;
  const allowPreview = Boolean(epidemic?.allowPreview);
  const keyFile = String(epidemic?.keyFile || "server/data/.epidemic_mcp_api_key").trim();
  const docsUrl = String(
    epidemic?.docs || "https://www.epidemicsound.com/account/api-keys"
  ).trim();

  if (configured && !enabled) {
    return {
      ready: false,
      disabledByEnv: true,
      allowPreview,
      keyFile,
      docsUrl,
      statusKey: "epidemicDisabled",
    };
  }
  if (configured && enabled) {
    return {
      ready: true,
      disabledByEnv: false,
      allowPreview,
      keyFile,
      docsUrl,
      statusKey: "epidemicReady",
    };
  }
  return {
    ready: false,
    disabledByEnv: false,
    allowPreview,
    keyFile,
    docsUrl,
    statusKey: "epidemicMissing",
  };
}

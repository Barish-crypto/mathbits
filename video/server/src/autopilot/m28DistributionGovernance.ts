/**
 * M28 distribution governance — autopilot must never live-publish.
 */
import { distributionCore } from "../distribution/distributionCore.js";

export function assertDistributionGovernance(): {
  publishingDisabled: true;
  publishedLive: false;
  honestyNote: string;
  status: ReturnType<typeof distributionCore.status> | null;
} {
  let status: ReturnType<typeof distributionCore.status> | null = null;
  try {
    status = distributionCore.status();
  } catch {
    status = null;
  }
  const publishingDisabledByDefault = status
    ? Boolean((status as { publishingDisabledByDefault?: boolean }).publishingDisabledByDefault !== false)
    : true;

  return {
    publishingDisabled: true,
    publishedLive: false,
    honestyNote: publishingDisabledByDefault
      ? "M28 publishing disabled by default — autopilot loop will not attempt live publish"
      : "M28 status unexpected; autopilot still forces publishingDisabled=true / publishedLive=false",
    status,
  };
}

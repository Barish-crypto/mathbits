/**
 * Layer 4 — Virtual Camera System.
 * 2D cinematic transforms for stills/plates; 3D cinema camera for VP studio.
 */
export {
  cameraPathForShot,
  compileCameraFor2D,
  compileCameraWithStrategy,
  evaluateCamera,
} from "../../direction/virtualCamera.js";
export { evaluateCamera as evaluateCinemaCamera, projectPoint } from "../../virtualProduction/cinemaCamera.js";

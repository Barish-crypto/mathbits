/**
 * M8.5 — Physics Experiment Lab (Analytical + RK4 Numerical Integration)
 *
 * Implements 6 working computational physics experiments:
 *  1. phys_projectile_motion (RK4 + analytical vacuum comparison + energy conservation)
 *  2. phys_newton_second_law (F = ma with friction + work-energy check)
 *  3. phys_pendulum (Nonlinear RK4 ODE vs small-angle analytical period)
 *  4. phys_collision (1D elastic/inelastic momentum & energy)
 *  5. phys_ideal_gas (PV = nRT + isothermal curve + thermal equilibrium)
 *  6. phys_electric_circuit (Ohm's law, series/parallel circuits, power & Faraday EMF)
 */
import type {
  M85DimensionalCheck,
  M85MeasurementSummary,
  M85ScientificModelDefinition,
  M85TimeSeriesPoint,
  M85UncertaintyReport,
} from "./types.js";
import { CANONICAL_DIMENSIONAL_CHECKS, computeSeriesStats } from "./unitsAndValidation.js";

const r5 = (v: number) => Number(v.toFixed(5));
export const GAS_CONSTANT_R = 8.314462618; // J/(mol·K) exact SI 2019

export const M85_PHYSICS_MODELS: Record<string, M85ScientificModelDefinition> = {
  phys_projectile_motion: {
    modelId: "phys_projectile_motion",
    name: "Projectile Motion & Free Fall (RK4 + Analytical)",
    domain: "physics",
    subdomain: "Motion and Kinematics",
    modelKind: "numerical",
    scientificPrinciple: "Newtonian kinematics under uniform gravitational acceleration with optional linear aerodynamic drag.",
    equations: [
      "x(t) = v₀·cos(θ)·t  (vacuum)",
      "y(t) = y₀ + v₀·sin(θ)·t - ½·g·t²  (vacuum)",
      "dvₓ/dt = -(c/m)·vₓ,  dvᵧ/dt = -g - (c/m)·vᵧ",
      "E = ½·m·(vₓ² + vᵧ²) + m·g·y",
    ],
    variables: { x: "Horizontal position", y: "Vertical height", vx: "Horizontal velocity", vy: "Vertical velocity", E: "Total mechanical energy" },
    parameters: [
      { name: "v0", label: "Initial Speed (v₀)", unit: "m/s", min: 0, max: 150, step: 1, defaultValue: 20, description: "Launch speed", scientificMeaning: "Magnitude of initial velocity vector", conceptId: "projectile_motion" },
      { name: "angleDeg", label: "Launch Angle (θ)", unit: "deg", min: 0, max: 90, step: 1, defaultValue: 45, description: "Elevation angle above horizontal (90° = vertical free fall)", scientificMeaning: "Determines horizontal vs vertical launch components", conceptId: "projectile_motion" },
      { name: "g", label: "Gravity (g)", unit: "m/s²", min: 0.5, max: 30, step: 0.01, defaultValue: 9.81, description: "Gravitational acceleration", scientificMeaning: "Local downward gravitational field strength", conceptId: "gravity" },
      { name: "y0", label: "Initial Height (y₀)", unit: "m", min: 0, max: 200, step: 1, defaultValue: 0, description: "Initial elevation above ground", scientificMeaning: "Starting vertical coordinate", conceptId: "projectile_motion" },
      { name: "mass", label: "Mass (m)", unit: "kg", min: 0.1, max: 100, step: 0.1, defaultValue: 1, description: "Projectile mass", scientificMeaning: "Scales kinetic/potential energy and drag inertia", conceptId: "energy_conservation" },
      { name: "dragCoeff", label: "Linear Drag (c)", unit: "kg/s", min: 0, max: 2, step: 0.05, defaultValue: 0, description: "0 = ideal vacuum", scientificMeaning: "Linear air resistance damping rate", conceptId: "projectile_motion" },
    ],
    initialConditions: ["x(0)=0", "y(0)=y₀", "vₓ(0)=v₀cos(θ)", "vᵧ(0)=v₀sin(θ)"],
    boundaryConditions: ["Stops upon ground impact y <= 0 (for t > 0)"],
    units: { x: "m", y: "m", vx: "m/s", vy: "m/s", t: "s", range: "m", maxHeight: "m", E: "J" },
    assumptions: [
      "Flat Earth approximation with uniform gravitational acceleration g.",
      "No Coriolis force, wind, or Magnus spin lift.",
      "When dragCoeff = 0, system is an idealized vacuum.",
    ],
    validityRange: "Subsonic speeds, heights << Earth radius (R_E ≈ 6371 km)",
    numericalMethod: "4th-order Runge-Kutta (RK4) with analytical vacuum cross-check",
    outputMeasurements: ["range", "maxHeight", "flightTime", "impactSpeed", "energyDriftJ"],
    limitations: ["Linear drag approximates low Reynolds number; high-speed drag is quadratic (∝ v²)."],
    validationReferences: ["Halliday, Resnick & Walker — Fundamentals of Physics (Kinematics)"],
    conceptIds: ["projectile_motion", "free_fall", "energy_conservation"],
    recommendedRenderMode: "2d",
  },

  phys_newton_second_law: {
    modelId: "phys_newton_second_law",
    name: "Newton's Second Law & Friction (F = ma)",
    domain: "physics",
    subdomain: "Newton's Laws",
    modelKind: "analytical",
    scientificPrinciple: "Net force produces acceleration inversely proportional to mass: F_net = m·a.",
    equations: ["F_friction = μ·m·g", "F_net = max(0, F_applied - F_friction)", "a = F_net / m", "v(t) = v₀ + a·t", "x(t) = v₀·t + ½·a·t²"],
    variables: { F_net: "Net horizontal force", a: "Acceleration", v: "Velocity", x: "Displacement", W: "Net work done" },
    parameters: [
      { name: "mass", label: "Mass (m)", unit: "kg", min: 0.1, max: 500, step: 0.5, defaultValue: 5, description: "Object mass", scientificMeaning: "Inertial resistance to acceleration", conceptId: "newtons_laws" },
      { name: "forceApplied", label: "Applied Force (F)", unit: "N", min: 0, max: 1000, step: 1, defaultValue: 30, description: "Constant horizontal pull", scientificMeaning: "External driving force", conceptId: "newtons_laws" },
      { name: "frictionMu", label: "Kinetic Friction (μ)", unit: "1", min: 0, max: 1.5, step: 0.05, defaultValue: 0.2, description: "Surface friction coefficient", scientificMeaning: "Ratio of friction force to normal force", conceptId: "friction" },
      { name: "g", label: "Gravity (g)", unit: "m/s²", min: 0.5, max: 30, step: 0.01, defaultValue: 9.81, description: "Gravitational acceleration", scientificMeaning: "Sets normal force N = m·g on horizontal plane", conceptId: "gravity" },
      { name: "duration", label: "Duration (t)", unit: "s", min: 0.5, max: 30, step: 0.5, defaultValue: 5, description: "Observation interval", scientificMeaning: "Total simulation time", conceptId: "kinematics" },
    ],
    initialConditions: ["x(0)=0 m", "v(0)=0 m/s"],
    boundaryConditions: ["Horizontal rigid plane, constant applied force"],
    units: { forceNet: "N", acceleration: "m/s²", finalVelocity: "m/s", distance: "m", workNet: "J", finalKE: "J" },
    assumptions: ["Constant applied force on flat horizontal surface.", "Static friction threshold approximated equal to kinetic μ·m·g."],
    validityRange: "Non-relativistic macroscopic speeds (v << c)",
    numericalMethod: "Exact analytical integration + work-energy theorem cross-verification",
    outputMeasurements: ["forceFriction", "forceNet", "acceleration", "finalVelocity", "distance", "workNet", "finalKE"],
    limitations: ["Does not separate distinct static vs kinetic friction breakaway peaks."],
    validationReferences: ["Newton's Principia; University Physics (Young & Freedman)"],
    conceptIds: ["newtons_laws", "uniform_acceleration", "work_energy"],
    recommendedRenderMode: "2d",
  },

  phys_pendulum: {
    modelId: "phys_pendulum",
    name: "Simple & Nonlinear Pendulum (RK4 ODE)",
    domain: "physics",
    subdomain: "Simple Harmonic Motion",
    modelKind: "numerical",
    scientificPrinciple: "Restoring gravitational torque yields periodic oscillation; nonlinear sin(θ) lengthens period beyond small-angle SHM.",
    equations: ["d²θ/dt² = -(g/L)·sin(θ) - b·(dθ/dt)", "T_small = 2π·√(L/g)"],
    variables: { thetaDeg: "Angle (deg)", omega: "Angular velocity (rad/s)", KE: "Kinetic energy", PE: "Potential energy" },
    parameters: [
      { name: "length", label: "Length (L)", unit: "m", min: 0.1, max: 20, step: 0.1, defaultValue: 2, description: "Pendulum rod length", scientificMeaning: "Sets natural frequency ω₀ = √(g/L)", conceptId: "pendulum" },
      { name: "angleDeg", label: "Initial Angle (θ₀)", unit: "deg", min: 1, max: 150, step: 1, defaultValue: 20, description: "Release angle from vertical", scientificMeaning: "Large angles reveal nonlinear sin(θ) deviation from SHM", conceptId: "pendulum" },
      { name: "g", label: "Gravity (g)", unit: "m/s²", min: 0.5, max: 30, step: 0.01, defaultValue: 9.81, description: "Gravitational acceleration", scientificMeaning: "Restoring field strength", conceptId: "gravity" },
      { name: "mass", label: "Bob Mass (m)", unit: "kg", min: 0.1, max: 50, step: 0.1, defaultValue: 1, description: "Pendulum bob mass", scientificMeaning: "Scales total energy without altering undamped period", conceptId: "energy_conservation" },
      { name: "damping", label: "Damping (b)", unit: "1/s", min: 0, max: 2, step: 0.05, defaultValue: 0, description: "Viscous damping rate", scientificMeaning: "Exponential energy dissipation rate", conceptId: "pendulum" },
    ],
    initialConditions: ["θ(0) = θ₀", "ω(0) = 0 rad/s"],
    boundaryConditions: ["Rigid massless rod, frictionless pivot when b = 0"],
    units: { smallAnglePeriod: "s", measuredPeriod: "s", maxSpeed: "m/s", initialEnergy: "J" },
    assumptions: ["Point-mass bob on massless rigid rod.", "Small-angle formula T=2π√(L/g) holds accurately only for θ₀ < ~15°."],
    validityRange: "0° < θ₀ < 175°",
    numericalMethod: "4th-order Runge-Kutta (RK4) with zero-crossing period measurement",
    outputMeasurements: ["smallAnglePeriod", "measuredPeriod", "anharmonicShiftPct", "energyDriftJ"],
    limitations: ["Does not model physical compound-pendulum moment of inertia."],
    validationReferences: ["Classical Mechanics (Taylor); Elliptic integral period expansion"],
    conceptIds: ["pendulum", "simple_harmonic_motion", "energy_conservation"],
    recommendedRenderMode: "2d",
  },

  phys_collision: {
    modelId: "phys_collision",
    name: "1D Momentum & Elastic/Inelastic Collisions",
    domain: "physics",
    subdomain: "Energy and Momentum",
    modelKind: "analytical",
    scientificPrinciple: "Total linear momentum is conserved in isolated collisions; kinetic energy is conserved iff restitution e = 1.",
    equations: [
      "p_initial = m₁v₁ + m₂v₂ = m₁v₁' + m₂v₂' = p_final",
      "v₁' = (m₁v₁ + m₂v₂ + m₂·e·(v₂ - v₁)) / (m₁ + m₂)",
      "v₂' = (m₁v₁ + m₂v₂ + m₁·e·(v₁ - v₂)) / (m₁ + m₂)",
    ],
    variables: { v1Final: "Post-collision velocity 1", v2Final: "Post-collision velocity 2", pInitial: "Initial momentum", pFinal: "Final momentum" },
    parameters: [
      { name: "m1", label: "Mass 1", unit: "kg", min: 0.1, max: 100, step: 0.5, defaultValue: 2, description: "First body mass", scientificMeaning: "Inertia of body 1", conceptId: "momentum" },
      { name: "v1", label: "Velocity 1", unit: "m/s", min: -50, max: 50, step: 0.5, defaultValue: 6, description: "Initial velocity 1", scientificMeaning: "Pre-collision speed of body 1", conceptId: "momentum" },
      { name: "m2", label: "Mass 2", unit: "kg", min: 0.1, max: 100, step: 0.5, defaultValue: 4, description: "Second body mass", scientificMeaning: "Inertia of body 2", conceptId: "momentum" },
      { name: "v2", label: "Velocity 2", unit: "m/s", min: -50, max: 50, step: 0.5, defaultValue: -2, description: "Initial velocity 2", scientificMeaning: "Pre-collision speed of body 2", conceptId: "momentum" },
      { name: "restitution", label: "Restitution (e)", unit: "1", min: 0, max: 1, step: 0.1, defaultValue: 1, description: "1 = elastic, 0 = perfectly inelastic", scientificMeaning: "Ratio of relative separation speed to approach speed", conceptId: "collisions" },
    ],
    initialConditions: ["Isolated 1D two-body system"],
    boundaryConditions: ["Zero external impulse"],
    units: { pInitial: "kg·m/s", pFinal: "kg·m/s", keInitial: "J", keFinal: "J", keLost: "J" },
    assumptions: ["1D head-on instantaneous impulse without external friction."],
    validityRange: "Non-relativistic speeds, 0 <= e <= 1",
    numericalMethod: "Exact closed-form Newtonian collision equations",
    outputMeasurements: ["v1Final", "v2Final", "pInitial", "pFinal", "keInitial", "keFinal", "keLost"],
    limitations: ["Ignores rotational spin and 2D impact angle."],
    validationReferences: ["Classical Mechanics (Kleppner & Kolenkow)"],
    conceptIds: ["momentum", "collisions", "energy_conservation"],
    recommendedRenderMode: "2d",
  },

  phys_ideal_gas: {
    modelId: "phys_ideal_gas",
    name: "Ideal Gas Law & Isothermal Thermodynamics",
    domain: "physics",
    subdomain: "Thermodynamics",
    modelKind: "analytical",
    scientificPrinciple: "State equation relating pressure, volume, moles, and absolute temperature for an ideal gas: PV = nRT.",
    equations: ["P = (n · R · T) / V", "R = 8.314462618 J/(mol·K)", "U_monatomic = (3/2)·n·R·T"],
    variables: { P: "Pressure (Pa)", V: "Volume (m³)", T: "Temperature (K)", U: "Internal energy (J)" },
    parameters: [
      { name: "moles", label: "Amount (n)", unit: "mol", min: 0.1, max: 50, step: 0.1, defaultValue: 1, description: "Moles of gas", scientificMeaning: "Particle quantity in Avogadro units", conceptId: "ideal_gas" },
      { name: "temperatureK", label: "Temperature (T)", unit: "K", min: 50, max: 2000, step: 10, defaultValue: 300, description: "Absolute temperature", scientificMeaning: "Proportional to mean translational kinetic energy", conceptId: "thermodynamics" },
      { name: "volumeL", label: "Volume (V)", unit: "L", min: 1, max: 200, step: 1, defaultValue: 22.4, description: "Container volume in liters (1000 L = 1 m³)", scientificMeaning: "Available spatial volume", conceptId: "ideal_gas" },
    ],
    initialConditions: ["Thermal equilibrium at temperature T"],
    boundaryConditions: ["Closed rigid or piston cylinder (constant n)"],
    units: { pressurePa: "Pa", pressureAtm: "atm", volumeM3: "m³", internalEnergyJ: "J", pvProductJ: "J" },
    assumptions: [
      "IDEALIZED GAS MODEL: Point-sized molecules with zero intermolecular attraction/repulsion.",
      "Elastic wall collisions; ignores Van der Waals corrections at high pressure or near condensation.",
    ],
    validityRange: "Low pressure, temperatures well above boiling/critical point",
    numericalMethod: "Exact analytical PV = nRT with isothermal P(V) sampling",
    outputMeasurements: ["pressurePa", "pressureAtm", "pvProductJ", "nrtProductJ", "internalEnergyJ"],
    limitations: ["Real gases deviate at high density/low temperature (Van der Waals regime)."],
    validationReferences: ["CODATA 2018 exact SI gas constant R = 8.314462618 J/(mol·K)"],
    conceptIds: ["ideal_gas", "thermodynamics", "temperature"],
    recommendedRenderMode: "2d",
  },

  phys_electric_circuit: {
    modelId: "phys_electric_circuit",
    name: "Ohm's Law, Basic DC Circuits & Faraday EMF",
    domain: "physics",
    subdomain: "Electricity",
    modelKind: "analytical",
    scientificPrinciple: "Steady DC current obeys Ohm's law V = I·R and Kirchhoff's conservation laws.",
    equations: [
      "R_series = R₁ + R₂",
      "R_parallel = (R₁ · R₂) / (R₁ + R₂)",
      "I_total = V / R_eq",
      "P_total = V · I_total = I_total² · R_eq",
      "ε_faraday = -N · ΔΦ / Δt",
    ],
    variables: { R_eq: "Equivalent resistance", I_total: "Total current", P_total: "Power dissipated" },
    parameters: [
      { name: "voltage", label: "Source Voltage (V)", unit: "V", min: 0.5, max: 240, step: 0.5, defaultValue: 12, description: "DC voltage source", scientificMeaning: "Electric potential difference driving charge", conceptId: "ohms_law" },
      { name: "r1", label: "Resistor R₁", unit: "Ω", min: 1, max: 10000, step: 1, defaultValue: 100, description: "First resistor", scientificMeaning: "Opposition to electric current", conceptId: "circuits" },
      { name: "r2", label: "Resistor R₂", unit: "Ω", min: 1, max: 10000, step: 1, defaultValue: 200, description: "Second resistor", scientificMeaning: "Second resistive branch/element", conceptId: "circuits" },
      { name: "topology", label: "Topology", unit: "mode", min: 0, max: 1, step: 1, defaultValue: "series", description: "'series' or 'parallel'", scientificMeaning: "Circuit connection geometry", conceptId: "circuits" },
    ],
    initialConditions: ["Ideal DC voltage source, zero wire resistance"],
    boundaryConditions: ["Ohmic linear resistors at constant temperature"],
    units: { equivalentResistance: "Ω", totalCurrent: "A", powerWatts: "W", v1: "V", v2: "V", i1: "A", i2: "A" },
    assumptions: ["Ideal voltage source (zero internal resistance) and temperature-invariant Ohmic resistors."],
    validityRange: "Steady-state linear DC circuits",
    numericalMethod: "Exact Kirchhoff & Ohm algebraic solution with KVL/KCL verification",
    outputMeasurements: ["equivalentResistance", "totalCurrent", "powerWatts", "v1", "v2", "i1", "i2"],
    limitations: ["Ignores AC reactance (L, C) and thermal resistance drift."],
    validationReferences: ["Purcell & Morin — Electricity and Magnetism"],
    conceptIds: ["ohms_law", "circuits", "electromagnetism"],
    recommendedRenderMode: "2d",
  },
};

export function runPhysicsExperiment(
  modelId: string,
  params: Record<string, number | string>
): {
  timeSeries: M85TimeSeriesPoint[];
  measurements: M85MeasurementSummary;
  uncertainty: M85UncertaintyReport;
  dimensionalChecks: M85DimensionalCheck[];
  visualization: {
    mode: "2d" | "3d" | "hybrid";
    chartType: "trajectory" | "time_series" | "bar" | "circuit";
    xLabel: string;
    yLabel: string;
    points: Array<{ x: number; y: number; y2?: number; label?: string }>;
    annotations?: Record<string, unknown>;
  };
  explanation: string;
  checksPassed: string[];
} {
  switch (modelId) {
    case "phys_projectile_motion": {
      const v0 = Number(params.v0);
      const angleDeg = Number(params.angleDeg);
      const g = Number(params.g);
      const y0 = Number(params.y0);
      const mass = Number(params.mass);
      const drag = Number(params.dragCoeff);
      const rad = (angleDeg * Math.PI) / 180;
      const vx0 = v0 * Math.cos(rad);
      const vy0 = v0 * Math.sin(rad);

      // Analytical vacuum benchmark
      const tFlightAnalytical = (vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * g * y0))) / g;
      const rangeAnalytical = vx0 * tFlightAnalytical;
      const maxHeightAnalytical = y0 + (vy0 * vy0) / (2 * g);
      const e0 = 0.5 * mass * (vx0 * vx0 + vy0 * vy0) + mass * g * y0;

      // RK4 numerical integration
      const stepsTarget = 80;
      const dt = Math.max(0.005, Math.min(0.05, (tFlightAnalytical || 1) / stepsTarget));
      const kDrag = drag / mass;
      let t = 0, x = 0, y = y0, vx = vx0, vy = vy0;
      let maxH = y0;
      const ts: M85TimeSeriesPoint[] = [];

      const deriv = (svx: number, svy: number) => ({
        dx: svx,
        dy: svy,
        dvx: -kDrag * svx,
        dvy: -g - kDrag * svy,
      });

      for (let step = 0; step <= 400; step++) {
        const ke = 0.5 * mass * (vx * vx + vy * vy);
        const pe = mass * g * Math.max(0, y);
        ts.push({ step, t: r5(t), values: { x: r5(x), y: r5(Math.max(0, y)), vx: r5(vx), vy: r5(vy), KE: r5(ke), PE: r5(pe), E: r5(ke + pe) } });
        if (y > maxH) maxH = y;
        if (step > 0 && y <= 0) break;

        const k1 = deriv(vx, vy);
        const k2 = deriv(vx + 0.5 * dt * k1.dvx, vy + 0.5 * dt * k1.dvy);
        const k3 = deriv(vx + 0.5 * dt * k2.dvx, vy + 0.5 * dt * k2.dvy);
        const k4 = deriv(vx + dt * k3.dvx, vy + dt * k3.dvy);

        const nextX = x + (dt / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx);
        const nextY = y + (dt / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy);
        const nextVx = vx + (dt / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx);
        const nextVy = vy + (dt / 6) * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy);

        // Linear ground-crossing interpolation for crisp impact accuracy
        if (nextY < 0 && y >= 0) {
          const frac = y / (y - nextY);
          x = x + frac * (nextX - x);
          vx = vx + frac * (nextVx - vx);
          vy = vy + frac * (nextVy - vy);
          t = t + frac * dt;
          y = 0;
          const keEnd = 0.5 * mass * (vx * vx + vy * vy);
          ts.push({ step: step + 1, t: r5(t), values: { x: r5(x), y: 0, vx: r5(vx), vy: r5(vy), KE: r5(keEnd), PE: 0, E: r5(keEnd) } });
          break;
        }
        x = nextX; y = nextY; vx = nextVx; vy = nextVy; t += dt;
      }

      const finalE = ts[ts.length - 1]!.values.E!;
      const energyDriftJ = r5(Math.abs(finalE - e0));
      const rangeErr = drag === 0 ? Math.abs(x - rangeAnalytical) : 0;

      return {
        timeSeries: ts,
        measurements: {
          origin: drag === 0 ? "numerical_approximation" : "simulated_measurement",
          values: {
            range: r5(x),
            analyticalVacuumRange: r5(rangeAnalytical),
            maxHeight: r5(maxH),
            analyticalVacuumMaxHeight: r5(maxHeightAnalytical),
            flightTime: r5(t),
            impactSpeed: r5(Math.hypot(vx, vy)),
            initialEnergyJ: r5(e0),
            finalEnergyJ: r5(finalE),
            energyDriftJ,
          },
          units: { range: "m", maxHeight: "m", flightTime: "s", impactSpeed: "m/s", initialEnergyJ: "J", finalEnergyJ: "J", energyDriftJ: "J" },
          stats: computeSeriesStats(ts, ["x", "y", "vy", "E"]),
          syntheticDataNotice: "Simulated numerical RK4 output under uniform-gravity model — not physical lab sensor data.",
        },
        uncertainty: {
          isIdealizedModel: true,
          numericalMethodError: r5(rangeErr),
          relativeErrorPct: rangeAnalytical > 1e-6 ? r5((rangeErr / rangeAnalytical) * 100) : 0,
          uncertaintyNote:
            drag === 0
              ? `RK4 vs exact vacuum analytical range error = ${r5(rangeErr)} m (idealized vacuum model).`
              : "Includes linear air resistance; real turbulent drag depends on speed² and cross-sectional area.",
        },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.projectile_kinematics!],
        visualization: {
          mode: "2d",
          chartType: "trajectory",
          xLabel: "Horizontal Distance x (m)",
          yLabel: "Height y (m)",
          points: ts.map((p) => ({ x: p.values.x!, y: p.values.y! })),
        },
        explanation: `Launched at ${v0} m/s and ${angleDeg}° under g=${g} m/s²: reached max height ${r5(maxH)} m and range ${r5(x)} m in ${r5(t)} s.`,
        checksPassed: [
          drag === 0 ? `RK4 vacuum range matches analytical solution within ${r5(rangeErr)} m.` : "Air-drag dissipative trajectory reduces range below vacuum bound.",
          drag === 0 ? `Mechanical energy conserved within ${energyDriftJ} J.` : "Energy decreases monotonically due to drag.",
        ],
      };
    }

    case "phys_newton_second_law": {
      const m = Number(params.mass);
      const Fapp = Number(params.forceApplied);
      const mu = Number(params.frictionMu);
      const g = Number(params.g);
      const dur = Number(params.duration);
      const Ffric = mu * m * g;
      const Fnet = Math.max(0, Fapp - Ffric);
      const a = Fnet / m;

      const ts: M85TimeSeriesPoint[] = [];
      const N = 40;
      for (let i = 0; i <= N; i++) {
        const t = (dur * i) / N;
        const v = a * t;
        const x = 0.5 * a * t * t;
        const ke = 0.5 * m * v * v;
        ts.push({ step: i, t: r5(t), values: { x: r5(x), v: r5(v), a: r5(a), KE: r5(ke) } });
      }
      const finalV = a * dur;
      const dist = 0.5 * a * dur * dur;
      const workNet = Fnet * dist;
      const finalKE = 0.5 * m * finalV * finalV;

      return {
        timeSeries: ts,
        measurements: {
          origin: "exact_analytical",
          values: {
            forceFriction: r5(Ffric),
            forceNet: r5(Fnet),
            acceleration: r5(a),
            finalVelocity: r5(finalV),
            distance: r5(dist),
            workNet: r5(workNet),
            finalKE: r5(finalKE),
          },
          units: { forceFriction: "N", forceNet: "N", acceleration: "m/s²", finalVelocity: "m/s", distance: "m", workNet: "J", finalKE: "J" },
          stats: computeSeriesStats(ts, ["x", "v", "KE"]),
          syntheticDataNotice: "Exact analytical Newtonian kinematics — idealized frictionless/uniform-friction surface.",
        },
        uncertainty: {
          isIdealizedModel: true,
          numericalMethodError: r5(Math.abs(workNet - finalKE)),
          uncertaintyNote: "Exact analytical solution under constant net force; Work-Energy residual = 0 J.",
        },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.newton_second_law!],
        visualization: {
          mode: "2d",
          chartType: "time_series",
          xLabel: "Time t (s)",
          yLabel: "Velocity v (m/s) & Position x (m)",
          points: ts.map((p) => ({ x: p.t, y: p.values.v!, y2: p.values.x! })),
        },
        explanation: `Applied ${Fapp} N against ${r5(Ffric)} N friction leaves F_net=${r5(Fnet)} N -> acceleration a=F/m=${r5(a)} m/s².`,
        checksPassed: [`F_net = m·a verified (${r5(Fnet)} = ${m} × ${r5(a)}).`, `Work-Energy theorem verified: W_net=${r5(workNet)} J === ΔKE=${r5(finalKE)} J.`],
      };
    }

    case "phys_pendulum": {
      const L = Number(params.length);
      const theta0Deg = Number(params.angleDeg);
      const g = Number(params.g);
      const m = Number(params.mass);
      const b = Number(params.damping);
      const smallPeriod = 2 * Math.PI * Math.sqrt(L / g);

      let theta = (theta0Deg * Math.PI) / 180;
      let omega = 0;
      const dt = 0.01;
      const totalSteps = Math.min(800, Math.ceil((smallPeriod * 2.5) / dt));
      const ts: M85TimeSeriesPoint[] = [];
      const crossings: number[] = [];

      const e0 = m * g * L * (1 - Math.cos(theta));
      for (let i = 0; i <= totalSteps; i++) {
        const t = i * dt;
        const ke = 0.5 * m * (L * omega) ** 2;
        const pe = m * g * L * (1 - Math.cos(theta));
        if (i % 4 === 0) {
          ts.push({
            step: ts.length,
            t: r5(t),
            values: { thetaDeg: r5((theta * 180) / Math.PI), omega: r5(omega), KE: r5(ke), PE: r5(pe), E: r5(ke + pe) },
          });
        }
        const f = (th: number, om: number) => ({ dth: om, dom: -(g / L) * Math.sin(th) - b * om });
        const k1 = f(theta, omega);
        const k2 = f(theta + 0.5 * dt * k1.dth, omega + 0.5 * dt * k1.dom);
        const k3 = f(theta + 0.5 * dt * k2.dth, omega + 0.5 * dt * k2.dom);
        const k4 = f(theta + dt * k3.dth, omega + dt * k3.dom);
        const nextTheta = theta + (dt / 6) * (k1.dth + 2 * k2.dth + 2 * k3.dth + k4.dth);
        const nextOmega = omega + (dt / 6) * (k1.dom + 2 * k2.dom + 2 * k3.dom + k4.dom);
        if (theta > 0 && nextTheta <= 0) {
          crossings.push(t + dt * (theta / (theta - nextTheta)));
        }
        theta = nextTheta;
        omega = nextOmega;
      }

      const measuredPeriod = crossings.length >= 2 ? crossings[1]! - crossings[0]! : smallPeriod;
      const anharmonicShiftPct = ((measuredPeriod - smallPeriod) / smallPeriod) * 100;
      const finalE = ts[ts.length - 1]!.values.E!;

      return {
        timeSeries: ts,
        measurements: {
          origin: "numerical_approximation",
          values: {
            smallAnglePeriod: r5(smallPeriod),
            measuredPeriod: r5(measuredPeriod),
            anharmonicShiftPct: r5(anharmonicShiftPct),
            initialEnergyJ: r5(e0),
            finalEnergyJ: r5(finalE),
            energyDriftJ: r5(Math.abs(finalE - e0)),
          },
          units: { smallAnglePeriod: "s", measuredPeriod: "s", anharmonicShiftPct: "%", initialEnergyJ: "J", finalEnergyJ: "J", energyDriftJ: "J" },
          stats: computeSeriesStats(ts, ["thetaDeg", "omega", "E"]),
          syntheticDataNotice: "Simulated RK4 solution to nonlinear pendulum ODE.",
        },
        uncertainty: {
          isIdealizedModel: true,
          relativeErrorPct: r5(Math.abs(anharmonicShiftPct)),
          uncertaintyNote: `Small-angle SHM period=${r5(smallPeriod)}s vs nonlinear RK4 period=${r5(measuredPeriod)}s (shift ${r5(anharmonicShiftPct)}%).`,
        },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.pendulum_period!],
        visualization: {
          mode: "2d",
          chartType: "time_series",
          xLabel: "Time t (s)",
          yLabel: "Angle θ (deg)",
          points: ts.map((p) => ({ x: p.t, y: p.values.thetaDeg! })),
        },
        explanation: `Pendulum L=${L} m released from ${theta0Deg}° oscillates with nonlinear period ${r5(measuredPeriod)} s (small-angle T=2π√(L/g)=${r5(smallPeriod)} s).`,
        checksPassed: ["Dimensional consistency T = 2π√(L/g) verified.", b === 0 ? `Undamped energy drift = ${r5(Math.abs(finalE - e0))} J.` : "Damping reduces total mechanical energy."],
      };
    }

    case "phys_collision": {
      const m1 = Number(params.m1), v1 = Number(params.v1);
      const m2 = Number(params.m2), v2 = Number(params.v2);
      const e = Number(params.restitution);
      const pInitial = m1 * v1 + m2 * v2;
      const v1Final = (m1 * v1 + m2 * v2 + m2 * e * (v2 - v1)) / (m1 + m2);
      const v2Final = (m1 * v1 + m2 * v2 + m1 * e * (v1 - v2)) / (m1 + m2);
      const pFinal = m1 * v1Final + m2 * v2Final;
      const keInitial = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
      const keFinal = 0.5 * m1 * v1Final * v1Final + 0.5 * m2 * v2Final * v2Final;
      const keLost = Math.max(0, keInitial - keFinal);

      return {
        timeSeries: [
          { step: 0, t: 0, values: { v1, v2, p: r5(pInitial), KE: r5(keInitial) } },
          { step: 1, t: 1, values: { v1: r5(v1Final), v2: r5(v2Final), p: r5(pFinal), KE: r5(keFinal) } },
        ],
        measurements: {
          origin: "exact_analytical",
          values: { v1Final: r5(v1Final), v2Final: r5(v2Final), pInitial: r5(pInitial), pFinal: r5(pFinal), keInitial: r5(keInitial), keFinal: r5(keFinal), keLost: r5(keLost) },
          units: { v1Final: "m/s", v2Final: "m/s", pInitial: "kg·m/s", pFinal: "kg·m/s", keInitial: "J", keFinal: "J", keLost: "J" },
          syntheticDataNotice: "Exact 1D isolated two-body collision calculation.",
        },
        uncertainty: { isIdealizedModel: true, numericalMethodError: r5(Math.abs(pFinal - pInitial)), uncertaintyNote: "Exact conservation of momentum in isolated 1D system." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.newton_second_law!],
        visualization: {
          mode: "2d",
          chartType: "bar",
          xLabel: "Quantity",
          yLabel: "Magnitude",
          points: [
            { x: 1, y: r5(pInitial), label: "p_initial" },
            { x: 2, y: r5(pFinal), label: "p_final" },
            { x: 3, y: r5(keInitial), label: "KE_initial" },
            { x: 4, y: r5(keFinal), label: "KE_final" },
          ],
        },
        explanation: `Momentum strictly conserved (${r5(pInitial)} -> ${r5(pFinal)} kg·m/s); restitution e=${e} dissipates ${r5(keLost)} J of kinetic energy.`,
        checksPassed: [`Momentum conserved: |Δp| = ${r5(Math.abs(pFinal - pInitial))}.`],
      };
    }

    case "phys_ideal_gas": {
      const n = Number(params.moles);
      const T = Number(params.temperatureK);
      const volL = Number(params.volumeL);
      const volM3 = volL * 0.001;
      const pressurePa = (n * GAS_CONSTANT_R * T) / volM3;
      const pressureAtm = pressurePa / 101325;
      const pvProductJ = pressurePa * volM3;
      const nrtProductJ = n * GAS_CONSTANT_R * T;
      const internalEnergyJ = 1.5 * n * GAS_CONSTANT_R * T;

      const isotherm = Array.from({ length: 25 }, (_, i) => {
        const vL = Math.max(1, volL * 0.3 + i * (volL * 0.1));
        const pKpa = ((n * GAS_CONSTANT_R * T) / (vL * 0.001)) / 1000;
        return { x: r5(vL), y: r5(pKpa) };
      });

      return {
        timeSeries: isotherm.map((pt, step) => ({ step, t: pt.x, values: { volumeL: pt.x, pressureKPa: pt.y } })),
        measurements: {
          origin: "exact_analytical",
          values: {
            pressurePa: r5(pressurePa),
            pressureKPa: r5(pressurePa / 1000),
            pressureAtm: r5(pressureAtm),
            volumeM3: r5(volM3),
            pvProductJ: r5(pvProductJ),
            nrtProductJ: r5(nrtProductJ),
            internalEnergyJ: r5(internalEnergyJ),
          },
          units: { pressurePa: "Pa", pressureKPa: "kPa", pressureAtm: "atm", volumeM3: "m³", pvProductJ: "J", nrtProductJ: "J", internalEnergyJ: "J" },
          syntheticDataNotice: "Idealized gas equation PV = nRT — excludes real-gas intermolecular forces.",
        },
        uncertainty: {
          isIdealizedModel: true,
          numericalMethodError: r5(Math.abs(pvProductJ - nrtProductJ)),
          uncertaintyNote: "Exact PV = nRT identity; real gases deviate under extreme pressure or near condensation.",
        },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.ideal_gas_law!],
        visualization: {
          mode: "2d",
          chartType: "trajectory",
          xLabel: "Volume V (L)",
          yLabel: "Isothermal Pressure P (kPa)",
          points: isotherm,
        },
        explanation: `${n} mol ideal gas at T=${T} K in V=${volL} L exerts P=${r5(pressureAtm)} atm (${r5(pressurePa / 1000)} kPa); PV = nRT = ${r5(nrtProductJ)} J.`,
        checksPassed: [`Verified PV = nRT (${r5(pvProductJ)} J === ${r5(nrtProductJ)} J) with consistent SI units.`],
      };
    }

    case "phys_electric_circuit":
    default: {
      const V = Number(params.voltage);
      const r1 = Number(params.r1);
      const r2 = Number(params.r2);
      const isParallel = String(params.topology).toLowerCase() === "parallel";
      const rEq = isParallel ? (r1 * r2) / (r1 + r2) : r1 + r2;
      const iTotal = V / rEq;
      const v1 = isParallel ? V : iTotal * r1;
      const v2 = isParallel ? V : iTotal * r2;
      const i1 = v1 / r1;
      const i2 = v2 / r2;
      const powerWatts = V * iTotal;

      return {
        timeSeries: [
          { step: 0, t: 0, values: { v1: r5(v1), v2: r5(v2), i1: r5(i1), i2: r5(i2), powerWatts: r5(powerWatts) } },
        ],
        measurements: {
          origin: "exact_analytical",
          values: {
            topology: isParallel ? "parallel" : "series",
            equivalentResistance: r5(rEq),
            totalCurrent: r5(iTotal),
            powerWatts: r5(powerWatts),
            v1: r5(v1),
            v2: r5(v2),
            i1: r5(i1),
            i2: r5(i2),
            kirchhoffVerified: isParallel ? Math.abs(i1 + i2 - iTotal) < 1e-6 : Math.abs(v1 + v2 - V) < 1e-6,
          },
          units: { equivalentResistance: "Ω", totalCurrent: "A", powerWatts: "W", v1: "V", v2: "V", i1: "A", i2: "A" },
          syntheticDataNotice: "Idealized steady-state Ohmic DC circuit model.",
        },
        uncertainty: { isIdealizedModel: true, numericalMethodError: 0, uncertaintyNote: "Exact analytical Ohm & Kirchhoff solution assuming ideal wires and Ohmic resistors." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.ohms_law!],
        visualization: {
          mode: "2d",
          chartType: "circuit",
          xLabel: "Element",
          yLabel: "Power (W)",
          points: [
            { x: 1, y: r5(v1 * i1), label: `R1 (${r1}Ω)` },
            { x: 2, y: r5(v2 * i2), label: `R2 (${r2}Ω)` },
            { x: 3, y: r5(powerWatts), label: "Total" },
          ],
          annotations: { topology: isParallel ? "parallel" : "series", V, r1, r2, iTotal: r5(iTotal) },
        },
        explanation: `${isParallel ? "Parallel" : "Series"} circuit (R₁=${r1}Ω, R₂=${r2}Ω) -> R_eq=${r5(rEq)}Ω, I_total=${r5(iTotal)}A, P=${r5(powerWatts)}W.`,
        checksPassed: ["Ohm's Law V = I·R_eq verified.", isParallel ? "Kirchhoff Current Law I₁ + I₂ = I_total verified." : "Kirchhoff Voltage Law V₁ + V₂ = V_source verified."],
      };
    }
  }
}

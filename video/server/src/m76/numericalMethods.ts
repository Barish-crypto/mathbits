/**
 * M7.6 Phase E — Audited Numerical Methods Registry & Deterministic Solvers
 *
 * Zero eval / zero dynamic code execution.
 * Every method explicitly documents its mathematical basis, accuracy order,
 * stability limits, step-size constraints, failure modes, and honest support status.
 */

import type {
  M76ExecutionProfile,
  M76NumericalMethodDescriptor,
  M76NumericalMethodId,
} from "./types.js";

export const M76_SOLVER_VERSION = "m7.6-ts-solvers.1.0.0" as const;

export const M76_NUMERICAL_METHODS_REGISTRY: Record<
  M76NumericalMethodId,
  M76NumericalMethodDescriptor
> = {
  ANALYTICAL_CLOSED_FORM: {
    method: "ANALYTICAL_CLOSED_FORM",
    family: "ANALYTICAL",
    status: "IMPLEMENTED",
    mathematical_basis: "Exact closed-form evaluation of known analytical solutions",
    supported_model_types: ["CONTINUOUS_DETERMINISTIC", "STATIC", "DYNAMIC", "NON_SPATIAL"],
    order_of_accuracy: null,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Subject only to IEEE-754 floating-point overflow/cancellation",
    step_size_requirements: "Sampling grid only; no integration truncation error",
    error_estimates: "Machine epsilon (~1e-15 relative)",
    runtime_complexity: "O(N)",
    known_failure_modes: ["Domain singularity (division by zero)", "Floating-point overflow"],
  },
  EULER: {
    method: "EULER",
    family: "ODE",
    status: "IMPLEMENTED",
    mathematical_basis: "Explicit first-order forward Euler: y_{n+1} = y_n + h f(t_n, y_n)",
    supported_model_types: ["CONTINUOUS_DETERMINISTIC", "DYNAMIC", "NON_SPATIAL"],
    order_of_accuracy: 1,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Conditionally stable; energy grows monotonically on conservative oscillators",
    step_size_requirements: "Requires |1 + h*lambda| <= 1 for stiff/oscillatory eigenvalues",
    error_estimates: "Local O(h^2), Global O(h)",
    runtime_complexity: "O(N * d)",
    known_failure_modes: ["Secular energy blow-up on oscillators/orbits", "Stiff instability"],
  },
  MIDPOINT: {
    method: "MIDPOINT",
    family: "ODE",
    status: "IMPLEMENTED",
    mathematical_basis: "Explicit 2nd-order Runge-Kutta (midpoint): k1=f(t,y), k2=f(t+h/2, y+h/2*k1)",
    supported_model_types: ["CONTINUOUS_DETERMINISTIC", "DYNAMIC", "NON_SPATIAL"],
    order_of_accuracy: 2,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Conditionally stable; non-symplectic over long orbital horizons",
    step_size_requirements: "Step h must resolve shortest oscillation period (h << T/20)",
    error_estimates: "Local O(h^3), Global O(h^2)",
    runtime_complexity: "O(2 * N * d)",
    known_failure_modes: ["Instability on stiff systems", "Long-term phase/energy drift"],
  },
  RK4: {
    method: "RK4",
    family: "ODE",
    status: "IMPLEMENTED",
    mathematical_basis: "Classical 4th-order explicit Runge-Kutta (4 stages per step)",
    supported_model_types: ["CONTINUOUS_DETERMINISTIC", "DYNAMIC", "NON_SPATIAL"],
    order_of_accuracy: 4,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Explicit stability region bounded along negative real axis (~-2.785)",
    step_size_requirements: "Fixed h; verify via step-halving convergence check",
    error_estimates: "Local O(h^5), Global O(h^4)",
    runtime_complexity: "O(4 * N * d)",
    known_failure_modes: ["Divergence on stiff ODEs", "Secular energy drift over very long horizons"],
  },
  ADAPTIVE_RK45: {
    method: "ADAPTIVE_RK45",
    family: "ODE",
    status: "IMPLEMENTED",
    mathematical_basis: "Dormand-Prince embedded RK5(4) pair with local error step-size adaptation",
    supported_model_types: ["CONTINUOUS_DETERMINISTIC", "DYNAMIC", "NON_SPATIAL"],
    order_of_accuracy: 5,
    is_adaptive: true,
    is_symplectic: false,
    stability_limitations: "Explicit adaptive; inefficient on strongly stiff systems",
    step_size_requirements: "Automatically adjusts h within [h_min, h_max] to meet atol/rtol",
    error_estimates: "Embedded 4th/5th-order local truncation error estimate per step",
    runtime_complexity: "O(6 * N_accepted * d)",
    known_failure_modes: ["Step-size underflow near singularities or stiffness", "Step budget exhaustion"],
  },
  SYMPLECTIC_VERLET: {
    method: "SYMPLECTIC_VERLET",
    family: "ODE",
    status: "IMPLEMENTED",
    mathematical_basis: "Velocity-Verlet 2nd-order symplectic integrator for separable Hamiltonians H(q,p)=T(p)+V(q)",
    supported_model_types: ["CONTINUOUS_DETERMINISTIC", "DYNAMIC", "SPATIAL", "NON_SPATIAL"],
    order_of_accuracy: 2,
    is_adaptive: false,
    is_symplectic: true,
    stability_limitations: "Time-reversible & phase-space volume preserving; bounded energy oscillation for h < 2/omega_max",
    step_size_requirements: "Constant step h required to preserve symplectic structure",
    error_estimates: "Local O(h^3), Global O(h^2), bounded shadow-Hamiltonian energy error",
    runtime_complexity: "O(N * d)",
    known_failure_modes: ["Loss of symplecticity if variable step size is naively applied", "Instability for h*omega > 2"],
  },
  FINITE_DIFFERENCE_1D: {
    method: "FINITE_DIFFERENCE_1D",
    family: "PDE",
    status: "IMPLEMENTED",
    mathematical_basis: "Explicit 1D FTCS finite-difference scheme with CFL stability enforcement",
    supported_model_types: ["SPATIAL", "CONTINUOUS_DETERMINISTIC", "DYNAMIC"],
    order_of_accuracy: 2,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Strict CFL condition: r = alpha * dt / dx^2 <= 0.5 (diffusion) or c*dt/dx <= 1 (wave)",
    step_size_requirements: "dt bounded quadratically by dx^2 for parabolic equations",
    error_estimates: "O(dt + dx^2)",
    runtime_complexity: "O(N_t * N_x)",
    known_failure_modes: ["Exponential blow-up when CFL > stability bound", "Boundary reflection artifacts"],
  },
  FINITE_VOLUME: {
    method: "FINITE_VOLUME",
    family: "PDE",
    status: "UNSUPPORTED",
    mathematical_basis: "Cell-averaged conservation law flux integration",
    supported_model_types: ["SPATIAL", "CONTINUOUS_DETERMINISTIC", "DYNAMIC"],
    order_of_accuracy: 2,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Not implemented in M7.6 local runtime",
    step_size_requirements: "CFL-limited",
    error_estimates: "UNSUPPORTED",
    runtime_complexity: "O(N_t * N_cells)",
    known_failure_modes: ["Solver not installed"],
  },
  FINITE_ELEMENT: {
    method: "FINITE_ELEMENT",
    family: "PDE",
    status: "UNSUPPORTED",
    mathematical_basis: "Weak-form Galerkin finite element discretization",
    supported_model_types: ["SPATIAL", "CONTINUOUS_DETERMINISTIC"],
    order_of_accuracy: 2,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Requires FEM mesh & sparse linear solver (not installed)",
    step_size_requirements: "Mesh quality dependent",
    error_estimates: "UNSUPPORTED",
    runtime_complexity: "O(N_dof^1.5..3)",
    known_failure_modes: ["Solver not installed"],
  },
  SPECTRAL_METHOD: {
    method: "SPECTRAL_METHOD",
    family: "PDE",
    status: "UNSUPPORTED",
    mathematical_basis: "Global Fourier/Chebyshev spectral expansion",
    supported_model_types: ["SPATIAL", "CONTINUOUS_DETERMINISTIC"],
    order_of_accuracy: null,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Not implemented in M7.6 local runtime",
    step_size_requirements: "Smooth periodic or Chebyshev-bounded domains",
    error_estimates: "UNSUPPORTED",
    runtime_complexity: "O(N_t * N log N)",
    known_failure_modes: ["Solver not installed", "Gibbs ringing on discontinuities"],
  },
  MONTE_CARLO: {
    method: "MONTE_CARLO",
    family: "STOCHASTIC",
    status: "IMPLEMENTED",
    mathematical_basis: "Seeded pseudo-random sampling (Mulberry32 + Box-Muller) with Welford variance & 95% CI",
    supported_model_types: ["DISCRETE_STOCHASTIC", "CONTINUOUS_STOCHASTIC", "STATIC", "DYNAMIC"],
    order_of_accuracy: 0.5,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Statistical error shrinks slowly as O(1 / sqrt(N))",
    step_size_requirements: "Explicit random_seed and sample_count >= 100 required",
    error_estimates: "Standard error SE = s / sqrt(N); 95% CI = mean +/- 1.96 * SE",
    runtime_complexity: "O(N_samples)",
    known_failure_modes: ["Missing random seed breaks reproducibility", "Insufficient samples yield wide CI"],
  },
  RANDOM_WALK: {
    method: "RANDOM_WALK",
    family: "STOCHASTIC",
    status: "IMPLEMENTED",
    mathematical_basis: "Discrete-time seeded random walk with ensemble mean and MSD tracking",
    supported_model_types: ["DISCRETE_STOCHASTIC", "DYNAMIC"],
    order_of_accuracy: 0.5,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Ensemble variance scales linearly with step count t",
    step_size_requirements: "Explicit random_seed required",
    error_estimates: "Ensemble SE scales as O(1/sqrt(N_trajectories))",
    runtime_complexity: "O(N_steps * N_trajectories)",
    known_failure_modes: ["Single trajectory mistaken for ensemble expectation"],
  },
  MARKOV_CHAIN: {
    method: "MARKOV_CHAIN",
    family: "STOCHASTIC",
    status: "IMPLEMENTED",
    mathematical_basis: "Discrete-time finite-state Markov transition matrix / seeded chain sampling",
    supported_model_types: ["DISCRETE_STOCHASTIC", "DYNAMIC"],
    order_of_accuracy: null,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Transition rows must sum to 1 with entries in [0,1]",
    step_size_requirements: "Unit discrete steps",
    error_estimates: "Exact distribution propagation or O(1/sqrt(N)) sampling",
    runtime_complexity: "O(N_steps * S^2)",
    known_failure_modes: ["Non-stochastic transition matrix", "Slow mixing near reducible classes"],
  },
  STOCHASTIC_SDE: {
    method: "STOCHASTIC_SDE",
    family: "STOCHASTIC",
    status: "UNSUPPORTED",
    mathematical_basis: "Euler-Maruyama / Milstein Ito SDE integrator",
    supported_model_types: ["CONTINUOUS_STOCHASTIC", "DYNAMIC"],
    order_of_accuracy: 0.5,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Not enabled in M7.6 core catalog",
    step_size_requirements: "Strong vs weak convergence step constraints",
    error_estimates: "UNSUPPORTED",
    runtime_complexity: "O(N_steps * N_paths)",
    known_failure_modes: ["Solver not enabled"],
  },
  DISCRETE_EVENT: {
    method: "DISCRETE_EVENT",
    family: "DISCRETE",
    status: "IMPLEMENTED",
    mathematical_basis: "Deterministic / seeded event-driven state transition queue simulator",
    supported_model_types: ["DISCRETE_DETERMINISTIC", "DISCRETE_STOCHASTIC", "DYNAMIC"],
    order_of_accuracy: null,
    is_adaptive: true,
    is_symplectic: false,
    stability_limitations: "Queueing stability requires arrival rate lambda < service rate mu",
    step_size_requirements: "Event timestamps advance strictly monotonically",
    error_estimates: "Exact event trace for fixed seed",
    runtime_complexity: "O(N_events log N_events)",
    known_failure_modes: ["Unstable queue growth when rho = lambda/mu >= 1"],
  },
  STATE_TRANSITION: {
    method: "STATE_TRANSITION",
    family: "DISCRETE",
    status: "IMPLEMENTED",
    mathematical_basis: "Deterministic step-by-step recurrence / algorithm state machine",
    supported_model_types: ["DISCRETE_DETERMINISTIC", "DISCRETE_STOCHASTIC", "DYNAMIC"],
    order_of_accuracy: null,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Domain invariants checked at every state transition",
    step_size_requirements: "Unit generation / step increments",
    error_estimates: "Exact deterministic transition trace",
    runtime_complexity: "O(N_steps)",
    known_failure_modes: ["Invariant violation", "Unbounded state explosion"],
  },
  CELLULAR_AUTOMATON: {
    method: "CELLULAR_AUTOMATON",
    family: "DISCRETE",
    status: "IMPLEMENTED",
    mathematical_basis: "Synchronous discrete lattice neighborhood update rule",
    supported_model_types: ["DISCRETE_DETERMINISTIC", "SPATIAL", "DYNAMIC"],
    order_of_accuracy: null,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Boundary wrapping vs fixed boundary alters edge dynamics",
    step_size_requirements: "Unit generation ticks",
    error_estimates: "Exact discrete evolution",
    runtime_complexity: "O(N_steps * N_cells)",
    known_failure_modes: ["Finite-grid boundary artifacts"],
  },
  GRADIENT_DESCENT: {
    method: "GRADIENT_DESCENT",
    family: "OPTIMIZATION",
    status: "IMPLEMENTED",
    mathematical_basis: "First-order iterative parameter update theta_{k+1} = theta_k - lr * grad L(theta_k)",
    supported_model_types: ["DISCRETE_DETERMINISTIC", "DYNAMIC"],
    order_of_accuracy: 1,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Diverges when learning rate lr > 2 / L_max (Lipschitz constant)",
    step_size_requirements: "Learning rate tuned to local curvature",
    error_estimates: "Gradient norm ||grad L|| and loss monotonicity tracking",
    runtime_complexity: "O(N_epochs * N_params)",
    known_failure_modes: ["Learning-rate divergence", "Local minima / saddle points"],
  },
  BACKPROPAGATION: {
    method: "BACKPROPAGATION",
    family: "OPTIMIZATION",
    status: "IMPLEMENTED",
    mathematical_basis: "Exact reverse-mode chain-rule gradients on typed MLP + central finite-difference verification",
    supported_model_types: ["DISCRETE_DETERMINISTIC", "DYNAMIC"],
    order_of_accuracy: 1,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Sensitive to learning rate and activation saturation",
    step_size_requirements: "Small learning rate; gradient checked with eps = 1e-6",
    error_estimates: "Finite-difference relative gradient error verified < 1e-5",
    runtime_complexity: "O(N_epochs * N_samples * N_weights)",
    known_failure_modes: ["Exploding/vanishing gradients", "Overshooting lr"],
  },
  NEWTON_METHOD: {
    method: "NEWTON_METHOD",
    family: "OPTIMIZATION",
    status: "IMPLEMENTED",
    mathematical_basis: "1D/scalar Newton-Raphson root/extremum iteration x_{k+1} = x_k - f(x_k)/f'(x_k)",
    supported_model_types: ["DISCRETE_DETERMINISTIC", "STATIC"],
    order_of_accuracy: 2,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Locally quadratically convergent; fails near f'(x) = 0",
    step_size_requirements: "Requires good initial guess",
    error_estimates: "|f(x_k)| and |x_{k+1} - x_k|",
    runtime_complexity: "O(N_iter)",
    known_failure_modes: ["Zero derivative division", "Cycle or divergence far from root"],
  },
  CONSTRAINED_OPTIMIZATION: {
    method: "CONSTRAINED_OPTIMIZATION",
    family: "OPTIMIZATION",
    status: "UNSUPPORTED",
    mathematical_basis: "Interior-point / SQP nonlinear constrained solver",
    supported_model_types: ["STATIC", "CONTINUOUS_DETERMINISTIC"],
    order_of_accuracy: null,
    is_adaptive: false,
    is_symplectic: false,
    stability_limitations: "Not installed in M7.6 local runtime",
    step_size_requirements: "KKT feasibility",
    error_estimates: "UNSUPPORTED",
    runtime_complexity: "O(N_iter * d^3)",
    known_failure_modes: ["Solver not installed"],
  },
};

export interface M76ProfileSpec {
  profile: M76ExecutionProfile;
  dt_scale: number;
  max_steps_cap: number;
  mc_samples_default: number;
  max_runtime_ms: number;
  max_memory_mb: number;
  convergence_required: boolean;
  description: string;
}

export const M76_EXECUTION_PROFILES: Record<M76ExecutionProfile, M76ProfileSpec> = {
  QUICK_PREVIEW: {
    profile: "QUICK_PREVIEW",
    dt_scale: 2.0,
    max_steps_cap: 250,
    mc_samples_default: 1000,
    max_runtime_ms: 1500,
    max_memory_mb: 128,
    convergence_required: false,
    description: "Fast preview grid for interactive Create estimation; coarser step within stability bounds.",
  },
  EDUCATIONAL: {
    profile: "EDUCATIONAL",
    dt_scale: 1.0,
    max_steps_cap: 1200,
    mc_samples_default: 5000,
    max_runtime_ms: 4000,
    max_memory_mb: 256,
    convergence_required: true,
    description: "Balanced accuracy and clarity for educational video frames and real-time plots.",
  },
  STANDARD: {
    profile: "STANDARD",
    dt_scale: 0.5,
    max_steps_cap: 4000,
    mc_samples_default: 15000,
    max_runtime_ms: 8000,
    max_memory_mb: 384,
    convergence_required: true,
    description: "Refined step size with multi-step convergence and conservation checks.",
  },
  HIGH_ACCURACY: {
    profile: "HIGH_ACCURACY",
    dt_scale: 0.2,
    max_steps_cap: 15000,
    mc_samples_default: 50000,
    max_runtime_ms: 15000,
    max_memory_mb: 512,
    convergence_required: true,
    description: "Tight numerical tolerance (<=1e-6) with full step-halving convergence verification.",
  },
  RESEARCH_GRADE: {
    profile: "RESEARCH_GRADE",
    dt_scale: 0.1,
    max_steps_cap: 30000,
    mc_samples_default: 100000,
    max_runtime_ms: 25000,
    max_memory_mb: 768,
    convergence_required: true,
    description:
      "Only allowed when model has verified analytical/reference benchmark, multi-step convergence, and conservation checks; never claims experimental calibration unless external data is attached.",
  },
};

export function getNumericalMethodDescriptor(
  method: M76NumericalMethodId
): M76NumericalMethodDescriptor {
  return M76_NUMERICAL_METHODS_REGISTRY[method];
}

export function isMethodSupported(method: M76NumericalMethodId): boolean {
  return M76_NUMERICAL_METHODS_REGISTRY[method]?.status === "IMPLEMENTED";
}

/** Deterministic seeded PRNG (Mulberry32) with inspectable internal state for checkpoints. */
export class SeededRng {
  private state: number;
  public readonly initialSeed: number;

  constructor(seed: number) {
    if (!Number.isFinite(seed)) {
      throw new Error("SeededRng requires a finite numeric random seed");
    }
    this.initialSeed = seed >>> 0;
    this.state = this.initialSeed;
  }

  getState(): number {
    return this.state >>> 0;
  }

  setState(state: number): void {
    this.state = state >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextGaussian(): number {
    const u1 = Math.max(1e-12, this.next());
    const u2 = this.next();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
}

export type OdeRhs = (t: number, y: number[]) => number[];

export interface OdeStepResult {
  t: number;
  y: number[];
  localError?: number;
  dtUsed: number;
}

export function allFinite(vec: number[]): boolean {
  for (let i = 0; i < vec.length; i++) {
    if (!Number.isFinite(vec[i])) return false;
  }
  return true;
}

/** Advance a single fixed ODE step using Euler, Midpoint, or RK4. */
export function stepFixedOde(
  method: "EULER" | "MIDPOINT" | "RK4",
  rhs: OdeRhs,
  t: number,
  y: number[],
  dt: number
): OdeStepResult {
  const n = y.length;
  if (method === "EULER") {
    const k1 = rhs(t, y);
    const next = new Array<number>(n);
    for (let i = 0; i < n; i++) next[i] = y[i]! + dt * k1[i]!;
    return { t: t + dt, y: next, dtUsed: dt };
  }
  if (method === "MIDPOINT") {
    const k1 = rhs(t, y);
    const yMid = new Array<number>(n);
    for (let i = 0; i < n; i++) yMid[i] = y[i]! + 0.5 * dt * k1[i]!;
    const k2 = rhs(t + 0.5 * dt, yMid);
    const next = new Array<number>(n);
    for (let i = 0; i < n; i++) next[i] = y[i]! + dt * k2[i]!;
    return { t: t + dt, y: next, dtUsed: dt };
  }
  // Classic RK4
  const k1 = rhs(t, y);
  const y2 = new Array<number>(n);
  for (let i = 0; i < n; i++) y2[i] = y[i]! + 0.5 * dt * k1[i]!;
  const k2 = rhs(t + 0.5 * dt, y2);
  const y3 = new Array<number>(n);
  for (let i = 0; i < n; i++) y3[i] = y[i]! + 0.5 * dt * k2[i]!;
  const k3 = rhs(t + 0.5 * dt, y3);
  const y4 = new Array<number>(n);
  for (let i = 0; i < n; i++) y4[i] = y[i]! + dt * k3[i]!;
  const k4 = rhs(t + dt, y4);
  const next = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    next[i] = y[i]! + (dt / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
  }
  return { t: t + dt, y: next, dtUsed: dt };
}

/** Single step of Dormand-Prince RK5(4) adaptive ODE integrator. */
export function stepAdaptiveRk45(
  rhs: OdeRhs,
  t: number,
  y: number[],
  dtInitial: number,
  tEnd: number,
  atol = 1e-7,
  rtol = 1e-6
): { t: number; y: number[]; dtNext: number; dtUsed: number; localError: number } {
  const n = y.length;
  let h = Math.min(dtInitial, tEnd - t);
  const hMin = 1e-9;

  for (let attempt = 0; attempt < 18; attempt++) {
    const k1 = rhs(t, y);
    const y2 = y.map((v, i) => v + h * (1 / 5) * k1[i]!);
    const k2 = rhs(t + (1 / 5) * h, y2);
    const y3 = y.map((v, i) => v + h * ((3 / 40) * k1[i]! + (9 / 40) * k2[i]!));
    const k3 = rhs(t + (3 / 10) * h, y3);
    const y4 = y.map(
      (v, i) => v + h * ((44 / 45) * k1[i]! - (56 / 15) * k2[i]! + (32 / 9) * k3[i]!)
    );
    const k4 = rhs(t + (4 / 5) * h, y4);
    const y5 = y.map(
      (v, i) =>
        v +
        h *
          ((19372 / 6561) * k1[i]! -
            (25360 / 2187) * k2[i]! +
            (64448 / 6561) * k3[i]! -
            (212 / 729) * k4[i]!)
    );
    const k5 = rhs(t + (8 / 9) * h, y5);
    const y6 = y.map(
      (v, i) =>
        v +
        h *
          ((9017 / 3168) * k1[i]! -
            (355 / 33) * k2[i]! +
            (46732 / 5247) * k3[i]! +
            (49 / 176) * k4[i]! -
            (5103 / 18656) * k5[i]!)
    );
    const k6 = rhs(t + h, y6);
    const y5th = y.map(
      (v, i) =>
        v +
        h *
          ((35 / 384) * k1[i]! +
            (500 / 1113) * k3[i]! +
            (125 / 192) * k4[i]! -
            (2187 / 6784) * k5[i]! +
            (11 / 84) * k6[i]!)
    );
    const k7 = rhs(t + h, y5th);
    const y4th = y.map(
      (v, i) =>
        v +
        h *
          ((5179 / 57600) * k1[i]! +
            (7571 / 16695) * k3[i]! +
            (393 / 640) * k4[i]! -
            (92097 / 339200) * k5[i]! +
            (187 / 2100) * k6[i]! +
            (1 / 40) * k7[i]!)
    );

    let errNorm = 0;
    for (let i = 0; i < n; i++) {
      const sc = atol + rtol * Math.max(Math.abs(y[i]!), Math.abs(y5th[i]!));
      const e = Math.abs(y5th[i]! - y4th[i]!) / sc;
      if (e > errNorm) errNorm = e;
    }

    if (!Number.isFinite(errNorm) || !allFinite(y5th)) {
      return { t: t + h, y: y5th, dtNext: h, dtUsed: h, localError: Number.POSITIVE_INFINITY };
    }

    if (errNorm <= 1.0 || h <= hMin) {
      const factor = errNorm === 0 ? 2.0 : Math.min(2.5, Math.max(0.25, 0.9 * Math.pow(errNorm, -0.2)));
      return {
        t: t + h,
        y: y5th,
        dtNext: Math.max(hMin, h * factor),
        dtUsed: h,
        localError: errNorm * atol,
      };
    }

    const shrink = Math.max(0.15, 0.9 * Math.pow(errNorm, -0.25));
    h = Math.max(hMin, h * shrink);
  }

  // Fallback return if step failed to converge in 18 reductions
  const fb = stepFixedOde("RK4", rhs, t, y, h);
  return { t: fb.t, y: fb.y, dtNext: h, dtUsed: h, localError: 1.0 };
}

/**
 * Velocity-Verlet symplectic step for 2nd-order mechanical systems:
 * state = [q_0..q_{m-1}, v_0..v_{m-1}]
 */
export function stepSymplecticVerlet(
  accel: (q: number[], t: number) => number[],
  t: number,
  q: number[],
  v: number[],
  dt: number
): { t: number; q: number[]; v: number[] } {
  const a0 = accel(q, t);
  const qNext = q.map((qi, i) => qi + v[i]! * dt + 0.5 * a0[i]! * dt * dt);
  const a1 = accel(qNext, t + dt);
  const vNext = v.map((vi, i) => vi + 0.5 * (a0[i]! + a1[i]!) * dt);
  return { t: t + dt, q: qNext, v: vNext };
}

/**
 * 1D Explicit Finite-Difference Heat Diffusion step (FTCS) with CFL diagnostic.
 */
export function stepFiniteDifferenceHeat1D(
  u: number[],
  alpha: number,
  dx: number,
  dt: number,
  leftBoundary = 0,
  rightBoundary = 0
): { next: number[]; cfl: number; stable: boolean } {
  const r = (alpha * dt) / (dx * dx);
  const next = new Array<number>(u.length);
  next[0] = leftBoundary;
  next[u.length - 1] = rightBoundary;
  for (let i = 1; i < u.length - 1; i++) {
    next[i] = u[i]! + r * (u[i + 1]! - 2 * u[i]! + u[i - 1]!);
  }
  return { next, cfl: r, stable: r <= 0.5 && allFinite(next) };
}

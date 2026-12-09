# M7.4 Example Generation & Provenance Report

**Source:** `C:/Project/video/server/src/m74/examplesAnalogiesMisconceptions.ts`

## Reality Classification & Computational Verification

Every `M74ExampleItem` explicitly distinguishes:
- `REAL_DOCUMENTED` (e.g., Ruben & Kamen 1941 `18O` photosynthesis isotope experiment; Luria & Delbrück 1943 fluctuation test; Ashby 2003 GPS relativistic clock offset `+38 us/day`; Joule ideal-gas free expansion).
- `COMPUTATIONALLY_GENERATED` with executed deterministic `computed_check` (e.g., Entropy `k_B * ln(2^10) = 9.5699e-23 J/K`; Fourier square-wave `b_1 = 4/pi = 1.2732`, `b_3 = 0.4244`; Backpropagation `x=2, w=1.5, y=4 -> dL/dw = -2, w_new = 1.70`; MO bond orders `H2 = 1, He2 = 0`; Haploid selection `p0=0.200 -> p1=0.263`; Faraday rotating coil `N*Phi_max*omega = 15.708 V`).
- `HYPOTHETICAL_ILLUSTRATIVE` (for general fallback topics without linked M7.2 empirical sources — marked `ILLUSTRATIVE_UNVERIFIED`, NEVER fabricating historical events or experiments).

Verified in `m74.test.ts` test #4.

# M7.5 Representation Intelligence Report

**Source:** `C:/Project/video/server/src/m75/representationAndComposition.ts`

## 22 Supported Representation Types

`TEXT_CARD`, `DIAGRAM`, `FLOWCHART`, `GRAPH`, `MATHEMATICAL_PLOT`, `DATA_VISUALIZATION`, `TIMELINE`, `COMPARISON_VIEW`, `CROSS_SECTION`, `VECTOR_FIELD`, `PARTICLE_SYSTEM`, `MOLECULAR_MODEL`, `BIOLOGICAL_STRUCTURE`, `GEOMETRIC_MODEL`, `2D_ANIMATION`, `3D_ANIMATION`, `PHYSICAL_SIMULATION`, `ALGORITHM_SIMULATION`, `SPATIAL_VISUALIZATION`, `MAP`, `REAL_FOOTAGE`, `MIXED_MEDIA`.

## Runtime-Grounded Selection Rules

- Prefers the simplest visual form that communicates the concept accurately (`PURE_2D` for Merge Sort and LCAO Molecular Orbitals; `TRUE_3D_RENDER` only where depth/3D spatial topology materially clarifies the concept).
- Refuses unsupported capabilities (`REAL_FOOTAGE` degrades honestly to `DIAGRAM` with explicit limitation).
- Across the 8 live Phase Q experiments, **6 distinct primary representations** were selected and rendered: `MATHEMATICAL_PLOT`, `SPATIAL_VISUALIZATION`, `BIOLOGICAL_STRUCTURE`, `ALGORITHM_SIMULATION`, `MOLECULAR_MODEL`, and `PHYSICAL_SIMULATION`.

# M4.2 Domain Capability Matrix

Statuses: **IMPLEMENTED** · **PARTIAL** · **EXPERIMENTAL** · **UNSUPPORTED**

A domain/concept is IMPLEMENTED only with validateInput + model + real states + viz + science check + inspectable output.

| Domain | Package capability | IMPLEMENTED concepts | PARTIAL / EXPERIMENTAL | UNSUPPORTED (declared) |
|--------|--------------------|----------------------|------------------------|------------------------|
| algorithms | IMPLEMENTED | merge_sort, bubble_sort, bfs_dfs, binary_search, graph_traversal | — | dijkstra |
| mathematics | PARTIAL | quadratic_function, derivative_tangent | definite_integral (EXPERIMENTAL) | probability_distribution, linear_function |
| physics | PARTIAL | projectile_motion | uniform_acceleration (PARTIAL); newtons_laws / energy (EXPERIMENTAL) | wave_propagation, electric_circuits |
| chemistry | PARTIAL | water_molecule | chemical_bond (PARTIAL); atomic_structure (EXPERIMENTAL) | balanced_reaction |
| biology | PARTIAL | dna_replication | cell_structure (EXPERIMENTAL) | evolution, ecosystem |
| astronomy | PARTIAL | circular_orbit | solar_system_scale (EXPERIMENTAL) | galaxy |
| computer_science | PARTIAL | neural_forward, algorithms_delegate | memory_hierarchy (EXPERIMENTAL) | network_routing, cpu_pipeline |
| engineering | UNSUPPORTED | — | — | robotics, circuits, control_systems |
| geography | UNSUPPORTED | — | — | maps, climate |
| economics | UNSUPPORTED | — | — | supply_demand, market_equilibrium |

**Live MP4 evidence:** mathematics, physics, biology (see `M42_LIVE_VIDEO_REPORT.md`).  
Chemistry / astronomy / CS neural have deterministic tests + models; no dedicated live MP4 in M4.2 trio (C chose biology).

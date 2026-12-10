# M8.10 — Dynamic 17-Skill & M8 Engine Routing

## 1. Real On-Disk Skill Inspection

`inspectCanonical17SkillsOnDisk()` verifies all 17 canonical `SKILL.md` files under `C:\Project\video\.cursor\skills\<skillId>\SKILL.md` (17/17 confirmed present) and honestly reports `executionMode: "LOCAL_NODE_SPEC_ONLY"` without fabricating Cursor host-agent receipts.

## 2. Domain-Adapted Selection (Never a Fixed Chain)

| Topic / Domain | Specialist Skill Selected | 3D Motion Designer? | Video Skills (`10`, `01`)? | Core Computational Engine |
|---|---|---|---|---|
| **Bitcoin Proof of Work / "Thuật toán Bitcoin"** (`cryptography`) | `algorithm-animator` | Optional (`2D_WITH_OPTIONAL_3D`) | Only if `outputFormat === "video_mp4"` | `M8.2 sim_bitcoin_pow` + `M8.6` |
| **Neural Network Forward Propagation** (`ai`) | `ai-visualization-engineer` | Yes (`3D`) | Only if `video_mp4` | `M8.2 sim_neural_network_ff` + `M8.6` |
| **Genetic Algorithm** (`algorithms`) | `algorithm-animator` | **No** (`2D` optimal) | Only if `video_mp4` | `M8.2 sim_genetic_algorithm` + `M8.6` |
| **A\* Pathfinding** (`algorithms`) | `algorithm-animator` | **No** (`2D` grid optimal) | Only if `video_mp4` | `M8.2 sim_astar_pathfinding` + `M8.6` |
| **DNA Replication** (`biology`) | `physics-simulator` | Yes (`3D` double helix) | Only if `video_mp4` | `M8.5 bio_dna_replication` + `M8.6` |
| **Projectile Motion** (`physics`) | `physics-simulator` | **No** (`2D` trajectory optimal) | Yes when `video_mp4` requested | `M8.5 phys_projectile_motion` + `M8.6` |
| **Calculus** (`mathematics`) | `mathematics-visualizer` | **No** (`2D`) | Only if `video_mp4` | `M8.4 alg_gradient_descent` + `M8.6` |

Every routed step records `concept → requiredCapability → selectedSkillId → selectedEngine → dependencies → parallelGroup → rationale`.

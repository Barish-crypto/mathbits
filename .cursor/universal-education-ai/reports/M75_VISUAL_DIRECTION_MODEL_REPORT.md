# M7.5 Visual Direction Model Report

**Source:** `C:/Project/video/server/src/m75/types.ts` (`schema_version: "m7.5.v1"`)  
**Engine:** `C:/Project/video/server/src/m75/visualDirectorEngine.ts`

## Core Contract (`VisualDirectionPlan`)

Implements all 24 required fields: `visual_plan_id`, `topic_id`, `explanation_id`, `domain`, `audience_level`, `visual_style`, `visual_objectives`, `visual_metaphors`, `scene_sequence`, `representation_decisions`, `camera_direction`, `lighting_direction`, `color_direction`, `motion_direction`, `transition_direction`, `asset_requirements`, `rendering_requirements`, `accessibility_requirements`, `scientific_constraints`, `validation_references`, `resource_estimates`, `quality_constraints`, `version`, `status` — plus `quality_report`, `refinement_history`, `m62_workflow`, and `persistence`.

Every visual decision carries a typed `M75DecisionRationale` (`decision`, `reason`, `supporting_concept`, `evidence_or_explanation_ref`, `capability_requirement`, `confidence_limitations`, `alternative_approach`).

Plans are deterministically serializable, versioned in SQLite (`m75_visual_plans`), registered as immutable SHA256 artifacts in M6.4, linked in M6.5 traceability, and directly executable by M4.4 (`buildM44SceneFromVisualPlan`).

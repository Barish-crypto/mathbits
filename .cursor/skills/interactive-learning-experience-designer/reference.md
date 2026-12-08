# Interactive Learning Experience Designer — reference

## Knowledge handoff objects

| Object | Role |
|--------|------|
| `LearningObjective` | Measurable outcomes |
| `TeachingPlan` | Levelled explanation + misconceptions + simplifications |
| `AssessmentPlan` | Items: short_answer / multiple_choice / trace_algorithm / explain |
| `LessonContract` | Section roles including `simulation`, `experiment`, `assessment` |
| `SimulationSpec` | Shared interactive + export state machine |
| `VisualizationSpec` | `bindsToStateKeys` required; `decorativeOnly: false` |

## Interaction model schema

```json
{
  "experienceId": "gravity-force-lab-v1",
  "levelDefault": "beginner",
  "modes": ["guided", "sandbox", "challenge", "assess"],
  "parameters": [
    { "id": "m1", "label": "Mass 1", "unit": "kg", "min": 1e20, "max": 1e31, "default": 1.989e30, "mapsTo": "bodyA.mass" },
    { "id": "m2", "label": "Mass 2", "unit": "kg", "min": 1e20, "max": 1e31, "default": 5.972e24, "mapsTo": "bodyB.mass" },
    { "id": "r", "label": "Distance", "unit": "m", "min": 1e8, "max": 3e11, "default": 1.496e11, "mapsTo": "separation" }
  ],
  "derived": [
    { "id": "F", "formula": "G*m1*m2/(r*r)", "mapsTo": "forceMagnitude" }
  ],
  "vizBindings": ["forceVector", "forceHud", "bodySprites"],
  "predictions": ["force_vs_mass", "force_vs_distance"]
}
```

## Gravity LX fixture

```yaml
title: Gravity force explorer
objectives:
  - Explain how F depends on m1, m2, r using Newton's law
  - Predict qualitative change when one variable changes
journey:
  - id: hook_predict
    role: introduction
  - id: sandbox_force
    role: simulation
  - id: formula_reveal
    role: explanation
  - id: challenge_scale
    role: experiment
  - id: quiz
    role: assessment
challenges:
  - prompt: Double m1 only. Predict F.
    win: F_new ≈ 2 * F_old
  - prompt: Halve r. Predict F.
    win: F_new ≈ 4 * F_old
misconceptions:
  - Force increases as distance increases
  - Only the larger mass pulls
assessment:
  - kind: multiple_choice
    prompt: If r → 2r and masses fixed, F becomes…
    expectedNotes: "1/4"
  - kind: explain
    prompt: Why does halving r quadruple F?
    expectedNotes: "inverse square"
simplified:
  - Point masses; no relativity; G constant
uncertain: []
ui:
  layout: "formula chip + dual mass sliders + distance + live F readout + vector"
  mobile: "stack controls under stage; large hit targets"
```

## Algorithm lab pattern

```text
controls: play|pause|next|prev|reset|speed
state: engine step index + vizFrameAt(t)
challenge: "What is mid after this compare?" (trace_algorithm)
assess: predict Big-O; explain invariant
```

## UI/UX checklist

- [ ] Every control maps to a state key  
- [ ] Live readout units visible  
- [ ] Defaults scientifically safe (r>0, η>0, …)  
- [ ] Undo/reset obvious  
- [ ] Prediction gate before answer reveal  
- [ ] Contrast/readable on 9:16 if embedded in reels lab  
- [ ] 3D exploration only if true_3d path exists  

## Progress / telemetry (suggested events)

`lesson_start`, `param_change`, `prediction_submitted`, `prediction_correct`, `challenge_complete`, `hint_opened`, `assessment_item`, `mastery_reached`

Store aggregates for comprehension — not vanity clicks.

## Gamification map

| Achievement | Condition |
|-------------|-----------|
| First prediction | Submit any prediction |
| Inverse-square insight | Pass distance challenge |
| Consistent thinker | ≥80% quiz on first try |
| Sandbox scientist | N meaningful param sweeps |

## Learner experience report sections

1. Objectives coverage  
2. Cognitive load risks  
3. Misconception confront plan  
4. Accessibility notes  
5. Eng handoff (specs + sim ids)  
6. Fact-check requests for formulas  
7. Success metrics (prediction accuracy, time-to-mastery)

## Handoff order

1. This LX package  
2. Domain simulator implements param bindings  
3. `scientific-accuracy-fact-checker` on formula/guidance  
4. Teacher/UI implements modes  
5. Optional short TikTok export of a recorded sandbox take via video skills

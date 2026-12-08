# Storyboard Architect — reference

## Scene card schema

```yaml
sceneId: S01
narrativePurpose: hook  # hook|context|problem|explanation|example|evidence|emphasis|transition|payoff|cta
startSec: 0
durationSec: 5
aspect: "9:16"
shotType: medium_close_up
composition: centered
productionMode: procedural_3d  # or algorithm board / 2d_composition / 2_5d_layered
motionClass: true_3d           # must match productionMode reality
cameraMovement: dolly_in
objects:
  - sorted cells board
  - target HUD
visualHierarchy: [board, targetBadge, title]
animation: "Establish full sorted array; no discard yet"
vo: "…"
onScreen: ["Binary Search?", "Find faster"]
transitionOut: hard_cut
continuityNotes: "Same array instance as S02+"
visualConcept:
  key: binary_search_establish
  literal: "minimal vertical board, soft fog optional"
```

## Duration budgeting

| Segment | Share of runtime | Notes |
|---------|------------------|-------|
| Hook + context | 10–20% | Topic visible immediately |
| Core demo | 45–65% | Do not under-allocate |
| Name / rule / payoff | 15–25% | After pattern is seen |
| CTA | ≤8% | One ask |

For algorithm sims: hold on compare/swap longer than on idle establishes.

## Pacing & transitions

| Transition | Use |
|------------|-----|
| `hard_cut` | Default beat change |
| `match_cut` | Shared subject geometry across scenes |
| `crossfade` / `dissolve` | Soft time jump; avoid during precise index moves |
| `whip_*` | Energy only between completed ideas |
| `fade_black` | Section boundary in long-form |
| `zoom_through` | Rare; never fake scientific zoom as data change |

Vary `shotType` across a multi-shot piece (`DiversityReport` / `shotTypeVariety` in direction types) without breaking board geography.

## Continuity checklist

- [ ] Demo input array/graph identical unless scene purpose is “new instance”  
- [ ] Highlight colors stable (compare vs pivot vs dim)  
- [ ] lo/mid/hi or axes not mirrored accidentally  
- [ ] Title/caption typography consistent  
- [ ] VO pronouns match on-screen object  
- [ ] `continuityReferences` set when intentional reframe of same subject  
- [ ] Motion labels honest (no Ken Burns as true_3d)

## Binary Search — 8 scenes / 60s / 9:16

Style ask: minimalist 3D → prefer true_3d only if procedural world exists; otherwise **2D cells** + shallow camera and note the substitution.

| # | t (s) | Purpose | Camera | Anim / objects | VO intent |
|---|-------|---------|--------|----------------|-----------|
| 1 | 0–5 | hook | push_in | Full sorted cells + target | Stakes: find without scanning all |
| 2 | 5–10 | context | static | Phone-book metaphor inset or caption | Sorted list matters |
| 3 | 10–16 | problem | pan_right | Linear scan ghost (dim) | Checking one-by-one is slow |
| 4 | 16–24 | explanation | dolly_in | Show mid pointer first time | Jump to the middle |
| 5 | 24–34 | example | static | Compare mid vs target; dim half | Discard half |
| 6 | 34–44 | example | static | New mid; repeat | Another halving |
| 7 | 44–52 | example | push_in | Found / last step | Land on target |
| 8 | 52–60 | payoff+cta | pull_out | Whole path + name + CTA | Binary Search; next tip |

Engine alignment: markers/highlights from Binary Search Algorithm Engine — never invent mid indexes.

## Shot list (automation columns)

`shotId | startSec | durationSec | narrativePurpose | shotType | cameraMovement | composition | productionMode | visualConcept.key | transitionOut | voRef | notes`

Map into `ShotSpec` for `shotRenderer` / pipeline integration. Single-board MathBits: one shot, eight **beat windows** in the timeline JSON instead of eight stock plates.

## Visual hierarchy (9:16)

1. Primary: algorithm/science subject (board, orbit, net)  
2. Secondary: HUD / markers / formula chip  
3. Tertiary: title, CTA  
Keep lower ~15% and side margins clear of critical markers for platform UI chrome.

## Handoff

1. Scriptwriter package → scene cards  
2. Domain animator fills exact frame states per beat  
3. 3d-motion-designer only if `procedural_3d`  
4. algorithm-video-creator / free-produce encodes  
5. review-video contact sheet verifies continuity

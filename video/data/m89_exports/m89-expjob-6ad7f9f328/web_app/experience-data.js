window.__M89_EXPERIENCE_DATA__ = {
  "schemaVersion": "m8.7.v1",
  "experienceId": "m87-exp-d2b37942e8",
  "title": "Merge Sort — Divide & Conquer O(n log n) Execution",
  "description": "Step-by-step Merge Sort walkthrough with real M8.4 comparison trace, subarray merging, and sorted-order verification.",
  "topic": "Merge Sort Algorithm",
  "domain": "algorithms",
  "audienceLevel": "intermediate",
  "templateId": "algorithm_explanation",
  "semanticContext": {
    "schemaVersion": "m7.9_m8.1.v1",
    "sourceEngine": "m7.9_m7.10_canonical",
    "originalTopic": "Merge Sort",
    "normalizedConceptId": "merge_sort",
    "primaryDomain": "computer_science",
    "secondaryDomains": [],
    "educationalObjective": "Explore the core mechanism and concept relationships of Merge Sort.",
    "knowledgeConcepts": [
      "Merge Sort",
      "Mechanism",
      "Relationships"
    ],
    "conceptDependencies": [
      {
        "from": "Merge Sort",
        "to": "Mechanism",
        "relation": "explained_by"
      }
    ],
    "scientificMechanisms": [
      "Structured conceptual representation of Merge Sort"
    ],
    "requiredObjects": [
      "Core Concept",
      "Mechanism Node",
      "Outcome State"
    ],
    "objectRelationships": [
      {
        "from": "Core Concept",
        "to": "Mechanism Node",
        "relationship": "depends_on",
        "mechanism": "Core principle governing Merge Sort"
      },
      {
        "from": "Mechanism Node",
        "to": "Outcome State",
        "relationship": "transitions_to",
        "mechanism": "Observable educational outcome"
      }
    ],
    "accuracyConstraints": [
      "Represent only verified concepts within the stated domain"
    ],
    "excludedConcepts": [],
    "supportingEvidence": [
      "M7.1/M7.9 canonical domain ontology"
    ],
    "semanticConfidence": 0.78,
    "visualizationType": "algorithm"
  },
  "learningObjectives": [
    {
      "objectiveId": "obj-sort-1",
      "statement": "Understand how Merge Sort splits an unsorted array into smaller subproblems.",
      "targetConcepts": [
        "Divide and Conquer",
        "Subarray Split"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Identify the midpoint splitting an 8-element array into two halves."
    },
    {
      "objectiveId": "obj-sort-2",
      "statement": "Trace real element comparisons and stable merging into guaranteed sorted order.",
      "targetConcepts": [
        "Linear Merge",
        "O(n log n) Scaling",
        "Sorted Invariant"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Count comparisons needed to merge two sorted halves of length 4."
    }
  ],
  "scenes": [
    {
      "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
      "order": 1,
      "title": "1. Merge Sort — Divide into Subarrays",
      "purpose": "Split the unsorted 8-element array recursively down to single-element base cases.",
      "learningObjectiveId": "obj-sort-1",
      "conceptsCovered": [
        "Divide and Conquer",
        "Subarray Split"
      ],
      "executionPolicy": "fixed_duration",
      "durationSec": 6,
      "layout": "step_by_step_algorithm",
      "visualComposition": {
        "renderMode": "2d",
        "visualizationType": "algorithm",
        "primaryVisualElement": "Unsorted Array Bars & Recursive Midpoint Split",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "2d",
          "rationale": "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_data_structure_ops",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "startX": 0,
          "goalX": 6,
          "heuristic": "manhattan"
        },
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-nar-1",
          "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
          "order": 1,
          "text": "Merge Sort starts by dividing an unsorted array cleanly in half again and again until every subarray holds a single sorted element.",
          "startSec": 0,
          "endSec": 6,
          "voiceProfile": "Microsoft David Desktop",
          "audioStatus": "provider_ready",
          "providerName": "sapi_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-cue-1",
          "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
          "segmentId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-nar-1",
          "text": "Merge Sort starts by dividing an unsorted",
          "startSec": 0,
          "endSec": 1.907,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-cue-2",
          "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
          "segmentId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-nar-1",
          "text": "array cleanly in half again and again until",
          "startSec": 1.907,
          "endSec": 3.907,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-cue-3",
          "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
          "segmentId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-nar-1",
          "text": "every subarray holds a single sorted element.",
          "startSec": 3.907,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves-int-1",
          "label": "Adjust heuristic",
          "description": "Live M8.6 parameter control bound directly to real model sim_data_structure_ops.",
          "modelId": "sim_data_structure_ops",
          "parameterIds": [
            "heuristic"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": false
        }
      ],
      "entryCondition": "experience_start",
      "exitCondition": "elapsed:6s",
      "transitionIn": "cut",
      "transitionOut": "crossfade",
      "creativeDirection": {
        "objective": "Show Merge Sort, Split Half, and Conquer Sorted Halves.",
        "visualMedium": "algorithm_animation",
        "visualMetaphor": "An array splitting into halves repeatedly until one-element base cases; recursive outlines show the call tree.",
        "camera": "Top-down tracking with rhythmic split cuts; pull-back to the recursion tree.",
        "lightingColor": "Cyan split edges with violet recursion outlines.",
        "transition": "Cut",
        "pacing": "Rhythmic halving, then a clear base-case beat.",
        "rationale": "Makes the divide step and recursive base case concrete before merging.",
        "sceneIndex": 0
      }
    },
    {
      "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
      "order": 2,
      "title": "2. Merging Sorted Halves Step by Step",
      "purpose": "Compare front elements of left and right halves to merge them in O(n) time.",
      "learningObjectiveId": "obj-sort-2",
      "conceptsCovered": [
        "Linear Merge"
      ],
      "executionPolicy": "algorithm_driven",
      "durationSec": 6,
      "layout": "step_by_step_algorithm",
      "visualComposition": {
        "renderMode": "2d",
        "visualizationType": "algorithm",
        "primaryVisualElement": "Live Array Comparison Trace & Active Merge Window",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "2d",
          "rationale": "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_data_structure_ops",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "startX": 0,
          "goalX": 6,
          "heuristic": "manhattan"
        },
        "recommendedSteps": 4,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1",
          "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
          "order": 1,
          "text": "During the merge phase, two pointers compare the smallest remaining elements from the left and right halves, placing the smaller value into the merged output.",
          "startSec": 0,
          "endSec": 6,
          "voiceProfile": "Microsoft David Desktop",
          "audioStatus": "provider_ready",
          "providerName": "sapi_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-cue-1",
          "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
          "segmentId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1",
          "text": "During the merge phase,",
          "startSec": 0,
          "endSec": 1.2,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-cue-2",
          "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
          "segmentId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1",
          "text": "two pointers compare the smallest remaining",
          "startSec": 1.2,
          "endSec": 2.4,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-cue-3",
          "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
          "segmentId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1",
          "text": "elements from the left and right halves,",
          "startSec": 2.4,
          "endSec": 3.6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-cue-4",
          "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
          "segmentId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1",
          "text": "placing the smaller value into the merged",
          "startSec": 3.6,
          "endSec": 4.8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-cue-5",
          "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
          "segmentId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1",
          "text": "output.",
          "startSec": 4.8,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-int-1",
          "label": "Adjust heuristic",
          "description": "Live M8.6 parameter control bound directly to real model sim_data_structure_ops.",
          "modelId": "sim_data_structure_ops",
          "parameterIds": [
            "heuristic"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": false
        }
      ],
      "entryCondition": "after:m87-exp-d2b37942e8-sc-1-ms_divide_halves",
      "exitCondition": "algorithm_steps_completed",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade",
      "creativeDirection": {
        "objective": "Show Merge Two Sorted Runs with a two-pointer compare and stability tie rule.",
        "visualMedium": "algorithm_animation",
        "visualMetaphor": "Two sorted runs advancing front pointers; the smaller value is appended, and a left-run tie marker preserves stability.",
        "camera": "Lateral merge walk with a tight push-in on the tie rule.",
        "lightingColor": "Violet run edges with green stability highlight.",
        "transition": "Crossfade",
        "pacing": "Deliberate merge comparisons, then a clear tie example.",
        "rationale": "Shows the merge mechanism and why taking the left run on ties preserves stability.",
        "sceneIndex": 1
      }
    },
    {
      "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
      "order": 3,
      "title": "3. Guaranteed O(n log n) & Verified Order",
      "purpose": "Complete the top-level merge and verify monotonic order across all elements.",
      "learningObjectiveId": "obj-sort-2",
      "conceptsCovered": [
        "O(n log n) Scaling",
        "Sorted Invariant"
      ],
      "executionPolicy": "user_controlled",
      "durationSec": 6,
      "layout": "comparison_2d_3d",
      "visualComposition": {
        "renderMode": "2d",
        "visualizationType": "algorithm",
        "primaryVisualElement": "Verified Monotonic Sorted Array & Comparison Telemetry",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "2d",
          "rationale": "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_data_structure_ops",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "startX": 0,
          "goalX": 6,
          "heuristic": "manhattan"
        },
        "recommendedSteps": 8,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1",
          "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
          "order": 1,
          "text": "With log n recursion levels and O(n) work per level, Merge Sort guarantees O(n log n) worst-case performance and preserves stable element order.",
          "startSec": 0,
          "endSec": 6,
          "voiceProfile": "Microsoft David Desktop",
          "audioStatus": "provider_ready",
          "providerName": "sapi_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-cue-1",
          "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
          "segmentId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1",
          "text": "With log n recursion levels and O(n) work per",
          "startSec": 0,
          "endSec": 1.2,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-cue-2",
          "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
          "segmentId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1",
          "text": "level,",
          "startSec": 1.2,
          "endSec": 2.4,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-cue-3",
          "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
          "segmentId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1",
          "text": "Merge Sort guarantees O(n log n) worst-case",
          "startSec": 2.4,
          "endSec": 3.6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-cue-4",
          "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
          "segmentId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1",
          "text": "performance and preserves stable element",
          "startSec": 3.6,
          "endSec": 4.8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-cue-5",
          "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
          "segmentId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1",
          "text": "order.",
          "startSec": 4.8,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify-int-1",
          "label": "Adjust startX & goalX",
          "description": "Live M8.6 parameter control bound directly to real model sim_data_structure_ops.",
          "modelId": "sim_data_structure_ops",
          "parameterIds": [
            "startX",
            "goalX",
            "heuristic"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": true
        }
      ],
      "entryCondition": "after:m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
      "exitCondition": "user_interaction_or_manual_advance",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade",
      "creativeDirection": {
        "objective": "Show Complexity O(n log n) and O(n) auxiliary space, and why merge sort is not in-place.",
        "visualMedium": "scientific_simulation",
        "visualMetaphor": "A merge tree with O(log n) levels and O(n) per-level work; an extra output buffer is shown alongside the array.",
        "camera": "Pull-back to the merge tree, then a static complexity/memory card.",
        "lightingColor": "Cyan complexity text with neutral memory-buffer accents.",
        "transition": "Crossfade",
        "pacing": "Calm and conclusive; separate time from space.",
        "rationale": "States the standard complexity and auxiliary-space cost without overgeneralizing.",
        "sceneIndex": 2
      }
    }
  ],
  "timeline": {
    "playbackState": "IDLE",
    "currentSceneIndex": 0,
    "currentSceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
    "currentTimeSec": 0,
    "totalEstimatedDurationSec": 18,
    "playbackSpeed": 1,
    "waitingForUserInteraction": false,
    "sceneTimeRanges": [
      {
        "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
        "sceneIndex": 0,
        "startSec": 0,
        "endSec": 6,
        "executionPolicy": "fixed_duration"
      },
      {
        "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
        "sceneIndex": 1,
        "startSec": 6,
        "endSec": 12,
        "executionPolicy": "algorithm_driven"
      },
      {
        "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
        "sceneIndex": 2,
        "startSec": 12,
        "endSec": 18,
        "executionPolicy": "user_controlled"
      }
    ],
    "lastSyncedAt": "2026-12-14T01:35:28.168Z"
  },
  "audioTracks": [
    {
      "trackId": "track-narration",
      "kind": "narration",
      "label": "Scene Narration",
      "volume": 0.95,
      "muted": false,
      "providerStatus": "ready",
      "note": "Reusing M7.8 audio provider \"sapi_tts\" (Microsoft David Desktop); on-demand synthesis available without fabricating static audio files."
    },
    {
      "trackId": "track-bgm",
      "kind": "background_ambient",
      "label": "Ambient Educational Bed",
      "volume": 0.18,
      "muted": false,
      "providerStatus": "ready",
      "note": "Optional procedural ambient bed via M7.8 FFmpeg."
    },
    {
      "trackId": "track-sfx",
      "kind": "sfx",
      "label": "UI & Step Transition SFX",
      "volume": 0.3,
      "muted": false,
      "providerStatus": "ready",
      "note": "Subtle step feedback cues."
    }
  ],
  "controllerSessions": {
    "m86-ctl-45142b2467": {
      "schemaVersion": "m8.6.v1",
      "sessionId": "m86-ctl-45142b2467",
      "modelId": "sim_data_structure_ops",
      "modelVersion": "1.0.0",
      "displayName": "Data Structure Traversal & Priority Queue Simulation",
      "domain": "computer_science",
      "engineSource": "m82_simulation",
      "executionState": "IDLE",
      "updateMode": "live",
      "activeRevision": 1,
      "lastComputedRevision": 1,
      "staleResultsRejected": 0,
      "speedMultiplier": 1,
      "seed": 42,
      "stepIndex": 0,
      "supportsStepBackward": true,
      "parameters": [
        {
          "id": "startX",
          "displayName": "Start X",
          "description": "Origin column.",
          "dataType": "integer",
          "defaultValue": 0,
          "currentValue": 0,
          "min": 0,
          "max": 6,
          "step": 1,
          "unit": "",
          "validationRules": [
            "type:integer",
            "min:0",
            "max:6"
          ],
          "dependencies": [],
          "modelId": "sim_data_structure_ops",
          "supportsLiveUpdate": true,
          "requiresReset": true,
          "requiresRecompute": true
        },
        {
          "id": "goalX",
          "displayName": "Goal X",
          "description": "Target column.",
          "dataType": "integer",
          "defaultValue": 6,
          "currentValue": 6,
          "min": 0,
          "max": 6,
          "step": 1,
          "unit": "",
          "validationRules": [
            "type:integer",
            "min:0",
            "max:6"
          ],
          "dependencies": [],
          "modelId": "sim_data_structure_ops",
          "supportsLiveUpdate": true,
          "requiresReset": true,
          "requiresRecompute": true
        },
        {
          "id": "heuristic",
          "displayName": "Priority Metric",
          "description": "Key ordering metric.",
          "dataType": "enum",
          "defaultValue": "manhattan",
          "currentValue": "manhattan",
          "unit": "",
          "options": [
            "manhattan",
            "euclidean"
          ],
          "validationRules": [
            "type:enum",
            "enum:manhattan|euclidean"
          ],
          "dependencies": [],
          "modelId": "sim_data_structure_ops",
          "supportsLiveUpdate": true,
          "requiresReset": false,
          "requiresRecompute": true
        }
      ],
      "currentValues": {
        "startX": 0,
        "goalX": 6,
        "heuristic": "manhattan"
      },
      "pendingValues": null,
      "outputs": {
        "searchStatus": "searching",
        "openSetCount": 1,
        "closedSetCount": 0,
        "currentNode": "0:0",
        "pathLength": 0,
        "pathCost": 0
      },
      "visualization": {
        "engine": "m81_synced_scene",
        "sceneId": "m82-astar-0",
        "visualizationType": "data_structure",
        "nodes": [
          {
            "id": "astar-start",
            "kind": "state_node",
            "label": "Start (0,0)",
            "subtitle": "g = 0",
            "x": 40,
            "y": 60,
            "width": 170,
            "height": 80,
            "color": "#10b981",
            "highlighted": true,
            "properties": {
              "startX": 0,
              "startY": 0,
              "concept": "Start point"
            },
            "explanation": "Start point initializes the Open Set with g(start)=0 and f=h(start).",
            "conceptRef": "Start point"
          },
          {
            "id": "astar-open",
            "kind": "data_array",
            "label": "Open Set (1)",
            "subtitle": "0:0",
            "x": 260,
            "y": 60,
            "width": 210,
            "height": 85,
            "color": "#38bdf8",
            "highlighted": true,
            "properties": {
              "openSetCount": 1,
              "heuristic": "manhattan"
            },
            "explanation": "Open Set frontier stores discovered candidate nodes prioritized by lowest f(n) = g(n) + h(n).",
            "conceptRef": "Open set"
          },
          {
            "id": "astar-closed",
            "kind": "state_node",
            "label": "Closed Set (0)",
            "subtitle": "Current: 0:0",
            "x": 520,
            "y": 60,
            "width": 200,
            "height": 85,
            "color": "#6366f1",
            "highlighted": false,
            "properties": {
              "closedSetCount": 0,
              "currentNode": "0:0"
            },
            "explanation": "Closed Set tracks already-expanded nodes whose optimal g-score from Start is finalized.",
            "conceptRef": "Closed set"
          },
          {
            "id": "astar-grid",
            "kind": "state_node",
            "label": "Grid 7×7 · Obstacles (7)",
            "subtitle": "Goal (6,6) · h=manhattan",
            "x": 160,
            "y": 230,
            "width": 310,
            "height": 110,
            "color": "#f59e0b",
            "highlighted": true,
            "properties": {
              "obstacles": "2:0,2:1,2:2,2:3,4:3,4:4,4:5",
              "goalX": 6,
              "goalY": 6,
              "heuristic": "manhattan"
            },
            "explanation": "Grid cells hold walkable space and Obstacles; A* evaluates 4-neighbors around blocked walls.",
            "conceptRef": "Grid"
          },
          {
            "id": "astar-path",
            "kind": "metric_gauge",
            "label": "Searching… (step 0)",
            "subtitle": "—",
            "x": 540,
            "y": 230,
            "width": 320,
            "height": 110,
            "color": "#8b5cf6",
            "highlighted": false,
            "properties": {
              "searchStatus": "searching",
              "pathLength": 0,
              "pathCost": 0
            },
            "explanation": "Path reconstruction backtracks parent pointers from Goal point back to Start point.",
            "conceptRef": "Path reconstruction"
          }
        ],
        "edges": [
          {
            "id": "astar-r1",
            "fromObjectId": "astar-start",
            "toObjectId": "astar-open",
            "relationshipKind": "transitions_to",
            "label": "Seed Open Set",
            "mechanism": "Start point initializes Open Set with g=0 and admissible Heuristic f=h(start).",
            "active": true
          },
          {
            "id": "astar-r2",
            "fromObjectId": "astar-open",
            "toObjectId": "astar-closed",
            "relationshipKind": "compares",
            "label": "Pop min f(n)=g+h",
            "mechanism": "Expands lowest f-score node from Open Set into Closed Set avoiding Obstacles.",
            "active": true
          },
          {
            "id": "astar-r3",
            "fromObjectId": "astar-closed",
            "toObjectId": "astar-path",
            "relationshipKind": "outputs",
            "label": "Reconstruct Path",
            "mechanism": "Parent links from Goal point to Start point yield optimal obstacle-free path.",
            "active": false
          },
          {
            "id": "astar-r4",
            "fromObjectId": "astar-grid",
            "toObjectId": "astar-open",
            "relationshipKind": "feeds_input",
            "label": "Relax Neighbors",
            "mechanism": "Walkable Grid neighbors outside Obstacles update g(n), h(n), and f(n).",
            "active": true
          }
        ],
        "activeConceptIds": [
          "data_structure_traversal_priority_queue_simulation"
        ],
        "metrics": {
          "searchStatus": "searching",
          "openSetCount": 1,
          "closedSetCount": 0,
          "currentNode": "0:0",
          "pathLength": 0,
          "pathCost": 0
        }
      },
      "assumptions": [
        "Deterministic M8.2 simulation engine (a_star_pathfinding)."
      ],
      "limitations": [
        "Bounded to HARD_MAX_STEPS = 500 per run for responsive UI execution."
      ],
      "validationErrors": [],
      "lastComputeDurationMs": 3.811,
      "canUndo": false,
      "canRedo": false,
      "timeline": [
        {
          "eventId": "m86-ev-1",
          "sequence": 1,
          "timestamp": "2026-12-14T01:35:28.166Z",
          "revisionId": 1,
          "type": "INITIAL_STATE",
          "executionState": "IDLE",
          "summary": "Initialized Data Structure Traversal & Priority Queue Simulation (rev 1).",
          "details": {
            "seed": 42
          }
        }
      ],
      "snapshots": [],
      "createdAt": "2026-12-14T01:35:28.161Z",
      "updatedAt": "2026-12-14T01:35:28.166Z"
    }
  },
  "activeControllerSessionId": "m86-ctl-45142b2467",
  "parameterBindings": [
    {
      "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
      "modelId": "sim_data_structure_ops",
      "parameterIds": [
        "heuristic"
      ],
      "controllerSessionId": "m86-ctl-45142b2467"
    },
    {
      "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
      "modelId": "sim_data_structure_ops",
      "parameterIds": [
        "heuristic"
      ],
      "controllerSessionId": "m86-ctl-45142b2467"
    },
    {
      "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
      "modelId": "sim_data_structure_ops",
      "parameterIds": [
        "startX",
        "goalX",
        "heuristic"
      ],
      "controllerSessionId": "m86-ctl-45142b2467"
    }
  ],
  "orchestrationSkillsUsed": [
    "supreme-ai-orchestrator",
    "algorithm-researcher",
    "scientific-accuracy-fact-checker",
    "educational-scriptwriter",
    "storyboard-architect",
    "algorithm-animator",
    "audio-narration-engineer",
    "interactive-learning-experience-designer",
    "universal-qa-engineer"
  ],
  "failures": [],
  "validation": {
    "valid": true,
    "checkedAt": "2026-12-14T01:35:28.171Z",
    "issues": [],
    "traceability": [
      {
        "topic": "Merge Sort",
        "concept": "Divide and Conquer",
        "objectiveId": "obj-sort-1",
        "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
        "modelId": "sim_data_structure_ops",
        "visualElement": "Unsorted Array Bars & Recursive Midpoint Split",
        "narrationSegmentIds": [
          "m87-exp-d2b37942e8-sc-1-ms_divide_halves-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Merge Sort",
        "concept": "Subarray Split",
        "objectiveId": "obj-sort-1",
        "sceneId": "m87-exp-d2b37942e8-sc-1-ms_divide_halves",
        "modelId": "sim_data_structure_ops",
        "visualElement": "Unsorted Array Bars & Recursive Midpoint Split",
        "narrationSegmentIds": [
          "m87-exp-d2b37942e8-sc-1-ms_divide_halves-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Merge Sort",
        "concept": "Linear Merge",
        "objectiveId": "obj-sort-2",
        "sceneId": "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays",
        "modelId": "sim_data_structure_ops",
        "visualElement": "Live Array Comparison Trace & Active Merge Window",
        "narrationSegmentIds": [
          "m87-exp-d2b37942e8-sc-2-ms_sort_subarrays-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Merge Sort",
        "concept": "O(n log n) Scaling",
        "objectiveId": "obj-sort-2",
        "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
        "modelId": "sim_data_structure_ops",
        "visualElement": "Verified Monotonic Sorted Array & Comparison Telemetry",
        "narrationSegmentIds": [
          "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Merge Sort",
        "concept": "Sorted Invariant",
        "objectiveId": "obj-sort-2",
        "sceneId": "m87-exp-d2b37942e8-sc-3-ms_merge_verify",
        "modelId": "sim_data_structure_ops",
        "visualElement": "Verified Monotonic Sorted Array & Comparison Telemetry",
        "narrationSegmentIds": [
          "m87-exp-d2b37942e8-sc-3-ms_merge_verify-nar-1"
        ],
        "validationStatus": "verified"
      }
    ],
    "conceptCoverageRatio": 1,
    "subtitleChecks": {
      "totalCues": 13,
      "overlappingCues": 0,
      "overflowingCues": 0,
      "missingFinalNarrationScenes": []
    },
    "masteryHonestyNotice": "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY"
  },
  "createdAt": "2026-12-14T01:35:28.168Z",
  "updatedAt": "2026-12-14T01:35:28.170Z",
  "creativeDirection": {
    "schemaVersion": "p1.creative.v1",
    "originalTopic": "Merge Sort Algorithm",
    "creativeApproach": "Merge-split orchestra: recursive array halving, a two-pointer merge walk, and a stability/complexity certificate. Clean 2D data animation with one recurring merge-run visual.",
    "visualIdentity": {
      "palette": [
        "#0b1220",
        "#38bdf8",
        "#a78bfa",
        "#34d399",
        "#f8fafc"
      ],
      "typography": "Geometric sans for labels + mono for recurrence and complexity",
      "motif": "Split halves, two merge pointers, and a stability stamp"
    },
    "medium": "2D data animation with recursive split/merge storyboard",
    "cameraMovement": "Top-down array tracking, rhythmic split cuts, then a lateral merge walk; slow push-in on the stability rule.",
    "lighting": "Crisp studio light; cyan split pointers, violet merge runs, green stability accent, neutral complexity label.",
    "colorGrade": "Deep navy base with cyan/violet/green semantic roles; no generic stock market imagery.",
    "transitions": "Cut on split; crossfade on merge; hold on final complexity/stability card.",
    "pacing": "Recursive split rhythm, clear merge beat, then a deliberate complexity/stability conclusion.",
    "sceneDirections": [
      {
        "objective": "Show Merge Sort, Split Half, and Conquer Sorted Halves.",
        "visualMedium": "algorithm_animation",
        "visualMetaphor": "An array splitting into halves repeatedly until one-element base cases; recursive outlines show the call tree.",
        "camera": "Top-down tracking with rhythmic split cuts; pull-back to the recursion tree.",
        "lightingColor": "Cyan split edges with violet recursion outlines.",
        "transition": "Cut",
        "pacing": "Rhythmic halving, then a clear base-case beat.",
        "rationale": "Makes the divide step and recursive base case concrete before merging.",
        "sceneIndex": 0
      },
      {
        "objective": "Show Merge Two Sorted Runs with a two-pointer compare and stability tie rule.",
        "visualMedium": "algorithm_animation",
        "visualMetaphor": "Two sorted runs advancing front pointers; the smaller value is appended, and a left-run tie marker preserves stability.",
        "camera": "Lateral merge walk with a tight push-in on the tie rule.",
        "lightingColor": "Violet run edges with green stability highlight.",
        "transition": "Crossfade",
        "pacing": "Deliberate merge comparisons, then a clear tie example.",
        "rationale": "Shows the merge mechanism and why taking the left run on ties preserves stability.",
        "sceneIndex": 1
      },
      {
        "objective": "Show Complexity O(n log n) and O(n) auxiliary space, and why merge sort is not in-place.",
        "visualMedium": "scientific_simulation",
        "visualMetaphor": "A merge tree with O(log n) levels and O(n) per-level work; an extra output buffer is shown alongside the array.",
        "camera": "Pull-back to the merge tree, then a static complexity/memory card.",
        "lightingColor": "Cyan complexity text with neutral memory-buffer accents.",
        "transition": "Crossfade",
        "pacing": "Calm and conclusive; separate time from space.",
        "rationale": "States the standard complexity and auxiliary-space cost without overgeneralizing.",
        "sceneIndex": 2
      }
    ],
    "visualMetaphors": [
      "recursive split tree",
      "two-pointer merge",
      "stability stamp",
      "complexity/memory card"
    ],
    "accuracyNotes": [
      "State O(n log n) time and O(n) auxiliary space under the standard model.",
      "Do not claim merge sort is in-place.",
      "Explain stability as taking the left run on equal keys, not a universal property of all merges.",
      "Keep the topic in algorithms/merge sort; exclude Bitcoin, neural networks, and quantum entanglement."
    ],
    "confidence": 0.96,
    "rationaleSummary": "The direction separates divide, merge, and complexity/stability claims while keeping the animation grounded in the actual algorithm."
  }
};

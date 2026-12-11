window.__M89_EXPERIENCE_DATA__ = {
  "schemaVersion": "m8.7.v1",
  "experienceId": "m87-exp-6130daae7a",
  "title": "Bayes Theorem — Base Rate Fallacy & Posterior Updating",
  "description": "Interactive 3-scene probability lesson covering base-rate priors, Bayes posterior formula, and real-world Bayesian inference.",
  "topic": "Bayes Theorem",
  "domain": "mathematics",
  "audienceLevel": "intermediate",
  "templateId": "mathematics_lesson",
  "semanticContext": {
    "schemaVersion": "m7.9_m8.1.v1",
    "sourceEngine": "m7.9_m7.10_canonical",
    "originalTopic": "Bayes Theorem",
    "normalizedConceptId": "bayes_theorem",
    "primaryDomain": "general_science",
    "secondaryDomains": [],
    "educationalObjective": "Explore the core mechanism and concept relationships of Bayes Theorem.",
    "knowledgeConcepts": [
      "Bayes Theorem",
      "Mechanism",
      "Relationships"
    ],
    "conceptDependencies": [
      {
        "from": "Bayes Theorem",
        "to": "Mechanism",
        "relation": "explained_by"
      }
    ],
    "scientificMechanisms": [
      "Structured conceptual representation of Bayes Theorem"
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
        "mechanism": "Core principle governing Bayes Theorem"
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
    "visualizationType": "abstract_conceptual"
  },
  "learningObjectives": [
    {
      "objectiveId": "obj-bayes-1",
      "statement": "Explain why a low base rate P(A) causes false positives to dominate even for a 99% accurate test.",
      "targetConcepts": [
        "Base Rate Fallacy & Prior P(A)"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Compare true positives against false positives when prevalence is 1%."
    },
    {
      "objectiveId": "obj-bayes-2",
      "statement": "Compute posterior probability P(A|B) = P(B|A)·P(A) / P(B) by combining prior belief with new evidence.",
      "targetConcepts": [
        "Bayes Posterior Update P(A|B) = P(B|A)·P(A) / P(B)"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Verify how normalizing by total evidence P(B) updates the posterior."
    },
    {
      "objectiveId": "obj-bayes-3",
      "statement": "Apply sequential Bayesian updating to spam filtering, medical diagnostics, and autonomous AI systems.",
      "targetConcepts": [
        "Real-World Bayesian Inference (AI, Spam, Medicine)"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Observe how repeated independent evidence sharpens posterior confidence."
    }
  ],
  "scenes": [
    {
      "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
      "order": 1,
      "title": "1. Base Rate Fallacy & Prior Probability P(A)",
      "purpose": "Demonstrate how a 1% base rate makes a 99% accurate positive test only ~16.7% likely to be true.",
      "learningObjectiveId": "obj-bayes-1",
      "conceptsCovered": [
        "Base Rate Fallacy & Prior P(A)"
      ],
      "executionPolicy": "fixed_duration",
      "durationSec": 6,
      "layout": "split_screen_explanation",
      "visualComposition": {
        "renderMode": "2d",
        "visualizationType": "abstract_conceptual",
        "primaryVisualElement": "Base Rate Contingency Matrix & False-Positive Trap Breakdown",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "2d",
          "rationale": "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_probability_sampling",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "mutationRate": 0.05,
          "seed": 42
        },
        "recommendedSteps": 2,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-nar-1",
          "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
          "order": 1,
          "text": "If a 99 percent accurate test comes back positive, is your chance of having the disease 99 percent? No — when the base rate is 1 percent, false positives outnumber true positives.",
          "startSec": 0,
          "endSec": 6,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-cue-1",
          "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
          "segmentId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-nar-1",
          "text": "If a 99 percent accurate test comes back\npositive,",
          "startSec": 0,
          "endSec": 1.695,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-cue-2",
          "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
          "segmentId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-nar-1",
          "text": "is your chance of having the disease 99\npercent?",
          "startSec": 1.695,
          "endSec": 3.322,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-cue-3",
          "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
          "segmentId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-nar-1",
          "text": "No — when the base rate is 1 percent, false\npositives outnumber true positives.",
          "startSec": 3.322,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap-int-1",
          "label": "Adjust mutationRate & seed",
          "description": "Live M8.6 parameter control bound directly to real model sim_probability_sampling.",
          "modelId": "sim_probability_sampling",
          "parameterIds": [
            "mutationRate",
            "seed"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": false
        }
      ],
      "entryCondition": "experience_start",
      "exitCondition": "elapsed:6s",
      "transitionIn": "cut",
      "transitionOut": "crossfade"
    },
    {
      "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
      "order": 2,
      "title": "2. Bayes Formula: P(A|B) = P(B|A)·P(A) / P(B)",
      "purpose": "Combine prior P(A) with likelihood P(B|A) normalized by marginal evidence P(B).",
      "learningObjectiveId": "obj-bayes-2",
      "conceptsCovered": [
        "Bayes Posterior Update P(A|B) = P(B|A)·P(A) / P(B)"
      ],
      "executionPolicy": "simulation_driven",
      "durationSec": 6,
      "layout": "simulation_with_parameter_panel",
      "visualComposition": {
        "renderMode": "2d",
        "visualizationType": "abstract_conceptual",
        "primaryVisualElement": "Interactive Prior-to-Posterior Bayesian Update Readout",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "2d",
          "rationale": "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_probability_sampling",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "mutationRate": 0.15,
          "seed": 42
        },
        "recommendedSteps": 4,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-nar-1",
          "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
          "order": 1,
          "text": "Bayes Theorem multiplies the prior probability. P of A by the likelihood. P of B given A, then divides by total evidence. P of B to produce an exact posterior.",
          "startSec": 0,
          "endSec": 6,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-cue-1",
          "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
          "segmentId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-nar-1",
          "text": "Bayes Theorem multiplies the prior\nprobability.",
          "startSec": 0,
          "endSec": 1.796,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-cue-2",
          "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
          "segmentId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-nar-1",
          "text": "P of A by the likelihood. P of B given A,",
          "startSec": 1.796,
          "endSec": 3.363,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-cue-3",
          "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
          "segmentId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-nar-1",
          "text": "then divides by total evidence. P of B to\nproduce an exact posterior.",
          "startSec": 3.363,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-6130daae7a-sc-2-bayes_formula_update-int-1",
          "label": "Adjust mutationRate & seed",
          "description": "Live M8.6 parameter control bound directly to real model sim_probability_sampling.",
          "modelId": "sim_probability_sampling",
          "parameterIds": [
            "mutationRate",
            "seed"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": false
        }
      ],
      "entryCondition": "after:m87-exp-6130daae7a-sc-1-bayes_prior_trap",
      "exitCondition": "simulation_converged_or_duration_elapsed",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade"
    },
    {
      "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
      "order": 3,
      "title": "3. Bayesian Updating in AI, Spam Filters & Medicine",
      "purpose": "Show how sequential evidence updates beliefs in real-world probabilistic systems.",
      "learningObjectiveId": "obj-bayes-3",
      "conceptsCovered": [
        "Real-World Bayesian Inference (AI, Spam, Medicine)"
      ],
      "executionPolicy": "user_controlled",
      "durationSec": 6,
      "layout": "simulation_with_parameter_panel",
      "visualComposition": {
        "renderMode": "2d",
        "visualizationType": "abstract_conceptual",
        "primaryVisualElement": "Sequential Evidence Belief Convergence Plot",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "2d",
          "rationale": "2D diagram prioritizes conceptual clarity and zero depth distortion for abstract/computational topics.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_probability_sampling",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "mutationRate": 0.25,
          "seed": 108
        },
        "recommendedSteps": 6,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1",
          "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
          "order": 1,
          "text": "From email spam filters and clinical diagnostics to self-driving perception and modern AI, Bayesian inference continuously updates probabilities as new evidence arrives.",
          "startSec": 0,
          "endSec": 6,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-6130daae7a-sc-3-bayes_real_world-cue-1",
          "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
          "segmentId": "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1",
          "text": "From email spam filters and clinical",
          "startSec": 0,
          "endSec": 1.2,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-3-bayes_real_world-cue-2",
          "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
          "segmentId": "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1",
          "text": "diagnostics to self-driving perception and",
          "startSec": 1.2,
          "endSec": 2.4,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-3-bayes_real_world-cue-3",
          "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
          "segmentId": "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1",
          "text": "modern AI,",
          "startSec": 2.4,
          "endSec": 3.6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-3-bayes_real_world-cue-4",
          "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
          "segmentId": "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1",
          "text": "Bayesian inference continuously updates",
          "startSec": 3.6,
          "endSec": 4.8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-6130daae7a-sc-3-bayes_real_world-cue-5",
          "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
          "segmentId": "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1",
          "text": "probabilities as new evidence arrives.",
          "startSec": 4.8,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-6130daae7a-sc-3-bayes_real_world-int-1",
          "label": "Adjust mutationRate & seed",
          "description": "Live M8.6 parameter control bound directly to real model sim_probability_sampling.",
          "modelId": "sim_probability_sampling",
          "parameterIds": [
            "mutationRate",
            "seed"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": true
        }
      ],
      "entryCondition": "after:m87-exp-6130daae7a-sc-2-bayes_formula_update",
      "exitCondition": "user_interaction_or_manual_advance",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade"
    }
  ],
  "timeline": {
    "playbackState": "IDLE",
    "currentSceneIndex": 0,
    "currentSceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
    "currentTimeSec": 0,
    "totalEstimatedDurationSec": 18,
    "playbackSpeed": 1,
    "waitingForUserInteraction": false,
    "sceneTimeRanges": [
      {
        "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
        "sceneIndex": 0,
        "startSec": 0,
        "endSec": 6,
        "executionPolicy": "fixed_duration"
      },
      {
        "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
        "sceneIndex": 1,
        "startSec": 6,
        "endSec": 12,
        "executionPolicy": "simulation_driven"
      },
      {
        "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
        "sceneIndex": 2,
        "startSec": 12,
        "endSec": 18,
        "executionPolicy": "user_controlled"
      }
    ],
    "lastSyncedAt": "2026-12-11T22:14:28.018Z"
  },
  "audioTracks": [
    {
      "trackId": "track-narration",
      "kind": "narration",
      "label": "Scene Narration",
      "volume": 0.95,
      "muted": false,
      "providerStatus": "ready",
      "note": "Reusing M7.8 audio provider \"edge_tts\" (en-US-JennyNeural); on-demand synthesis available without fabricating static audio files."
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
    "m86-ctl-5dde1b3b3f": {
      "schemaVersion": "m8.6.v1",
      "sessionId": "m86-ctl-5dde1b3b3f",
      "modelId": "sim_probability_sampling",
      "modelVersion": "1.0.0",
      "displayName": "Stochastic Seeded Evolutionary Sampling Simulation",
      "domain": "probability_statistics",
      "engineSource": "m82_simulation",
      "executionState": "RUNNING",
      "updateMode": "live",
      "activeRevision": 1,
      "lastComputedRevision": 1,
      "staleResultsRejected": 0,
      "speedMultiplier": 1,
      "seed": 42,
      "stepIndex": 2,
      "supportsStepBackward": true,
      "parameters": [
        {
          "id": "mutationRate",
          "displayName": "Bit-Flip Probability p",
          "description": "Bernoulli flip probability per bit.",
          "dataType": "number",
          "defaultValue": 0.2,
          "currentValue": 0.05,
          "min": 0,
          "max": 0.5,
          "step": 0.05,
          "unit": "prob",
          "validationRules": [
            "type:number",
            "min:0",
            "max:0.5"
          ],
          "dependencies": [
            "populationSize",
            "seed"
          ],
          "modelId": "sim_probability_sampling",
          "supportsLiveUpdate": true,
          "requiresReset": false,
          "requiresRecompute": true
        },
        {
          "id": "seed",
          "displayName": "Random Seed",
          "description": "Deterministic PRNG seed.",
          "dataType": "integer",
          "defaultValue": 42,
          "currentValue": 42,
          "min": 1,
          "max": 99999,
          "step": 1,
          "unit": "",
          "validationRules": [
            "type:integer",
            "min:1",
            "max:99999"
          ],
          "dependencies": [],
          "modelId": "sim_probability_sampling",
          "supportsLiveUpdate": true,
          "requiresReset": true,
          "requiresRecompute": true
        }
      ],
      "currentValues": {
        "mutationRate": 0.05,
        "seed": 42
      },
      "pendingValues": null,
      "outputs": {
        "generation": 2,
        "bestFitness": 83.3,
        "averageFitness": 75,
        "bestBits": "111101",
        "mutationsApplied": 0
      },
      "visualization": {
        "engine": "m81_synced_scene",
        "sceneId": "scene-genetic-algo-g2-m0.05",
        "visualizationType": "algorithm",
        "nodes": [
          {
            "id": "ga_population",
            "kind": "population",
            "label": "Population (Gen 2)",
            "subtitle": "6 chromosomes · Target 101101",
            "x": 40,
            "y": 65,
            "width": 240,
            "height": 120,
            "color": "#1d4ed8",
            "properties": {
              "generation": 2,
              "size": 6,
              "bestFitness": 83.3,
              "avgFitness": 69.5
            },
            "explanation": "Current candidate population at generation 2. Best fitness = 83.3%, mean fitness = 69.5%.",
            "conceptRef": "Population"
          },
          {
            "id": "ga_fitness",
            "kind": "metric_panel",
            "label": "Fitness Evaluator",
            "subtitle": "Best: 83.3% · Avg: 69.5%",
            "x": 330,
            "y": 65,
            "width": 215,
            "height": 120,
            "color": "#0f766e",
            "highlighted": true,
            "properties": {
              "bestFitness": 83.3,
              "averageFitness": 69.5,
              "targetBits": "101101"
            },
            "explanation": "Scores every chromosome by bit-match accuracy against target chromosome 101101.",
            "conceptRef": "Fitness"
          },
          {
            "id": "ga_selection",
            "kind": "operator_node",
            "label": "Selection (Parents)",
            "subtitle": "001100 & 001100",
            "x": 595,
            "y": 65,
            "width": 210,
            "height": 120,
            "color": "#6d28d9",
            "properties": {
              "parent1": "001100",
              "parent1Fitness": 66.7,
              "parent2": "001100",
              "parent2Fitness": 66.7
            },
            "explanation": "Selects top-fitness individuals as parents to pass strong genes to the next generation.",
            "conceptRef": "Selection"
          },
          {
            "id": "ga_crossover",
            "kind": "operator_node",
            "label": "Crossover (cut @ 3)",
            "subtitle": "Offspring: 001100 / 001100",
            "x": 330,
            "y": 235,
            "width": 230,
            "height": 115,
            "color": "#b45309",
            "properties": {
              "crossoverPoint": 3,
              "offspring1": "001100",
              "offspring2": "001100"
            },
            "explanation": "Single-point crossover at bit 3 recombines genetic material from both selected parents.",
            "conceptRef": "Crossover"
          },
          {
            "id": "ga_mutation",
            "kind": "operator_node",
            "label": "Mutation (rate 5%)",
            "subtitle": "Controlled bit-flip diversity",
            "x": 610,
            "y": 235,
            "width": 225,
            "height": 115,
            "color": "#be123c",
            "properties": {
              "mutationRate": 0.05
            },
            "explanation": "Randomly flips bits with low probability to maintain genetic diversity and avoid premature convergence.",
            "conceptRef": "Mutation"
          },
          {
            "id": "ga_elite",
            "kind": "individual",
            "label": "Best Individual: 001100",
            "subtitle": "Fitness = 66.7%",
            "x": 40,
            "y": 235,
            "width": 240,
            "height": 115,
            "color": "#15803d",
            "highlighted": true,
            "properties": {
              "bits": "001100",
              "fitness": 66.7,
              "generation": 2
            },
            "explanation": "Highest-fitness individual currently in the population, preserved by elitism.",
            "conceptRef": "Population"
          }
        ],
        "edges": [
          {
            "id": "rel_pop_fit",
            "fromObjectId": "ga_population",
            "toObjectId": "ga_fitness",
            "relationshipKind": "evaluates_fitness",
            "label": "score()",
            "mechanism": "Evaluates numeric fitness of every individual in the population.",
            "active": true
          },
          {
            "id": "rel_fit_sel",
            "fromObjectId": "ga_fitness",
            "toObjectId": "ga_selection",
            "relationshipKind": "selects_parent",
            "label": "top-2",
            "mechanism": "Selection chooses higher-fitness parents.",
            "active": true
          },
          {
            "id": "rel_sel_cross",
            "fromObjectId": "ga_selection",
            "toObjectId": "ga_crossover",
            "relationshipKind": "recombines_offspring",
            "label": "split@3",
            "mechanism": "Recombines selected parents into offspring chromosomes.",
            "active": true
          },
          {
            "id": "rel_cross_mut",
            "fromObjectId": "ga_crossover",
            "toObjectId": "ga_mutation",
            "relationshipKind": "mutates_gene",
            "label": "p=0.05",
            "mechanism": "Applies bit-flip mutation to offspring.",
            "active": true
          },
          {
            "id": "rel_mut_elite",
            "fromObjectId": "ga_mutation",
            "toObjectId": "ga_elite",
            "relationshipKind": "belongs_to_population",
            "label": "next gen",
            "mechanism": "Evolved offspring + elites form the next generation.",
            "active": true
          }
        ],
        "activeConceptIds": [
          "genetic_algorithm"
        ],
        "metrics": {
          "generation": 2,
          "bestFitness": 83.3,
          "averageFitness": 75,
          "bestBits": "111101",
          "mutationsApplied": 0
        }
      },
      "assumptions": [
        "Deterministic M8.2 simulation engine (genetic_algorithm)."
      ],
      "limitations": [
        "Bounded to HARD_MAX_STEPS = 500 per run for responsive UI execution."
      ],
      "validationErrors": [],
      "lastComputeDurationMs": 3.142,
      "canUndo": false,
      "canRedo": false,
      "timeline": [
        {
          "eventId": "m86-ev-1",
          "sequence": 1,
          "timestamp": "2026-12-11T22:14:28.012Z",
          "revisionId": 1,
          "type": "INITIAL_STATE",
          "executionState": "IDLE",
          "summary": "Initialized Stochastic Seeded Evolutionary Sampling Simulation (rev 1).",
          "details": {
            "seed": 42
          }
        },
        {
          "eventId": "m86-ev-2",
          "sequence": 2,
          "timestamp": "2026-12-11T22:14:28.016Z",
          "revisionId": 1,
          "type": "EXECUTION_STARTED",
          "executionState": "RUNNING",
          "summary": "Executed 2 step(s) on Stochastic Seeded Evolutionary Sampling Simulation."
        }
      ],
      "snapshots": [],
      "createdAt": "2026-12-11T22:14:28.009Z",
      "updatedAt": "2026-12-11T22:14:28.016Z"
    }
  },
  "activeControllerSessionId": "m86-ctl-5dde1b3b3f",
  "parameterBindings": [
    {
      "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
      "modelId": "sim_probability_sampling",
      "parameterIds": [
        "mutationRate",
        "seed"
      ],
      "controllerSessionId": "m86-ctl-5dde1b3b3f"
    },
    {
      "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
      "modelId": "sim_probability_sampling",
      "parameterIds": [
        "mutationRate",
        "seed"
      ],
      "controllerSessionId": "m86-ctl-5dde1b3b3f"
    },
    {
      "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
      "modelId": "sim_probability_sampling",
      "parameterIds": [
        "mutationRate",
        "seed"
      ],
      "controllerSessionId": "m86-ctl-5dde1b3b3f"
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
    "checkedAt": "2026-12-11T22:14:28.018Z",
    "issues": [],
    "traceability": [
      {
        "topic": "Bayes Theorem",
        "concept": "Base Rate Fallacy & Prior P(A)",
        "objectiveId": "obj-bayes-1",
        "sceneId": "m87-exp-6130daae7a-sc-1-bayes_prior_trap",
        "modelId": "sim_probability_sampling",
        "visualElement": "Base Rate Contingency Matrix & False-Positive Trap Breakdown",
        "narrationSegmentIds": [
          "m87-exp-6130daae7a-sc-1-bayes_prior_trap-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bayes Theorem",
        "concept": "Bayes Posterior Update P(A|B) = P(B|A)·P(A) / P(B)",
        "objectiveId": "obj-bayes-2",
        "sceneId": "m87-exp-6130daae7a-sc-2-bayes_formula_update",
        "modelId": "sim_probability_sampling",
        "visualElement": "Interactive Prior-to-Posterior Bayesian Update Readout",
        "narrationSegmentIds": [
          "m87-exp-6130daae7a-sc-2-bayes_formula_update-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bayes Theorem",
        "concept": "Real-World Bayesian Inference (AI, Spam, Medicine)",
        "objectiveId": "obj-bayes-3",
        "sceneId": "m87-exp-6130daae7a-sc-3-bayes_real_world",
        "modelId": "sim_probability_sampling",
        "visualElement": "Sequential Evidence Belief Convergence Plot",
        "narrationSegmentIds": [
          "m87-exp-6130daae7a-sc-3-bayes_real_world-nar-1"
        ],
        "validationStatus": "verified"
      }
    ],
    "conceptCoverageRatio": 1,
    "subtitleChecks": {
      "totalCues": 11,
      "overlappingCues": 0,
      "overflowingCues": 0,
      "missingFinalNarrationScenes": []
    },
    "masteryHonestyNotice": "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY"
  },
  "createdAt": "2026-12-11T22:14:28.018Z",
  "updatedAt": "2026-12-11T22:14:28.018Z"
};

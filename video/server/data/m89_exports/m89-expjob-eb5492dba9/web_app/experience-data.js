window.__M89_EXPERIENCE_DATA__ = {
  "schemaVersion": "m8.7.v1",
  "experienceId": "m87-exp-14c8b2a3f7",
  "title": "Bitcoin Proof of Work — Real SHA-256 Mining & Verification",
  "description": "Multi-modal cryptographic walkthrough linking block headers, nonce iteration, real SHA-256 hashing, target difficulty, rejection, and fast verification.",
  "topic": "Bitcoin Proof of Work",
  "domain": "cryptography",
  "audienceLevel": "intermediate",
  "templateId": "algorithm_explanation",
  "semanticContext": {
    "schemaVersion": "m7.9_m8.1.v1",
    "sourceEngine": "m7.9_m7.10_canonical",
    "originalTopic": "Bitcoin Proof of Work",
    "normalizedConceptId": "bitcoin_proof_of_work",
    "primaryDomain": "cryptography_blockchain",
    "secondaryDomains": [
      "distributed_systems",
      "computer_science"
    ],
    "educationalObjective": "Understand how Bitcoin uses double SHA-256 hashing, Nonce iteration, Difficulty Target comparison, Block Header linking, and Proof of Work to validate and chain blocks.",
    "knowledgeConcepts": [
      "SHA-256",
      "Nonce",
      "Proof of Work",
      "Difficulty Target",
      "Block Header",
      "Blockchain",
      "Block Validation"
    ],
    "conceptDependencies": [
      {
        "from": "Block Header",
        "to": "SHA-256",
        "relation": "hashed_by"
      },
      {
        "from": "Nonce",
        "to": "Block Header",
        "relation": "iterated_inside"
      },
      {
        "from": "SHA-256",
        "to": "Difficulty Target",
        "relation": "compared_against"
      },
      {
        "from": "Difficulty Target",
        "to": "Block Validation",
        "relation": "determines_acceptance"
      },
      {
        "from": "Block Validation",
        "to": "Blockchain",
        "relation": "appends_to"
      }
    ],
    "scientificMechanisms": [
      "Double SHA-256 cryptographic hash function exhibits avalanche sensitivity to 1-bit changes",
      "Miners vary Nonce in the Block Header until SHA256(SHA256(header)) < Difficulty Target",
      "Each block embeds the previous block hash, forming an immutable tamper-evident Blockchain"
    ],
    "requiredObjects": [
      "Previous Block",
      "Block Header",
      "Nonce",
      "SHA-256 Hasher",
      "Hash Output",
      "Difficulty Target",
      "Block Validation Gate"
    ],
    "objectRelationships": [
      {
        "from": "Block Header",
        "to": "Previous Block",
        "relationship": "references_previous_hash",
        "mechanism": "Links current block cryptographically to previous block hash"
      },
      {
        "from": "Nonce",
        "to": "Block Header",
        "relationship": "modifies_nonce",
        "mechanism": "Each hashing attempt increments or changes Nonce"
      },
      {
        "from": "Block Header",
        "to": "SHA-256 Hasher",
        "relationship": "feeds_header_input",
        "mechanism": "Serialized header fields enter double SHA-256"
      },
      {
        "from": "SHA-256 Hasher",
        "to": "Hash Output",
        "relationship": "computes_double_sha256",
        "mechanism": "Produces 256-bit deterministic hexadecimal digest"
      },
      {
        "from": "Hash Output",
        "to": "Difficulty Target",
        "relationship": "compares_against_target",
        "mechanism": "Valid only when numeric hash is below difficulty target (leading zeros)"
      },
      {
        "from": "Difficulty Target",
        "to": "Block Validation Gate",
        "relationship": "validates_block",
        "mechanism": "Accepts block into Blockchain or rejects and requests next Nonce"
      }
    ],
    "accuracyConstraints": [
      "Must compute real SHA-256 digests (no fake random strings)",
      "Must clearly show leading-zero difficulty threshold comparison",
      "Must restrict all objects, links, and explanations strictly to cryptographic Proof-of-Work and Blockchain"
    ],
    "excludedConcepts": [
      "Neural network training",
      "Artificial neurons",
      "Backpropagation",
      "AI model architecture",
      "ReLU",
      "Sigmoid"
    ],
    "supportingEvidence": [
      "Satoshi Nakamoto (2008): Bitcoin: A Peer-to-Peer Electronic Cash System",
      "NIST FIPS 180-4: Secure Hash Standard (SHA-256)"
    ],
    "semanticConfidence": 0.97,
    "visualizationType": "blockchain"
  },
  "learningObjectives": [
    {
      "objectiveId": "obj-btc-1",
      "statement": "Understand how block data and a mutable nonce form the SHA-256 input header.",
      "targetConcepts": [
        "Block Data",
        "Nonce"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Explain why changing 1 bit of the nonce completely alters the digest."
    },
    {
      "objectiveId": "obj-btc-2",
      "statement": "Observe real SHA-256 hashing, target difficulty leading zeros, and hash rejection.",
      "targetConcepts": [
        "SHA-256",
        "Target Difficulty",
        "Hash Rejection"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Adjust difficultyZeros and compare rejected vs valid hashes."
    },
    {
      "objectiveId": "obj-btc-3",
      "statement": "Explore Proof of Work mining search and rapid deterministic block verification.",
      "targetConcepts": [
        "Proof of Work",
        "Verification"
      ],
      "masteryClaimAllowed": false,
      "assessmentHint": "Verify a discovered nonce in a single SHA-256 evaluation."
    }
  ],
  "scenes": [
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
      "order": 1,
      "title": "1. Block Data & Transaction Payload",
      "purpose": "Introduce the immutable transaction payload and header fields hashed by miners.",
      "learningObjectiveId": "obj-btc-1",
      "conceptsCovered": [
        "Block Data"
      ],
      "executionPolicy": "fixed_duration",
      "durationSec": 6,
      "layout": "split_screen_explanation",
      "visualComposition": {
        "renderMode": "hybrid_2d_3d",
        "visualizationType": "blockchain",
        "primaryVisualElement": "Bitcoin Block Header Structure (Transactions + Previous Hash + Nonce slot)",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "hybrid_2d_3d",
          "rationale": "SHA-256 hashing, Nonce iteration, and Difficulty Target comparison are fundamentally computational data-flow steps best read clearly in 2D. Optional 3D spatial block-chain mode is supported to illustrate cryptographic block chaining & mining attempts without sacrificing hash readability.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_bitcoin_pow",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "nonce": 0,
          "difficultyZeros": 1,
          "miningAttemptLimit": 100
        },
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-nar-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
          "order": 1,
          "text": "Every Bitcoin block packages verified transactions and metadata into a structured block header. Miners cannot forge valid transactions, so they prepare this payload before searching for a valid cryptographic proof.",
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
          "cueId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-cue-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
          "segmentId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-nar-1",
          "text": "Every Bitcoin block packages verified\ntransactions and metadata into a structured",
          "startSec": 0,
          "endSec": 2.292,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-cue-2",
          "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
          "segmentId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-nar-1",
          "text": "block header. Miners cannot forge valid\ntransactions,",
          "startSec": 2.292,
          "endSec": 3.792,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-cue-3",
          "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
          "segmentId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-nar-1",
          "text": "so they prepare this payload before searching\nfor a valid cryptographic proof.",
          "startSec": 3.792,
          "endSec": 6,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data-int-1",
          "label": "Adjust blockData",
          "description": "Live M8.6 parameter control bound directly to real model sim_bitcoin_pow.",
          "modelId": "sim_bitcoin_pow",
          "parameterIds": [
            "blockData"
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
      "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
      "order": 2,
      "title": "2. Nonce as a Changing Input",
      "purpose": "Show how incrementing the integer nonce perturbs the SHA-256 header input.",
      "learningObjectiveId": "obj-btc-1",
      "conceptsCovered": [
        "Nonce"
      ],
      "executionPolicy": "user_controlled",
      "durationSec": 8,
      "layout": "simulation_with_parameter_panel",
      "visualComposition": {
        "renderMode": "hybrid_2d_3d",
        "visualizationType": "blockchain",
        "primaryVisualElement": "Interactive Nonce Counter Linked to Live SHA-256 Input Buffer",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "hybrid_2d_3d",
          "rationale": "SHA-256 hashing, Nonce iteration, and Difficulty Target comparison are fundamentally computational data-flow steps best read clearly in 2D. Optional 3D spatial block-chain mode is supported to illustrate cryptographic block chaining & mining attempts without sacrificing hash readability.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_bitcoin_pow",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "nonce": 1,
          "difficultyZeros": 1,
          "miningAttemptLimit": 100
        },
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
          "order": 1,
          "text": "The nonce is an integer counter that miners vary on every attempt. Try changing the nonce parameter right now to watch the real cryptographic input update immediately.",
          "startSec": 0,
          "endSec": 8,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-cue-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
          "segmentId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1",
          "text": "The nonce is an integer counter that miners",
          "startSec": 0,
          "endSec": 2.11,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-cue-2",
          "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
          "segmentId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1",
          "text": "vary on every attempt.",
          "startSec": 2.11,
          "endSec": 3.31,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-cue-3",
          "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
          "segmentId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1",
          "text": "Try changing the nonce parameter right now to",
          "startSec": 3.31,
          "endSec": 4.787,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-cue-4",
          "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
          "segmentId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1",
          "text": "watch the real cryptographic input update",
          "startSec": 4.787,
          "endSec": 6.799,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-cue-5",
          "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
          "segmentId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1",
          "text": "immediately.",
          "startSec": 6.799,
          "endSec": 8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-int-1",
          "label": "Adjust nonce & blockData",
          "description": "Live M8.6 parameter control bound directly to real model sim_bitcoin_pow.",
          "modelId": "sim_bitcoin_pow",
          "parameterIds": [
            "nonce",
            "blockData"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": true
        }
      ],
      "entryCondition": "after:m87-exp-14c8b2a3f7-sc-1-btc_block_data",
      "exitCondition": "user_interaction_or_manual_advance",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
      "order": 3,
      "title": "3. Real SHA-256 Hashing & Avalanche Effect",
      "purpose": "Execute actual double SHA-256 hashing and visualize the 64-character hex digest.",
      "learningObjectiveId": "obj-btc-2",
      "conceptsCovered": [
        "SHA-256"
      ],
      "executionPolicy": "algorithm_driven",
      "durationSec": 8,
      "layout": "step_by_step_algorithm",
      "visualComposition": {
        "renderMode": "hybrid_2d_3d",
        "visualizationType": "blockchain",
        "primaryVisualElement": "Live Double SHA-256 Digest & Bit-Flip Avalanche Readout",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "hybrid_2d_3d",
          "rationale": "SHA-256 hashing, Nonce iteration, and Difficulty Target comparison are fundamentally computational data-flow steps best read clearly in 2D. Optional 3D spatial block-chain mode is supported to illustrate cryptographic block chaining & mining attempts without sacrificing hash readability.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_bitcoin_pow",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "nonce": 7,
          "difficultyZeros": 1,
          "miningAttemptLimit": 100
        },
        "recommendedSteps": 2,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
          "order": 1,
          "text": "Passing the header and nonce through real double SHA-256 produces a deterministic 256-bit hexadecimal digest. Changing the nonce by even one integer flips roughly half of all output bits unpredictably.",
          "startSec": 0,
          "endSec": 8,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-cue-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
          "segmentId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1",
          "text": "Passing the header and nonce through real",
          "startSec": 0,
          "endSec": 1.665,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-cue-2",
          "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
          "segmentId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1",
          "text": "double SHA-256 produces a deterministic",
          "startSec": 1.665,
          "endSec": 3.249,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-cue-3",
          "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
          "segmentId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1",
          "text": "256-bit hexadecimal digest.",
          "startSec": 3.249,
          "endSec": 4.449,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-cue-4",
          "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
          "segmentId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1",
          "text": "Changing the nonce by even one integer flips",
          "startSec": 4.449,
          "endSec": 6.236,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-cue-5",
          "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
          "segmentId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1",
          "text": "roughly half of all output bits unpredictably.",
          "startSec": 6.236,
          "endSec": 8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-int-1",
          "label": "Adjust nonce",
          "description": "Live M8.6 parameter control bound directly to real model sim_bitcoin_pow.",
          "modelId": "sim_bitcoin_pow",
          "parameterIds": [
            "nonce"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": false
        }
      ],
      "entryCondition": "after:m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
      "exitCondition": "algorithm_steps_completed",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
      "order": 4,
      "title": "4. Target Difficulty & Rejected Hashes",
      "purpose": "Explain the leading-zero threshold and demonstrate why non-matching hashes are rejected.",
      "learningObjectiveId": "obj-btc-2",
      "conceptsCovered": [
        "Target Difficulty",
        "Hash Rejection"
      ],
      "executionPolicy": "simulation_driven",
      "durationSec": 8,
      "layout": "simulation_with_parameter_panel",
      "visualComposition": {
        "renderMode": "hybrid_2d_3d",
        "visualizationType": "blockchain",
        "primaryVisualElement": "Difficulty Threshold Comparator (Leading Hex Zeros vs Computed Hash)",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "hybrid_2d_3d",
          "rationale": "SHA-256 hashing, Nonce iteration, and Difficulty Target comparison are fundamentally computational data-flow steps best read clearly in 2D. Optional 3D spatial block-chain mode is supported to illustrate cryptographic block chaining & mining attempts without sacrificing hash readability.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_bitcoin_pow",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "nonce": 0,
          "difficultyZeros": 2,
          "miningAttemptLimit": 200
        },
        "recommendedSteps": 3,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "order": 1,
          "text": "The Bitcoin protocol requires the block hash to fall below a numeric target, represented here by leading hexadecimal zeros. Whenever a hash fails this target threshold, the candidate is immediately rejected and mining continues.",
          "startSec": 0,
          "endSec": 8,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-cue-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "text": "The Bitcoin protocol requires the block hash",
          "startSec": 0,
          "endSec": 1.351,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-cue-2",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "text": "to fall below a numeric target,",
          "startSec": 1.351,
          "endSec": 2.551,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-cue-3",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "text": "represented here by leading hexadecimal zeros.",
          "startSec": 2.551,
          "endSec": 3.751,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-cue-4",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "text": "Whenever a hash fails this target threshold,",
          "startSec": 3.751,
          "endSec": 5.329,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-cue-5",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "text": "the candidate is immediately rejected and",
          "startSec": 5.329,
          "endSec": 6.8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-cue-6",
          "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
          "segmentId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1",
          "text": "mining continues.",
          "startSec": 6.8,
          "endSec": 8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-int-1",
          "label": "Adjust difficultyZeros & nonce",
          "description": "Live M8.6 parameter control bound directly to real model sim_bitcoin_pow.",
          "modelId": "sim_bitcoin_pow",
          "parameterIds": [
            "difficultyZeros",
            "nonce"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": false
        }
      ],
      "entryCondition": "after:m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
      "exitCondition": "simulation_converged_or_duration_elapsed",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
      "order": 5,
      "title": "5. Valid Proof of Work Discovery & Verification",
      "purpose": "Demonstrate discovering a valid nonce under the target and verifying it in O(1) hash time.",
      "learningObjectiveId": "obj-btc-3",
      "conceptsCovered": [
        "Proof of Work",
        "Verification"
      ],
      "executionPolicy": "user_controlled",
      "durationSec": 9,
      "layout": "comparison_2d_3d",
      "visualComposition": {
        "renderMode": "hybrid_2d_3d",
        "visualizationType": "blockchain",
        "primaryVisualElement": "Valid Mined Block Hash & Fast Single-Hash Network Verification",
        "linkedToRealModel": true,
        "spatial3DSummary": {
          "mode": "hybrid_2d_3d",
          "rationale": "SHA-256 hashing, Nonce iteration, and Difficulty Target comparison are fundamentally computational data-flow steps best read clearly in 2D. Optional 3D spatial block-chain mode is supported to illustrate cryptographic block chaining & mining attempts without sacrificing hash readability.",
          "webglFallbackMode": "2d"
        }
      },
      "modelBinding": {
        "modelId": "sim_bitcoin_pow",
        "engineSource": "m82_simulation",
        "initialParameters": {
          "nonce": 0,
          "difficultyZeros": 1,
          "miningAttemptLimit": 500
        },
        "recommendedSteps": 12,
        "isExplanatoryIllustrationOnly": false
      },
      "narrationSegments": [
        {
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "order": 1,
          "text": "Once a miner discovers a nonce whose SHA-256 digest satisfies the target zeros, the Proof of Work succeeds. Any node on the network can verify that nonce in a single SHA-256 computation without repeating the search.",
          "startSec": 0,
          "endSec": 9,
          "voiceProfile": "en-US-JennyNeural",
          "audioStatus": "provider_ready",
          "providerName": "edge_tts",
          "audioFilePath": null
        }
      ],
      "subtitleCues": [
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-cue-1",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "text": "Once a miner discovers a nonce whose SHA-256",
          "startSec": 0,
          "endSec": 1.886,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-cue-2",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "text": "digest satisfies the target zeros,",
          "startSec": 1.886,
          "endSec": 3.343,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-cue-3",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "text": "the Proof of Work succeeds.",
          "startSec": 3.343,
          "endSec": 4.543,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-cue-4",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "text": "Any node on the network can verify that nonce",
          "startSec": 4.543,
          "endSec": 6.129,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-cue-5",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "text": "in a single SHA-256 computation without",
          "startSec": 6.129,
          "endSec": 7.8,
          "safeZone": "bottom_center",
          "preservesNotation": true
        },
        {
          "cueId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-cue-6",
          "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
          "segmentId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1",
          "text": "repeating the search.",
          "startSec": 7.8,
          "endSec": 9,
          "safeZone": "bottom_center",
          "preservesNotation": true
        }
      ],
      "interactionPoints": [
        {
          "interactionId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-int-1",
          "label": "Adjust difficultyZeros & miningAttemptLimit",
          "description": "Live M8.6 parameter control bound directly to real model sim_bitcoin_pow.",
          "modelId": "sim_bitcoin_pow",
          "parameterIds": [
            "difficultyZeros",
            "miningAttemptLimit",
            "nonce"
          ],
          "actionType": "parameter_adjust",
          "blocksAutoAdvance": true
        }
      ],
      "entryCondition": "after:m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
      "exitCondition": "user_interaction_or_manual_advance",
      "transitionIn": "crossfade",
      "transitionOut": "crossfade"
    }
  ],
  "timeline": {
    "playbackState": "IDLE",
    "currentSceneIndex": 0,
    "currentSceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
    "currentTimeSec": 0,
    "totalEstimatedDurationSec": 39,
    "playbackSpeed": 1,
    "waitingForUserInteraction": false,
    "sceneTimeRanges": [
      {
        "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
        "sceneIndex": 0,
        "startSec": 0,
        "endSec": 6,
        "executionPolicy": "fixed_duration"
      },
      {
        "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
        "sceneIndex": 1,
        "startSec": 6,
        "endSec": 14,
        "executionPolicy": "user_controlled"
      },
      {
        "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
        "sceneIndex": 2,
        "startSec": 14,
        "endSec": 22,
        "executionPolicy": "algorithm_driven"
      },
      {
        "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
        "sceneIndex": 3,
        "startSec": 22,
        "endSec": 30,
        "executionPolicy": "simulation_driven"
      },
      {
        "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
        "sceneIndex": 4,
        "startSec": 30,
        "endSec": 39,
        "executionPolicy": "user_controlled"
      }
    ],
    "lastSyncedAt": "2026-12-11T22:14:28.109Z"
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
    "m86-ctl-fd39448428": {
      "schemaVersion": "m8.6.v1",
      "sessionId": "m86-ctl-fd39448428",
      "modelId": "sim_bitcoin_pow",
      "modelVersion": "1.0.0",
      "displayName": "Bitcoin Proof-of-Work & SHA-256 Mining Simulation",
      "domain": "cryptography_blockchain",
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
          "id": "nonce",
          "displayName": "Nonce",
          "description": "32-bit integer counter varied in the block header to search for a valid hash.",
          "dataType": "integer",
          "defaultValue": 0,
          "currentValue": 0,
          "min": 0,
          "max": 1000000,
          "step": 1,
          "unit": "",
          "validationRules": [
            "type:integer",
            "min:0",
            "max:1000000"
          ],
          "dependencies": [
            "difficultyZeros",
            "blockData"
          ],
          "modelId": "sim_bitcoin_pow",
          "supportsLiveUpdate": true,
          "requiresReset": false,
          "requiresRecompute": true
        },
        {
          "id": "blockData",
          "displayName": "Block Data / Transactions",
          "description": "Transaction payload hashed into the block header.",
          "dataType": "string",
          "defaultValue": "Alice->Bob:1.5BTC|Coinbase:3.125BTC",
          "currentValue": "Alice->Bob:1.5BTC|Coinbase:3.125BTC",
          "unit": "",
          "validationRules": [
            "type:string"
          ],
          "dependencies": [],
          "modelId": "sim_bitcoin_pow",
          "supportsLiveUpdate": true,
          "requiresReset": false,
          "requiresRecompute": true
        },
        {
          "id": "difficultyZeros",
          "displayName": "Difficulty Target (Leading Hex Zeros)",
          "description": "Simplified educational target requiring N leading '0' hex digits in the double SHA-256 hash.",
          "dataType": "integer",
          "defaultValue": 2,
          "currentValue": 1,
          "min": 1,
          "max": 4,
          "step": 1,
          "unit": "hex zeros",
          "validationRules": [
            "type:integer",
            "min:1",
            "max:4"
          ],
          "dependencies": [
            "nonce",
            "miningAttemptLimit"
          ],
          "modelId": "sim_bitcoin_pow",
          "supportsLiveUpdate": true,
          "requiresReset": false,
          "requiresRecompute": true
        },
        {
          "id": "miningAttemptLimit",
          "displayName": "Mining Attempt Limit (Per Run)",
          "description": "Upper bound on nonce evaluations per batch run to prevent unbounded loops.",
          "dataType": "integer",
          "defaultValue": 1000,
          "currentValue": 100,
          "min": 1,
          "max": 10000,
          "step": 50,
          "unit": "",
          "validationRules": [
            "type:integer",
            "min:1",
            "max:10000"
          ],
          "dependencies": [
            "difficultyZeros"
          ],
          "modelId": "sim_bitcoin_pow",
          "supportsLiveUpdate": true,
          "requiresReset": false,
          "requiresRecompute": true
        }
      ],
      "currentValues": {
        "nonce": 0,
        "blockData": "Alice->Bob:1.5BTC|Coinbase:3.125BTC",
        "difficultyZeros": 1,
        "miningAttemptLimit": 100
      },
      "pendingValues": null,
      "outputs": {
        "nonce": 0,
        "doubleSha256": "823f303a06ccd39f80e2f9a6857558426764d884a6da8cd3535ef74388f632f6",
        "leadingZeros": 0,
        "isValidBlock": false,
        "avalancheBitsChanged": 0,
        "attemptsChecked": 1,
        "statusText": "REJECTED"
      },
      "visualization": {
        "engine": "m81_synced_scene",
        "sceneId": "scene-bitcoin-pow-0-d1",
        "visualizationType": "blockchain",
        "nodes": [
          {
            "id": "btc_prev_block",
            "kind": "previous_block",
            "label": "Block #839999",
            "subtitle": "Hash: 00000000000000…",
            "x": 40,
            "y": 90,
            "width": 190,
            "height": 110,
            "color": "#1e3a5f",
            "properties": {
              "blockNumber": 839999,
              "prevHash": "0000000000000000000320283a032748cef8bc2789c245297cfa8673e24d2391"
            },
            "explanation": "Previous confirmed block on the Blockchain. Its hash is embedded inside the next Block Header so altering any historical block breaks the chain.",
            "conceptRef": "Blockchain"
          },
          {
            "id": "btc_block_header",
            "kind": "block_header",
            "label": "Block #840000 Header",
            "subtitle": "Merkle: f02f936353ed…",
            "x": 280,
            "y": 70,
            "width": 230,
            "height": 145,
            "color": "#1d4ed8",
            "properties": {
              "blockNumber": 840000,
              "prevHashPrefix": "0000000000000000",
              "merkleRootPrefix": "f02f936353edb46e",
              "timestamp": 1713571767,
              "nonce": 0
            },
            "explanation": "Serialized 80-byte-style Block Header combining previous block hash, Merkle root of transactions, timestamp, difficulty bits, and Nonce.",
            "conceptRef": "Block Header"
          },
          {
            "id": "btc_nonce",
            "kind": "nonce_counter",
            "label": "Nonce = 0",
            "subtitle": "Attempts: 1",
            "x": 300,
            "y": 265,
            "width": 190,
            "height": 85,
            "color": "#b45309",
            "highlighted": true,
            "properties": {
              "nonce": 0,
              "attemptsChecked": 1
            },
            "explanation": "Number used once (Nonce). Miners vary this counter to produce a completely different SHA-256 digest on every attempt.",
            "conceptRef": "Nonce"
          },
          {
            "id": "btc_sha256",
            "kind": "hash_function",
            "label": "Double SHA-256",
            "subtitle": "SHA256(SHA256(Header))",
            "x": 560,
            "y": 95,
            "width": 190,
            "height": 100,
            "color": "#6d28d9",
            "properties": {
              "algorithm": "SHA-256 (x2)",
              "firstHashPrefix": "354447ce25f9697c"
            },
            "explanation": "Cryptographic hash function with avalanche effect: changing Nonce by +1 completely scrambles all 256 output bits.",
            "conceptRef": "SHA-256"
          },
          {
            "id": "btc_hash_output",
            "kind": "hash_output",
            "label": "Hash Output",
            "subtitle": "823f303a06ccd39f80…",
            "x": 545,
            "y": 255,
            "width": 220,
            "height": 95,
            "color": "#991b1b",
            "properties": {
              "doubleSha256": "823f303a06ccd39f80e2f9a6857558426764d884a6da8cd3535ef74388f632f6",
              "leadingZeros": 0,
              "isValidBlock": false
            },
            "explanation": "Real double SHA-256 output (0 leading hex zero(s)). Valid only when strictly less than the Difficulty Target.",
            "conceptRef": "Proof of Work"
          },
          {
            "id": "btc_target",
            "kind": "difficulty_target",
            "label": "Difficulty Target",
            "subtitle": "Prefix: \"0\" (1 hex 0s)",
            "x": 805,
            "y": 95,
            "width": 210,
            "height": 100,
            "color": "#0f766e",
            "properties": {
              "difficultyZeros": 1,
              "targetPrefix": "0"
            },
            "explanation": "Network difficulty threshold. More required leading zeros exponentially increase the expected number of Nonce trials.",
            "conceptRef": "Difficulty Target"
          },
          {
            "id": "btc_validation",
            "kind": "validation_gate",
            "label": "REJECTED — RETRY NONCE",
            "subtitle": "Hash >= Target",
            "x": 805,
            "y": 255,
            "width": 210,
            "height": 95,
            "color": "#b91c1c",
            "highlighted": false,
            "properties": {
              "accepted": false,
              "leadingZeros": 0,
              "requiredZeros": 1
            },
            "explanation": "Block Validation Gate checks SHA256(SHA256(Header)) < Target in O(1) time. Hard to find, instant for all nodes to verify.",
            "conceptRef": "Block Validation"
          }
        ],
        "edges": [
          {
            "id": "rel_prev_header",
            "fromObjectId": "btc_prev_block",
            "toObjectId": "btc_block_header",
            "relationshipKind": "references_previous_hash",
            "label": "prev_hash",
            "mechanism": "Block Header embeds previous block hash to form an immutable Blockchain.",
            "active": true
          },
          {
            "id": "rel_nonce_header",
            "fromObjectId": "btc_nonce",
            "toObjectId": "btc_block_header",
            "relationshipKind": "modifies_nonce",
            "label": "nonce++",
            "mechanism": "Changing Nonce alters the serialized Block Header input.",
            "active": true
          },
          {
            "id": "rel_header_sha",
            "fromObjectId": "btc_block_header",
            "toObjectId": "btc_sha256",
            "relationshipKind": "feeds_header_input",
            "label": "serialize",
            "mechanism": "Serialized Block Header feeds directly into Double SHA-256.",
            "active": true
          },
          {
            "id": "rel_sha_out",
            "fromObjectId": "btc_sha256",
            "toObjectId": "btc_hash_output",
            "relationshipKind": "computes_double_sha256",
            "label": "256-bit digest",
            "mechanism": "Double SHA-256 outputs deterministic 64-char hex digest.",
            "active": true
          },
          {
            "id": "rel_out_target",
            "fromObjectId": "btc_hash_output",
            "toObjectId": "btc_target",
            "relationshipKind": "compares_against_target",
            "label": "hash < target?",
            "mechanism": "Compares candidate digest against network Difficulty Target.",
            "active": true
          },
          {
            "id": "rel_target_valid",
            "fromObjectId": "btc_target",
            "toObjectId": "btc_validation",
            "relationshipKind": "validates_block",
            "label": "RETRY",
            "mechanism": "Validates Proof of Work before appending block to Blockchain.",
            "active": true
          }
        ],
        "activeConceptIds": [
          "bitcoin_proof_of_work"
        ],
        "metrics": {
          "nonce": 0,
          "doubleSha256": "823f303a06ccd39f80e2f9a6857558426764d884a6da8cd3535ef74388f632f6",
          "leadingZeros": 0,
          "isValidBlock": false,
          "avalancheBitsChanged": 0,
          "attemptsChecked": 1,
          "statusText": "REJECTED"
        }
      },
      "assumptions": [
        "Simplified educational difficulty target (1–4 leading hex zeros) using real NIST SHA-256."
      ],
      "limitations": [
        "Bounded to HARD_MAX_STEPS = 500 per run for responsive UI execution."
      ],
      "validationErrors": [],
      "lastComputeDurationMs": 1.889,
      "canUndo": false,
      "canRedo": false,
      "timeline": [
        {
          "eventId": "m86-ev-1",
          "sequence": 1,
          "timestamp": "2026-12-11T22:14:28.106Z",
          "revisionId": 1,
          "type": "INITIAL_STATE",
          "executionState": "IDLE",
          "summary": "Initialized Bitcoin Proof-of-Work & SHA-256 Mining Simulation (rev 1).",
          "details": {
            "seed": 42
          }
        }
      ],
      "snapshots": [],
      "createdAt": "2026-12-11T22:14:28.104Z",
      "updatedAt": "2026-12-11T22:14:28.106Z"
    }
  },
  "activeControllerSessionId": "m86-ctl-fd39448428",
  "parameterBindings": [
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
      "modelId": "sim_bitcoin_pow",
      "parameterIds": [
        "blockData"
      ],
      "controllerSessionId": "m86-ctl-fd39448428"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
      "modelId": "sim_bitcoin_pow",
      "parameterIds": [
        "nonce",
        "blockData"
      ],
      "controllerSessionId": "m86-ctl-fd39448428"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
      "modelId": "sim_bitcoin_pow",
      "parameterIds": [
        "nonce"
      ],
      "controllerSessionId": "m86-ctl-fd39448428"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
      "modelId": "sim_bitcoin_pow",
      "parameterIds": [
        "difficultyZeros",
        "nonce"
      ],
      "controllerSessionId": "m86-ctl-fd39448428"
    },
    {
      "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
      "modelId": "sim_bitcoin_pow",
      "parameterIds": [
        "difficultyZeros",
        "miningAttemptLimit",
        "nonce"
      ],
      "controllerSessionId": "m86-ctl-fd39448428"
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
    "checkedAt": "2026-12-11T22:14:28.110Z",
    "issues": [],
    "traceability": [
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "Block Data",
        "objectiveId": "obj-btc-1",
        "sceneId": "m87-exp-14c8b2a3f7-sc-1-btc_block_data",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Bitcoin Block Header Structure (Transactions + Previous Hash + Nonce slot)",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-1-btc_block_data-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "Nonce",
        "objectiveId": "obj-btc-1",
        "sceneId": "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Interactive Nonce Counter Linked to Live SHA-256 Input Buffer",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-2-btc_nonce_input-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "SHA-256",
        "objectiveId": "obj-btc-2",
        "sceneId": "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Live Double SHA-256 Digest & Bit-Flip Avalanche Readout",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-3-btc_sha256_hash-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "Target Difficulty",
        "objectiveId": "obj-btc-2",
        "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Difficulty Threshold Comparator (Leading Hex Zeros vs Computed Hash)",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "Hash Rejection",
        "objectiveId": "obj-btc-2",
        "sceneId": "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Difficulty Threshold Comparator (Leading Hex Zeros vs Computed Hash)",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-4-btc_target_rejection-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "Proof of Work",
        "objectiveId": "obj-btc-3",
        "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Valid Mined Block Hash & Fast Single-Hash Network Verification",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1"
        ],
        "validationStatus": "verified"
      },
      {
        "topic": "Bitcoin Proof of Work",
        "concept": "Verification",
        "objectiveId": "obj-btc-3",
        "sceneId": "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification",
        "modelId": "sim_bitcoin_pow",
        "visualElement": "Valid Mined Block Hash & Fast Single-Hash Network Verification",
        "narrationSegmentIds": [
          "m87-exp-14c8b2a3f7-sc-5-btc_valid_pow_verification-nar-1"
        ],
        "validationStatus": "verified"
      }
    ],
    "conceptCoverageRatio": 1,
    "subtitleChecks": {
      "totalCues": 25,
      "overlappingCues": 0,
      "overflowingCues": 0,
      "missingFinalNarrationScenes": []
    },
    "masteryHonestyNotice": "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY"
  },
  "createdAt": "2026-12-11T22:14:28.109Z",
  "updatedAt": "2026-12-11T22:14:28.109Z"
};

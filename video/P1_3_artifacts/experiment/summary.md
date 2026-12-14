# P1.3 Visual Regression Experiment

Actual MP4 exports, ffprobe metadata, export-level frame verification evidence, frame hashes,
RGB/luma statistics, PSNR/SSIM vs matched baselines, and contact sheets.

PSNR/SSIM are engineering difference metrics, not quality scores. No semantic/vision-model
claims are made: vision credits are unavailable, so semantic visual QA is not performed.

| Variant | Verification | Camera | Lighting | Medium accent | PSNR avg | SSIM avg |
|---|---|---|---|---|---|---|
| 01_camera_push_in — Camera push-in vs neutral camera | PASS | PASS | PASS | PASS | 19.040088 | 0.7597322342342341 |
| 02_lighting_warm — Warm lighting vs neutral lighting | PASS | PASS | PASS | PASS | 25.85697 | 0.9196969189189191 |
| 03_medium_algorithm_accent — algorithm_animation accent vs abstract_conceptual accent | PASS | NOT_APPLICABLE | NOT_APPLICABLE | PASS | 36.006925 | 0.9847067387387389 |
| 04_neutral_camera — Supported static camera no-op | PASS | NOT_APPLICABLE | PASS | PASS | - | - |
| 05_neutral_lighting — Supported neutral lighting no-op | PASS | PASS | NOT_APPLICABLE | PASS | - | - |
| 06_legacy_non_p1 — Legacy non-P1 path (no creative direction) | NO_P1_SIDECAR | - | - | - | - | - |
| 07_missing_direction — Missing scene direction on one scene | PASS | PASS | PASS | PASS | - | - |
| 08_unsupported_instruction — Unsupported camera instruction | PASS | NOT_APPLICABLE | PASS | PASS | - | - |

## Per-variant evidence

### 01_camera_push_in

Verification overall: PASS (mode: deep)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
Frames: 0.55s:4d00eb3873ba 1.833s:4b370e26dfba 3.117s:509ec3424a7b

### 02_lighting_warm

Verification overall: PASS (mode: deep)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
Frames: 0.55s:d22d300b7cc1 1.833s:e8eef2d48093 3.117s:1b8f826761b5

### 03_medium_algorithm_accent

Verification overall: PASS (mode: deep)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: NOT_APPLICABLE — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): PASS / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: NOT_APPLICABLE — undefined
  - medium.accent: PASS — undefined
Frames: 0.55s:6e8a930c10c7 1.833s:ef1427c88919 3.117s:b869074699ba

### 04_neutral_camera

Verification overall: PASS (mode: light)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): PASS / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
Frames: 0.55s:71dae225c2c4 1.833s:13e0a3058171 3.117s:9956b84ef888

### 05_neutral_lighting

Verification overall: PASS (mode: light)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: NOT_APPLICABLE — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: NOT_APPLICABLE — undefined
  - medium.accent: PASS — undefined
Frames: 0.55s:da58cfae7947 1.833s:c23dbcb43feb 3.117s:0452972f9209

### 06_legacy_non_p1

No P1 sidecar (legacy/non-P1 path), as expected.
Frames: 0.55s:d5c1555a99dd 1.833s:3139fffb76b8 3.117s:b2a8fdbeface

### 07_missing_direction

Verification overall: PASS (mode: deep)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: PASS — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): NOT_APPLICABLE / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: NOT_APPLICABLE — undefined
  - medium.accent: NOT_APPLICABLE — undefined
Frames: 0.55s:ee66179ebe53 1.833s:e18c27affc1b 3.117s:77bb13517d45

### 08_unsupported_instruction

Verification overall: PASS (mode: light)
- Scene 0 (scene-0): PASS / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
- Scene 1 (scene-1): PASS / renderPath=primary
  - cameraMovement: NOT_APPLICABLE — undefined
  - lighting: PASS — undefined
  - medium.accent: PASS — undefined
Frames: 0.55s:066c4eb809cf 1.833s:fedefd612a61 3.117s:ba99c89dbee6

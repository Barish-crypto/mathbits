# M7.5 Asset & Visual Resource Intelligence Report

**Source:** `C:/Project/video/server/src/m75/cameraLightingMotionAssets.ts` (`planAssetRequirements`), `server/src/m44/assetManager.ts`, `server/src/m64/`

## 11 Asset Categories & Provenance Integrity

- Tracks `asset_id`, `category` (all 11 Phase K categories), `source`, `license_status`, `provenance`, `file_hash_sha256`, `resolution`, `format`, `dimensions`, `validation_status`, `dependencies`, `is_generated_illustration`, and `presented_as_real_photo: false`.
- Computes real SHA256 hashes for local OS fonts (`C:/Windows/Fonts/segoeui.ttf`), generated SVG keyframes, and rendered MP4 files via M4.4 `M44AssetManager` & M6.4 CAS registry.
- Corrupted cached assets trigger automatic SHA256 mismatch detection and clean version increment (`v1 -> v2`) without ever reusing corrupted files (`m75.test.ts` test #4).
- External unverified assets or generated imagery masquerading as real photographs are hard-blocked (`m75.test.ts` test #6f).

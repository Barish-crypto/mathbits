# Lessons Learned

- [LESSON] Always run a live empirical probe on unseen topics BEFORE writing overhaul code — the 16-topic probe exposed `97.3 APPROVED` false positives and `Database -> Carbon Atom` drift in 3 seconds.
- [LESSON] Pillow `.notdef` glyph testing immediately catches unsupported math symbols (`∇`, `∓`) before they appear as tofu boxes in rendered MP4s.
- [LESSON] Inspecting rendered 7×3 diagram contact sheets catches minor right-edge text clipping that pixel-delta unit tests alone cannot see.
- [LESSON] Keep `.overhaul/` as the single atomic checkpoint store and let `.evolution/` compose it rather than duplicating state files.

## Campaign camp_20261211_routine_ma_11ac73 (2026-12-11)
- [LESSON] Reusing .overhaul/ inside .evolution/ prevents split-brain checkpoint state across sessions.

## Campaign camp_20261211_routine_ma_2a01ff (2026-12-11)
- [LESSON] Reusing .overhaul/ inside .evolution/ prevents split-brain checkpoint state across sessions.

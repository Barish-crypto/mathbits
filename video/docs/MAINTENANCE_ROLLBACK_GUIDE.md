# Maintenance Rollback & Recovery Guide

- **Date:** 2026-12-10
- **Pre-Maintenance Baseline Commit:** `ff597b7959e12a45f7f8455a0b29771972ec7d0b`
- **Database Schema Changes Made:** **None** (`0` migrations added or modified; `reel_factory.db` untouched)
- **User / Historical Data Deleted:** **None**

---

## 1. Safe Rollback Rules (`VERIFIED`)

**NEVER** run `git reset --hard`, `git checkout -- .`, or `git clean -fd` in `C:\Project` because the repository contains pre-existing uncommitted user work across `video/`, `.cursor/`, and `trade/`.

Always revert **only** the maintenance commit or specific maintenance files.

---

## 2. Full Maintenance Commit Rollback

To cleanly undo the entire maintenance commit without touching any unrelated working-tree files:

```powershell
cd C:\Project
git log -n 2 --oneline
# Identify the maintenance commit hash <MAINT_SHA> (immediately above ff597b79)
git revert --no-edit <MAINT_SHA>
```

Then restore the previous `next@14.2.0` lockfile state and rebuild:

```powershell
cd C:\Project\video\dashboard
npm ci
npm test
npm run build

cd C:\Project\video\server
npm run typecheck
npm run build
```

---

## 3. Targeted Per-Fix Rollback Instructions

### Roll back M-005 (`next@14.2.35` & `next.config.mjs`)
```powershell
cd C:\Project
git checkout ff597b7959e12a45f7f8455a0b29771972ec7d0b -- video/dashboard/package.json video/dashboard/package-lock.json video/dashboard/next.config.mjs
cd C:\Project\video\dashboard
npm ci
npm run build
```

### Roll back M-001 (`M83UniversalExperienceStudio.tsx` SVG sanitization)
```powershell
cd C:\Project
git checkout ff597b7959e12a45f7f8455a0b29771972ec7d0b -- video/dashboard/src/components/M83UniversalExperienceStudio.tsx
Remove-Item video/dashboard/src/lib/svgSafeDataUrl.ts, video/dashboard/src/lib/svgSafeDataUrl.test.ts
```

### Roll back M-002 (`server/src/utils/logger.ts` secret redaction)
```powershell
cd C:\Project
git checkout ff597b7959e12a45f7f8455a0b29771972ec7d0b -- video/server/src/utils/logger.ts
Remove-Item video/server/src/utils/logger.test.ts
cd C:\Project\video\server
npm run build
```

---

## 4. Operational Restart Procedure (Recommended After Maintenance)

Because live processes `:3000` (backend PID `20152`, running older commit `1acc8d4`) and `:3002` (dashboard `next dev` PID `21404`, stale `.next/` cache) were left running to respect active user sessions:

1. Close the existing `:3000` and `:3002` terminal windows cleanly (`Ctrl+C`).
2. Restart using `C:\Project\video\MO-DASHBOARD.bat` (or `npm run start` in `video/server` and `video/dashboard`).
3. Verify `GET http://127.0.0.1:3000/health` returns `200 OK` and `GET http://127.0.0.1:3002/` returns `200 OK` with the single `CREATE` button.

---

## 5. SQLite Database Backup Procedure (Before Any Future Schema/Pruning Maintenance)

```powershell
cd C:\Project\video\server\data
Copy-Item reel_factory.db "reel_factory.db.bak-$(Get-Date -Format yyyyMMdd-HHmmss)"
node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync('reel_factory.db',{readOnly:true}); console.log(db.prepare('PRAGMA integrity_check').all());"
```

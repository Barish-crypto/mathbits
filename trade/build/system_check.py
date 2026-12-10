"""Read-only operational health check for the Gold Trading Master Brain system.

Verifies:
1. Maintenance Mode state file (C:\\Project\\.cursor\\state\\gold_master_brain_state.json)
2. Latest MT5 snapshot (C:\\Project\\.cursor\\state\\market_snapshot.json)
3. Deployment parity between C:\\Project\\trade and MT5 MQL5\\Experts + MQL5\\Files

Usage:
    python build/system_check.py
"""
import argparse
import datetime
import hashlib
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
STATE_DIR = os.path.normpath(os.path.join(ROOT, "..", ".cursor", "state"))
DEFAULT_STATE = os.path.join(STATE_DIR, "gold_master_brain_state.json")
DEFAULT_SNAP = os.path.join(STATE_DIR, "market_snapshot.json")
DEFAULT_MT5 = os.path.join(
    os.environ.get("APPDATA", ""),
    "MetaQuotes", "Terminal", "D0E8209F77C8CF37AD8BF550E51FF075",
)
UTC = datetime.timezone.utc
SNAPSHOT_MAX_AGE_SEC = 180


def sha256_file(path):
    if not path or not os.path.exists(path):
        return None
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def check_file_parity(repo_path, deployed_path):
    src_hash = sha256_file(repo_path)
    dst_hash = sha256_file(deployed_path)
    if src_hash is None:
        return "REPO_MISSING"
    if dst_hash is None:
        return "MT5_MISSING"
    return "SYNCED" if src_hash == dst_hash else "OUT_OF_SYNC"


def load_json_safe(path):
    if not path or not os.path.exists(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return None


def compute_snapshot_age_sec(snap, now_utc=None):
    gen = (snap or {}).get("generated_utc")
    if not gen:
        return None
    try:
        ts = datetime.datetime.fromisoformat(gen)
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        now = now_utc or datetime.datetime.now(UTC)
        return max(0, round((now - ts).total_seconds()))
    except ValueError:
        return None


def collect_report(root=ROOT, mt5_dir=DEFAULT_MT5, state_path=DEFAULT_STATE, snap_path=DEFAULT_SNAP, now_utc=None):
    state = load_json_safe(state_path)
    maint = True if not isinstance(state, dict) else bool(state.get("maintenance_mode", True))
    snap = load_json_safe(snap_path) or {}
    snap_age = compute_snapshot_age_sec(snap, now_utc=now_utc)
    parity = {
        "DOW_LIVERMORE_XAU.ex5": check_file_parity(
            os.path.join(root, "DOW_LIVERMORE_XAU.ex5"),
            os.path.join(mt5_dir, "MQL5", "Experts", "DOW_LIVERMORE_XAU.ex5"),
        ),
        "GOLD_SCALPER_V2.ex5": check_file_parity(
            os.path.join(root, "GOLD_SCALPER_V2.ex5"),
            os.path.join(mt5_dir, "MQL5", "Experts", "GOLD_SCALPER_V2.ex5"),
        ),
        "news_blackout.csv": check_file_parity(
            os.path.join(root, "news_blackout.csv"),
            os.path.join(mt5_dir, "MQL5", "Files", "news_blackout.csv"),
        ),
    }
    return {
        "maintenance_mode": maint,
        "mt5_connection": snap.get("mt5_connection", "Unavailable"),
        "trade_mode": (snap.get("account") or {}).get("trade_mode", "UNKNOWN"),
        "session": snap.get("session", "UNKNOWN"),
        "market_data_status": snap.get("market_data_status", "Unavailable"),
        "snapshot_age_sec": snap_age,
        "news_control_state": snap.get("news_control_state", "BLOCK_NEW_ENTRIES"),
        "ea_heartbeat": (snap.get("ea_heartbeat") or {}).get("status", "MISSING"),
        "ea_name": (snap.get("ea_heartbeat") or {}).get("ea"),
        "maintenance_exit_ready": (snap.get("maintenance_exit_check") or {}).get("ready_for_user_disable", False),
        "parity": parity,
    }


def is_healthy_for_deploy(rep, max_snap_age_sec=SNAPSHOT_MAX_AGE_SEC):
    age = rep.get("snapshot_age_sec")
    snap_fresh = (age is not None and age <= max_snap_age_sec)
    return (
        rep.get("mt5_connection") == "Connected"
        and rep.get("market_data_status") == "Fresh & Synchronized"
        and snap_fresh
        and all(v == "SYNCED" for v in (rep.get("parity") or {}).values())
    )


def main(argv=None):
    parser = argparse.ArgumentParser(description="Read-only operational check for the Gold trading system.")
    parser.add_argument("--mt5-dir", default=DEFAULT_MT5)
    parser.add_argument("--state", default=DEFAULT_STATE)
    parser.add_argument("--snap", default=DEFAULT_SNAP)
    parser.add_argument("--strict", action="store_true",
                        help="exit non-zero if MT5 is not fresh/connected or any deploy file is out of sync")
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    args = parser.parse_args(argv)
    rep = collect_report(mt5_dir=args.mt5_dir, state_path=args.state, snap_path=args.snap)
    if args.json:
        print(json.dumps(rep, ensure_ascii=False, indent=2))
    else:
        print(
            f"Maintenance={'ON' if rep['maintenance_mode'] else 'OFF'} "
            f"(exit_ready={rep['maintenance_exit_ready']}) | "
            f"MT5={rep['mt5_connection']} ({rep['trade_mode']}) | "
            f"Session={rep['session']} | Data={rep['market_data_status']} | "
            f"News={rep['news_control_state']} | EA={rep['ea_heartbeat']} ({rep['ea_name']})"
        )
        print("Deploy parity:", ", ".join(f"{k}={v}" for k, v in rep["parity"].items()))
    if args.strict and not is_healthy_for_deploy(rep):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

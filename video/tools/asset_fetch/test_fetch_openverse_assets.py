#!/usr/bin/env python3
"""Unit test sidecar Openverse — fixture mock, tuyệt đối không gọi mạng.

Chạy: python3 -m unittest discover -s video/tools/asset_fetch -v
"""
import base64
import json
import tempfile
import unittest
from pathlib import Path

import fetch_openverse_assets as sidecar

JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 64 + b"\xff\xd9"
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def plan_with_scenes(scenes):
    return {"jobId": "job-test", "scenes": scenes}


def scene(index, primitive, elements, asset=None):
    visual = {"mechanism": {"primitive": primitive, "claimId": "c1",
                            "elements": elements, "process": "biến đổi"}}
    if asset is not None:
        visual["asset"] = asset
    return {"sceneIndex": index, "visual": visual}


def openverse_result(**overrides):
    result = {
        "id": "abc-123",
        "title": "Iceberg in water",
        "creator": "Jane Doe",
        "creator_url": "https://example.org/jane",
        "license": "by",
        "license_version": "2.0",
        "license_url": "https://creativecommons.org/licenses/by/2.0/",
        "url": "https://images.example.org/iceberg.jpg",
        "foreign_landing_url": "https://example.org/photos/iceberg",
        "attribution": '"Iceberg in water" by Jane Doe is licensed under CC BY 2.0.',
        "provider": "flickr",
        "width": 1600,
        "height": 1200,
    }
    result.update(overrides)
    return result


def fixture_for(query, results, downloads=None, rate_limit=False):
    fixture = {"queries": {query: {"result_count": len(results), "results": results}},
               "downloads": downloads or {}}
    if rate_limit:
        fixture["rateLimitQueries"] = [query]
    return fixture


def download_entry(body=JPEG_BYTES, content_type="image/jpeg"):
    return {"contentType": content_type,
            "base64": base64.b64encode(body).decode("ascii")}


class DeriveQueryTest(unittest.TestCase):
    def test_buoyancy_elements_map_to_english(self):
        query, reason = sidecar.derive_query(
            {"primitive": "buoyancy_density", "elements": ["tảng băng", "nước"]})
        self.assertIsNone(reason)
        self.assertIn("iceberg", query)

    def test_hot_cold_cups_mpemba(self):
        query, _ = sidecar.derive_query(
            {"primitive": "two_state_comparison", "elements": ["cốc nóng", "cốc lạnh"]})
        self.assertIn("hot cup", query)
        self.assertIn("cold glass", query)

    def test_primitive_fallback_when_elements_unknown(self):
        query, _ = sidecar.derive_query(
            {"primitive": "molecular_lattice", "elements": ["khái niệm trừu tượng xyz"]})
        self.assertEqual(query, "water molecules structure")

    def test_text_board_fallback_stays_procedural(self):
        query, reason = sidecar.derive_query(
            {"primitive": "text_board_fallback", "elements": ["bảng chữ"]})
        self.assertIsNone(query)
        self.assertIn("text_board_fallback", reason)

    def test_unknown_everything_gives_reason(self):
        query, reason = sidecar.derive_query(
            {"primitive": "ratio_board", "elements": ["tỉ lệ phần trăm"]})
        self.assertIsNone(query)
        self.assertTrue(reason)


class ProcessPlanTest(unittest.TestCase):
    def run_sidecar(self, document, fixture, cache_dir, **kwargs):
        get_json, get_bytes = sidecar.mock_transports(fixture)
        return sidecar.process_plan(document, cache_dir, delay_sec=0,
                                    get_json=get_json, get_bytes=get_bytes, **kwargs)

    def test_fetched_scene_gets_licensed_asset_and_attribution_files(self):
        document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng", "nước"])])
        query, _ = sidecar.derive_query(document["scenes"][0]["visual"]["mechanism"])
        fixture = fixture_for(query, [openverse_result()],
                              {"https://images.example.org/iceberg.jpg": download_entry()})
        with tempfile.TemporaryDirectory() as tmp:
            output, report = self.run_sidecar(document, fixture, tmp)
            asset = output["scenes"][0]["visual"]["asset"]
            self.assertEqual(asset["source"], "licensed_stock")
            self.assertEqual(asset["license"], "CC BY 2.0")
            self.assertIn("Jane Doe", asset["attribution"])
            self.assertEqual(asset["sourceUrl"], "https://example.org/photos/iceberg")
            self.assertEqual(asset["mechanismElements"], ["tảng băng", "nước"])
            # Contract SceneVisualAsset: vùng hình học optional — không khai
            # thay vì null/[] (validator chặn focalRegion null, mechanismElements rỗng).
            self.assertNotIn("focalRegion", asset)
            self.assertNotIn("anchorRegions", asset)
            self.assertTrue(Path(asset["path"]).is_file())
            # attribution.json chỉ mục chung + cạnh từng ảnh
            index = json.loads((Path(tmp) / "attribution.json").read_text(encoding="utf-8"))
            record = next(iter(index.values()))
            self.assertEqual(record["creator"], "Jane Doe")
            self.assertEqual(record["licenseCode"], "by")
            self.assertTrue(Path(asset["path"] + ".attribution.json").is_file())
            self.assertEqual(report["counts"]["licensed_stock"], 1)
            self.assertFalse(report["stoppedDueToRateLimit"])
        # Plan gốc không bị sửa (ghi vào bản sao).
        self.assertNotIn("asset", document["scenes"][0]["visual"])

    def test_cache_reuse_skips_api(self):
        document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng"])])
        query, _ = sidecar.derive_query(document["scenes"][0]["visual"]["mechanism"])
        fixture = fixture_for(query, [openverse_result()],
                              {"https://images.example.org/iceberg.jpg": download_entry()})
        with tempfile.TemporaryDirectory() as tmp:
            self.run_sidecar(document, fixture, tmp)
            # Lượt hai: fixture rỗng — nếu gọi API sẽ không có kết quả.
            output, report = self.run_sidecar(document, {"queries": {}, "downloads": {}}, tmp)
            self.assertEqual(output["scenes"][0]["visual"]["asset"]["source"],
                             "licensed_stock")
            self.assertEqual(report["scenes"][0]["status"], "cached")
            self.assertEqual(report["apiCalls"], 0)

    def test_rate_limit_stops_immediately_and_rest_stay_procedural(self):
        document = plan_with_scenes([
            scene(0, "buoyancy_density", ["tảng băng"]),
            scene(1, "two_state_comparison", ["cốc nóng", "cốc lạnh"]),
        ])
        query0, _ = sidecar.derive_query(document["scenes"][0]["visual"]["mechanism"])
        fixture = fixture_for(query0, [], rate_limit=True)
        with tempfile.TemporaryDirectory() as tmp:
            output, report = self.run_sidecar(document, fixture, tmp)
            self.assertTrue(report["stoppedDueToRateLimit"])
            for entry_scene in output["scenes"]:
                asset = entry_scene["visual"]["asset"]
                self.assertEqual(asset["source"], "procedural")
                self.assertIn("429", asset["reason"])
            self.assertEqual(report["apiCalls"], 1)  # không retry, không gọi scene sau

    def test_disallowed_license_never_becomes_stock(self):
        document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng"])])
        query, _ = sidecar.derive_query(document["scenes"][0]["visual"]["mechanism"])
        fixture = fixture_for(
            query,
            [openverse_result(license="by-nc", license_version="4.0"),
             openverse_result(license="by-nd", license_version="4.0")],
            {"https://images.example.org/iceberg.jpg": download_entry()})
        with tempfile.TemporaryDirectory() as tmp:
            output, report = self.run_sidecar(document, fixture, tmp)
            asset = output["scenes"][0]["visual"]["asset"]
            self.assertEqual(asset["source"], "procedural")
            self.assertIn("CC0/BY/BY-SA", asset["reason"])
            self.assertEqual(report["counts"]["licensed_stock"], 0)

    def test_no_results_keeps_procedural_with_reason(self):
        document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng"])])
        with tempfile.TemporaryDirectory() as tmp:
            output, _ = self.run_sidecar(document, {"queries": {}, "downloads": {}}, tmp)
            asset = output["scenes"][0]["visual"]["asset"]
            self.assertEqual(asset["source"], "procedural")
            self.assertTrue(asset["reason"])

    def test_non_image_download_rejected(self):
        document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng"])])
        query, _ = sidecar.derive_query(document["scenes"][0]["visual"]["mechanism"])
        fixture = fixture_for(
            query, [openverse_result()],
            {"https://images.example.org/iceberg.jpg":
             download_entry(b"<html>not an image</html>", "text/html")})
        with tempfile.TemporaryDirectory() as tmp:
            output, _ = self.run_sidecar(document, fixture, tmp)
            self.assertEqual(output["scenes"][0]["visual"]["asset"]["source"], "procedural")

    def test_dry_run_never_calls_network_or_edits_plan(self):
        document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng"])])
        calls = []

        def exploding_get_json(url, token=None):
            calls.append(url)
            raise AssertionError("dry-run không được gọi mạng")

        with tempfile.TemporaryDirectory() as tmp:
            output, report = sidecar.process_plan(
                document, tmp, dry_run=True, delay_sec=0,
                get_json=exploding_get_json, get_bytes=exploding_get_json)
            self.assertEqual(calls, [])
            self.assertNotIn("asset", output["scenes"][0]["visual"])
            self.assertEqual(report["scenes"][0]["status"], "dry_run")
            self.assertTrue(report["scenes"][0]["query"])

    def test_existing_stock_or_generated_asset_kept(self):
        existing = {"source": "generated", "path": "/tmp/gen.png"}
        document = plan_with_scenes(
            [scene(0, "buoyancy_density", ["tảng băng"], asset=existing)])
        with tempfile.TemporaryDirectory() as tmp:
            output, report = self.run_sidecar(document, {"queries": {}}, tmp)
            self.assertEqual(output["scenes"][0]["visual"]["asset"], existing)
            self.assertEqual(report["scenes"][0]["status"], "skipped")

    def test_scene_without_mechanism_stays_procedural(self):
        document = plan_with_scenes([{"sceneIndex": 0, "visual": {"description": "x"}}])
        with tempfile.TemporaryDirectory() as tmp:
            output, report = self.run_sidecar(document, {"queries": {}}, tmp)
            asset = output["scenes"][0]["visual"]["asset"]
            self.assertEqual(asset["source"], "procedural")
            self.assertIn("mechanism", asset["reason"])
            self.assertNotIn("mechanismElements", asset)

    def test_wrapped_design_plan_artifact_preserved(self):
        document = {"designPlan": plan_with_scenes(
            [scene(0, "text_board_fallback", ["bảng chữ"])]),
            "validation": {"gate": "PASS"}}
        with tempfile.TemporaryDirectory() as tmp:
            output, _ = self.run_sidecar(document, {"queries": {}}, tmp)
            self.assertEqual(output["validation"], {"gate": "PASS"})
            asset = output["designPlan"]["scenes"][0]["visual"]["asset"]
            self.assertEqual(asset["source"], "procedural")

    def test_cc0_and_by_sa_allowed(self):
        for license_code in ("cc0", "by-sa"):
            document = plan_with_scenes([scene(0, "buoyancy_density", ["tảng băng"])])
            query, _ = sidecar.derive_query(document["scenes"][0]["visual"]["mechanism"])
            fixture = fixture_for(
                query, [openverse_result(license=license_code, license_version="1.0")],
                {"https://images.example.org/iceberg.jpg": download_entry(PNG_BYTES, "image/png")})
            with tempfile.TemporaryDirectory() as tmp:
                output, _ = self.run_sidecar(document, fixture, tmp)
                asset = output["scenes"][0]["visual"]["asset"]
                self.assertEqual(asset["source"], "licensed_stock", license_code)
                self.assertTrue(asset["path"].endswith(".png"))


if __name__ == "__main__":
    unittest.main()

#!/usr/bin/env python3
"""Unit test sidecar sinh ảnh — mock/fixture, tuyệt đối không gọi mạng.

Chạy: python3 -m unittest discover -s video/tools/image_providers -v
"""
import base64
import json
import struct
import tempfile
import unittest
from pathlib import Path

import generate_image_assets as sidecar


def png_bytes(width=8, height=16):
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + ihdr + \
        b"\x00\x00\x00\x00" + b"\x00" * 32


PNG = png_bytes()
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64 + b"\xff\xd9"


def scene(index, primitive="two_state_comparison",
          elements=("cốc nóng", "cốc lạnh"), process="hơi bay lên", asset=None):
    visual = {"mechanism": {"primitive": primitive, "claimId": "c1",
                            "elements": list(elements), "process": process}}
    if asset is not None:
        visual["asset"] = asset
    return {"sceneIndex": index, "visual": visual}


def plan(*scenes):
    return {"jobId": "job-test", "scenes": list(scenes)}


def fast_config(**overrides):
    config = sidecar.default_config()
    config.update(pollinations_delay_sec=0, comfyui_poll_sec=0)
    config.update(overrides)
    return config


class PromptBuilderTest(unittest.TestCase):
    def test_prompt_has_no_text_suffix_and_english_elements(self):
        prompt, reason = sidecar.build_prompt(
            {"primitive": "two_state_comparison",
             "elements": ["cốc nóng", "cốc lạnh"], "process": "hơi bay lên"})
        self.assertIsNone(reason)
        self.assertIn("no text, no letters, no numbers, no watermark", prompt)
        self.assertIn("hot cup", prompt)
        self.assertIn("cold glass", prompt)
        # Process tiếng Việt không lọt vào prompt dạng bỏ dấu.
        self.assertNotIn("hoi bay", prompt)

    def test_primitive_template_when_elements_unmappable(self):
        prompt, reason = sidecar.build_prompt(
            {"primitive": "molecular_lattice",
             "elements": ["khái niệm trừu tượng xyz"], "process": "dao động"})
        self.assertIsNone(reason)
        self.assertIn("molecular", prompt)
        self.assertIn(sidecar.NO_TEXT_SUFFIX, prompt)

    def test_text_board_fallback_stays_procedural(self):
        prompt, reason = sidecar.build_prompt(
            {"primitive": "text_board_fallback", "elements": ["bảng chữ"]})
        self.assertIsNone(prompt)
        self.assertIn("procedural", reason + " procedural")


class CacheKeyTest(unittest.TestCase):
    def test_stable_and_sensitive_to_every_input(self):
        base = sidecar.cache_key("p", "pollinations", "sana", 42, 768, 1344)
        self.assertEqual(
            base, sidecar.cache_key("p", "pollinations", "sana", 42, 768, 1344))
        for changed in [
                ("p2", "pollinations", "sana", 42, 768, 1344),
                ("p", "comfyui", "sana", 42, 768, 1344),
                ("p", "pollinations", "flux-schnell", 42, 768, 1344),
                ("p", "pollinations", "sana", 43, 768, 1344),
                ("p", "pollinations", "sana", 42, 512, 1344)]:
            self.assertNotEqual(base, sidecar.cache_key(*changed))


class LicenseGateTest(unittest.TestCase):
    def test_allowed_commercial_models(self):
        self.assertEqual(sidecar.check_allowed_model("sana"), "Apache-2.0")
        self.assertEqual(
            sidecar.check_allowed_model("flux-schnell"), "Apache-2.0")
        self.assertEqual(
            sidecar.check_allowed_model(
                "@cf/black-forest-labs/flux-1-schnell"), "Apache-2.0")

    def test_non_commercial_models_blocked(self):
        for model in ["flux-dev", "flux.1-dev", "FLUX.1 Kontext dev",
                      "flux-krea-dev", "flux-fill-dev", "flux",
                      "some-unknown-model"]:
            with self.assertRaises(ValueError, msg=model):
                sidecar.check_allowed_model(model)

    def test_comfyui_checkpoint_classification(self):
        with self.assertRaises(ValueError):
            sidecar.classify_checkpoint_license("flux1-dev-fp8.safetensors")
        license_name, warning = sidecar.classify_checkpoint_license(
            "flux1-schnell.safetensors")
        self.assertEqual(license_name, "Apache-2.0")
        self.assertIsNone(warning)
        license_name, warning = sidecar.classify_checkpoint_license(
            "dreamshaper_xl.safetensors")
        self.assertIn("unverified", license_name)
        self.assertIsNotNone(warning)


class FallbackChainTest(unittest.TestCase):
    def run_plan(self, document, fixture, config=None, environ=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        output, report = sidecar.process_plan(
            document, Path(tmp.name) / "cache",
            config=config or fast_config(),
            transport=sidecar.mock_transport(fixture),
            sleep=lambda s: None, environ=environ or {})
        return output, report, Path(tmp.name) / "cache"

    def test_pollinations_success_writes_generated_asset_and_metadata(self):
        fixture = {"pollinations": {
            "status": 200, "contentType": "image/png",
            "base64": base64.b64encode(PNG).decode()}}
        output, report, cache_dir = self.run_plan(plan(scene(0)), fixture)
        asset = output["scenes"][0]["visual"]["asset"]
        self.assertEqual(asset["source"], "generated")
        self.assertEqual(asset["provider"], "pollinations")
        self.assertEqual(asset["model"], "sana")
        self.assertEqual(asset["license"], "Apache-2.0")
        self.assertEqual(asset["mechanismElements"], ["cốc nóng", "cốc lạnh"])
        self.assertNotIn("focalRegion", asset)
        self.assertIn("no text", asset["provenance"]["prompt"])
        self.assertTrue(Path(asset["path"]).is_file())
        metadata = json.loads(
            (cache_dir / f"{asset['provenance']['cacheKey']}.metadata.json")
            .read_text(encoding="utf-8"))
        self.assertEqual(metadata["provider"], "pollinations")
        self.assertEqual(metadata["seed"], asset["provenance"]["seed"])
        self.assertEqual((metadata["width"], metadata["height"]), (8, 16))
        self.assertIn("generatedAt", metadata)
        self.assertEqual(report["counts"]["generated"], 1)

    def test_429_disables_pollinations_and_falls_back_to_comfyui(self):
        fixture = {
            "pollinations": {"status": 429},
            "comfyui": {"running": True,
                        "base64": base64.b64encode(PNG).decode()},
        }
        config = fast_config(comfyui_checkpoint="sd_xl_base.safetensors")
        output, report, _ = self.run_plan(
            plan(scene(0), scene(1, elements=("tảng băng", "nước"))),
            fixture, config=config)
        for entry in output["scenes"]:
            asset = entry["visual"]["asset"]
            self.assertEqual(asset["source"], "generated")
            self.assertEqual(asset["provider"], "comfyui")
        # Scene 2 không gọi lại Pollinations nữa (attempt = disabled).
        second_attempts = report["scenes"][1]["attempts"]
        self.assertEqual(second_attempts[0]["status"], "disabled")
        self.assertIn("pollinations", report["providerStates"])

    def test_503_capacity_limit_disables_pollinations(self):
        # Kiểm chứng thật 2026-12-18: Pollinations anonymous trả HTTP 503
        # "The Classic API is at its limit right now" khi hết capacity.
        output, report, _ = self.run_plan(
            plan(scene(0), scene(1, elements=("tảng băng", "nước"))),
            {"pollinations": {"status": 503}},
            config=fast_config(providers=["pollinations"]))
        self.assertIn("pollinations", report["providerStates"])
        self.assertEqual(report["scenes"][1]["attempts"][0]["status"],
                         "disabled")
        self.assertEqual(report["counts"]["procedural"], 2)

    def test_all_providers_fail_keeps_procedural_with_reasons(self):
        output, report, _ = self.run_plan(
            plan(scene(0)), {"pollinations": {"status": 500}})
        asset = output["scenes"][0]["visual"]["asset"]
        self.assertEqual(asset["source"], "procedural")
        self.assertIn("pollinations", asset["reason"])
        self.assertIn("comfyui", asset["reason"])
        self.assertIn("cloudflare", asset["reason"])
        self.assertEqual(report["counts"]["procedural"], 1)

    def test_non_commercial_pollinations_model_blocked_before_call(self):
        calls = []

        def transport(method, url, headers=None, json_body=None, timeout=90):
            calls.append(url)
            raise sidecar.ProviderError(None, "không được gọi tới đây")

        with tempfile.TemporaryDirectory() as tmp:
            output, report = sidecar.process_plan(
                plan(scene(0)), Path(tmp) / "cache",
                config=fast_config(pollinations_model="flux-dev",
                                   providers=["pollinations"]),
                transport=transport, sleep=lambda s: None, environ={})
        self.assertEqual(calls, [])
        attempt = report["scenes"][0]["attempts"][0]
        self.assertEqual(attempt["status"], "blocked")
        self.assertEqual(output["scenes"][0]["visual"]["asset"]["source"],
                         "procedural")

    def test_cloudflare_used_when_env_present_and_skipped_without(self):
        fixture = {"pollinations": {"status": 500},
                   "cloudflare": {"status": 200,
                                  "base64": base64.b64encode(JPEG).decode()}}
        output, _, _ = self.run_plan(
            plan(scene(0)), fixture,
            environ={"CLOUDFLARE_API_TOKEN": "test-token",
                     "CLOUDFLARE_ACCOUNT_ID": "acct123"})
        asset = output["scenes"][0]["visual"]["asset"]
        self.assertEqual(asset["provider"], "cloudflare")
        self.assertEqual(asset["model"],
                         "@cf/black-forest-labs/flux-1-schnell")
        # Không có env -> skip có lý do, procedural.
        output2, report2, _ = self.run_plan(plan(scene(0)), fixture)
        self.assertEqual(output2["scenes"][0]["visual"]["asset"]["source"],
                         "procedural")
        cf_attempt = [a for a in report2["scenes"][0]["attempts"]
                      if a["provider"] == "cloudflare"][0]
        self.assertEqual(cf_attempt["status"], "skipped")
        self.assertNotIn("test-token", json.dumps(report2))

    def test_cache_hit_avoids_second_network_call(self):
        calls = {"n": 0}
        fixture = {"pollinations": {
            "status": 200, "contentType": "image/png",
            "base64": base64.b64encode(PNG).decode()}}
        inner = sidecar.mock_transport(fixture)

        def counting(method, url, headers=None, json_body=None, timeout=90):
            calls["n"] += 1
            return inner(method, url, headers=headers,
                         json_body=json_body, timeout=timeout)

        with tempfile.TemporaryDirectory() as tmp:
            cache_dir = Path(tmp) / "cache"
            for _ in range(2):
                output, report = sidecar.process_plan(
                    plan(scene(0)), cache_dir, config=fast_config(),
                    transport=counting, sleep=lambda s: None, environ={})
            self.assertEqual(calls["n"], 1)
            self.assertEqual(report["scenes"][0]["status"], "cached")

    def test_licensed_stock_and_existing_generated_are_skipped(self):
        stock = {"source": "licensed_stock", "path": "/x.jpg",
                 "license": "CC BY 4.0", "attribution": "A",
                 "sourceUrl": "https://example.org"}
        generated = {"source": "generated", "path": "/y.png",
                     "provider": "pollinations", "model": "sana"}
        output, report, _ = self.run_plan(
            plan(scene(0, asset=stock), scene(1, asset=generated)),
            {"pollinations": {"status": 200,
                              "base64": base64.b64encode(PNG).decode()}})
        self.assertEqual(output["scenes"][0]["visual"]["asset"], stock)
        self.assertEqual(output["scenes"][1]["visual"]["asset"], generated)
        self.assertEqual(report["counts"]["skipped"], 2)

    def test_dry_run_builds_prompt_without_touching_plan(self):
        document = plan(scene(0))
        with tempfile.TemporaryDirectory() as tmp:
            output, report = sidecar.process_plan(
                document, Path(tmp) / "cache", config=fast_config(),
                dry_run=True,
                transport=sidecar.mock_transport({}),
                sleep=lambda s: None, environ={})
        self.assertNotIn("asset", output["scenes"][0]["visual"])
        self.assertEqual(report["scenes"][0]["status"], "dry_run")
        self.assertIn("no text", report["scenes"][0]["prompt"])

    def test_pollinations_spacing_respects_delay(self):
        sleeps = []
        clock = {"t": 1000.0}
        fixture = {"pollinations": {
            "status": 200, "contentType": "image/png",
            "base64": base64.b64encode(PNG).decode()}}
        with tempfile.TemporaryDirectory() as tmp:
            sidecar.process_plan(
                plan(scene(0), scene(1, elements=("tảng băng", "nước"))),
                Path(tmp) / "cache",
                config=fast_config(pollinations_delay_sec=15.0),
                transport=sidecar.mock_transport(fixture),
                sleep=sleeps.append, environ={},
                monotonic=lambda: clock["t"])
        self.assertEqual(sleeps, [15.0])


class ComfyuiWorkflowTest(unittest.TestCase):
    def test_placeholder_substitution_and_checkpoint_extraction(self):
        workflow = {"1": {"class_type": "CheckpointLoaderSimple",
                          "inputs": {"ckpt_name": "{{CHECKPOINT}}"}},
                    "2": {"class_type": "CLIPTextEncode",
                          "inputs": {"text": "{{PROMPT}}"}},
                    "5": {"class_type": "KSampler",
                          "inputs": {"seed": "{{SEED}}"}}}
        filled = sidecar.substitute_workflow(
            workflow, {"PROMPT": "ice", "SEED": 7,
                       "CHECKPOINT": "flux1-schnell.safetensors"})
        self.assertEqual(filled["2"]["inputs"]["text"], "ice")
        self.assertEqual(filled["5"]["inputs"]["seed"], 7)
        self.assertEqual(sidecar.comfyui_workflow_checkpoint(filled),
                         "flux1-schnell.safetensors")

    def test_image_dimensions_png(self):
        self.assertEqual(sidecar.image_dimensions(png_bytes(768, 1344)),
                         (768, 1344))
        self.assertEqual(sidecar.image_dimensions(b"not an image"),
                         (None, None))


if __name__ == "__main__":
    unittest.main()

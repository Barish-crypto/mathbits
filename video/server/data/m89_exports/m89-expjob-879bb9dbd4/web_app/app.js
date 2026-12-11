/* M8.9 Portable Interactive Experience Runtime (STANDALONE_OFFLINE) */
(function () {
  "use strict";

  // Pure-JS NIST FIPS 180-4 SHA-256 (works offline under file:// without requiring HTTPS SubtleCrypto)
  function sha256Hex(ascii) {
    function rightRotate(v, amt) { return (v >>> amt) | (v << (32 - amt)); }
    var maxWord = Math.pow(2, 32), i, j, result = "";
    var words = [], asciiBitLength = ascii.length * 8;
    var hash = [], k = [], primeCounter = 0, isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (j = 0; j < words.length;) {
      var w = words.slice(j, (j += 16)), oldHash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2];
        var a = hash[0], e = hash[4];
        var temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function computeModel(modelId, values) {
    if (modelId === "sim_bitcoin_pow" || modelId === "sim_cryptographic_sha256") {
      var data = String(values.blockData || "block#840000|prev=0000ab");
      var nonce = Math.max(0, Math.floor(Number(values.nonce || 0)));
      var diff = Math.max(1, Math.min(4, Math.floor(Number(values.difficulty || 2))));
      var h1 = sha256Hex(data + "|nonce=" + nonce);
      var dsha = sha256Hex(h1);
      var prefix = "0".repeat(diff);
      return { nonce: nonce, difficulty: diff, doubleSha256: dsha, meetsTarget: dsha.startsWith(prefix) };
    }
    if (modelId === "sim_neural_network_ff") {
      var x1 = Number(values.x1 ?? 0.8), x2 = Number(values.x2 ?? 0.4);
      var w11 = Number(values.w11 ?? 0.6), w22 = Number(values.w22 ?? 0.9), b1 = Number(values.b1 ?? 0.1);
      var z = x1 * w11 + x2 * w22 + b1;
      var yHat = 1 / (1 + Math.exp(-z));
      var target = Number(values.target ?? 1);
      var mse = 0.5 * Math.pow(target - yHat, 2);
      return { preActivationZ: Number(z.toFixed(4)), yHat: Number(yHat.toFixed(4)), mseLoss: Number(mse.toFixed(4)) };
    }
    if (modelId === "phys_projectile_motion") {
      var v0 = Math.max(1, Number(values.v0 ?? 25));
      var angleDeg = Math.max(1, Math.min(89, Number(values.angleDeg ?? 45)));
      var g = Math.max(0.5, Number(values.g ?? 9.81));
      var rad = (angleDeg * Math.PI) / 180;
      var range = (v0 * v0 * Math.sin(2 * rad)) / g;
      var maxH = (v0 * v0 * Math.pow(Math.sin(rad), 2)) / (2 * g);
      var tFlight = (2 * v0 * Math.sin(rad)) / g;
      return { rangeM: Number(range.toFixed(3)), maxHeightM: Number(maxH.toFixed(3)), flightTimeS: Number(tFlight.toFixed(3)) };
    }
    if (modelId === "bio_dna_replication") {
      var strand = String(values.templateStrand || "ATCGTTAGCA").toUpperCase().replace(/[^ATCG]/g, "A");
      var map = { A: "T", T: "A", C: "G", G: "C" };
      var comp = strand.split("").map(function (c) { return map[c] || "A"; }).join("");
      return { templateStrand: strand, complementaryStrand: comp, basePairs: strand.length, complementarityVerified: true };
    }
    return { status: "computed", params: values };
  }

  // Expose pure deterministic evaluator for independent headless/VM validation
  if (typeof globalThis !== "undefined") {
    globalThis.__M89_PORTABLE_RUNTIME__ = { sha256Hex: sha256Hex, computeModel: computeModel, offlineMode: true };
  }

  if (typeof document === "undefined") return;

  function boot(exp) {
    var state = { sceneIdx: 0, playing: false, timer: null, params: {}, snapshots: [] };
    var activeSess = exp.activeControllerSessionId ? exp.controllerSessions[exp.activeControllerSessionId] : null;
    if (activeSess) state.params = Object.assign({}, activeSess.currentValues);

    var titleEl = document.getElementById("exp-title");
    var metaEl = document.getElementById("exp-meta");
    var sceneTitleEl = document.getElementById("scene-title");
    var sceneImgEl = document.getElementById("scene-svg");
    var subtitleEl = document.getElementById("subtitle-bar");
    var controlsEl = document.getElementById("param-controls");
    var outputsEl = document.getElementById("model-outputs");
    var navEl = document.getElementById("scene-nav");

    if (titleEl) titleEl.textContent = exp.topic;
    if (metaEl) metaEl.textContent = exp.domain + " · " + exp.scenes.length + " scenes · Standalone Offline Bundle (0 network calls)";

    function renderOutputs() {
      if (!activeSess || !outputsEl) return;
      var computed = computeModel(activeSess.modelId, state.params);
      outputsEl.textContent = JSON.stringify(computed, null, 2);
    }

    function renderScene() {
      var sc = exp.scenes[state.sceneIdx] || exp.scenes[0];
      if (!sc) return;
      if (sceneTitleEl) sceneTitleEl.textContent = "Scene " + (state.sceneIdx + 1) + "/" + exp.scenes.length + ": " + sc.title;
      if (sceneImgEl) sceneImgEl.setAttribute("src", "./assets/scene_" + (state.sceneIdx + 1) + ".svg");
      if (subtitleEl) subtitleEl.textContent = (sc.subtitleCues && sc.subtitleCues[0] && sc.subtitleCues[0].text) || sc.narrationSegments?.[0]?.text || "";
      renderOutputs();
    }

    if (navEl) {
      navEl.innerHTML = "";
      exp.scenes.forEach(function (sc, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = (idx + 1) + ". " + sc.title;
        btn.setAttribute("aria-label", "Go to scene " + (idx + 1) + ": " + sc.title);
        btn.onclick = function () { state.sceneIdx = idx; renderScene(); };
        navEl.appendChild(btn);
      });
    }

    if (controlsEl && activeSess && Array.isArray(activeSess.parameters)) {
      controlsEl.innerHTML = "";
      activeSess.parameters.forEach(function (p) {
        if (p.type !== "number") return;
        var wrap = document.createElement("label");
        wrap.className = "ctrl";
        var span = document.createElement("span");
        span.textContent = p.label + " (" + (p.unit || "unitless") + "): " + state.params[p.id];
        var inp = document.createElement("input");
        inp.type = "range";
        inp.min = String(p.min ?? 0);
        inp.max = String(p.max ?? 100);
        inp.step = String(p.step ?? 1);
        inp.value = String(state.params[p.id] ?? p.defaultValue ?? 0);
        inp.oninput = function () {
          state.params[p.id] = Number(inp.value);
          span.textContent = p.label + " (" + (p.unit || "unitless") + "): " + state.params[p.id];
          renderOutputs();
        };
        wrap.appendChild(span);
        wrap.appendChild(inp);
        controlsEl.appendChild(wrap);
      });
    }

    var playBtn = document.getElementById("btn-play");
    var stepBtn = document.getElementById("btn-step");
    var resetBtn = document.getElementById("btn-reset");
    if (playBtn) playBtn.onclick = function () {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? "Pause" : "Play";
      if (state.playing) {
        state.timer = setInterval(function () {
          state.sceneIdx = (state.sceneIdx + 1) % exp.scenes.length;
          renderScene();
        }, 3000);
      } else if (state.timer) { clearInterval(state.timer); }
    };
    if (stepBtn) stepBtn.onclick = function () { state.sceneIdx = (state.sceneIdx + 1) % exp.scenes.length; renderScene(); };
    if (resetBtn) resetBtn.onclick = function () {
      state.sceneIdx = 0;
      if (activeSess) state.params = Object.assign({}, activeSess.currentValues);
      renderScene();
    };

    renderScene();
  }

  if (typeof window !== "undefined" && window.__M89_EXPERIENCE_DATA__) {
    boot(window.__M89_EXPERIENCE_DATA__);
  }
})();

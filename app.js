/* ==========================================================================
   Closing the Loop with Fixed-Point Self-Attention — Interactive Simulations
   Zero dependencies · Pure browser ES6 + HiDPI Canvas
   ========================================================================== */

(() => {
  "use strict";

  // --------------------------------------------------------------------------
  // Helper: Theme-aware CSS variable lookup & HiDPI Canvas setup
  // --------------------------------------------------------------------------
  const cssVar = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function setupHiDPI(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, rect.width);
    const h = Math.max(120, rect.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  const redrawHooks = [];

  // --------------------------------------------------------------------------
  // 0. Theme Toggle, Reading Progress, & Active Nav
  // --------------------------------------------------------------------------
  function initChrome() {
    const themeToggle = document.getElementById("themeToggle");
    const themeIcon = document.getElementById("themeIcon");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const saved = localStorage.getItem("fpsa-theme");
    const initial = saved || (prefersDark ? "dark" : "light");

    const applyTheme = (theme) => {
      document.documentElement.setAttribute("data-theme", theme);
      themeIcon.textContent = theme === "dark" ? "☀" : "☾";
      localStorage.setItem("fpsa-theme", theme);
      requestAnimationFrame(() => redrawHooks.forEach((fn) => fn()));
    };

    applyTheme(initial);

    themeToggle.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });

    // Progress bar
    const progressBar = document.getElementById("progressBar");
    const updateProgress = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max > 0 ? (window.scrollY / max) * 100 : 0;
      progressBar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    updateProgress();

    // Active section highlight in topbar
    const navLinks = Array.from(document.querySelectorAll(".nav-links a"));
    const sections = navLinks
      .map((a) => document.querySelector(a.getAttribute("href")))
      .filter(Boolean);

    if ("IntersectionObserver" in window && sections.length) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = `#${entry.target.id}`;
              navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id));
            }
          });
        },
        { rootMargin: "-30% 0px -55% 0px" }
      );
      sections.forEach((s) => obs.observe(s));
    }
  }

  // --------------------------------------------------------------------------
  // 1. Act 1: Architecture Loop Diagram (Standard vs FPSA)
  // --------------------------------------------------------------------------
  function initArchDemo() {
    const modeStd = document.getElementById("modeStandardBtn");
    const modeFpsa = document.getElementById("modeFpsaBtn");
    const loopGroup = document.getElementById("loopGroup");
    const loopPath = document.getElementById("loopPath");
    const loopPulse = document.getElementById("loopPulse");
    const qkTitle = document.getElementById("qkTitle");
    const qkSub = document.getElementById("qkSub");
    const vSubLabel = document.getElementById("vSubLabel");
    const attnIterLabel = document.getElementById("attnIterLabel");
    const outText = document.getElementById("outText");
    const outSub = document.getElementById("outSub");
    const archStatus = document.getElementById("archStatus");
    const archStepVal = document.getElementById("archStepVal");
    const archResVal = document.getElementById("archResVal");
    const archResBar = document.getElementById("archResBar");
    const archCaption = document.getElementById("archCaption");
    const playBtn = document.getElementById("archPlayBtn");
    const stepBtn = document.getElementById("archStepBtn");
    const resetBtn = document.getElementById("archResetBtn");

    const residuals = [0.48, 0.285, 0.148, 0.072, 0.033, 0.014, 0.005];
    const tol = 0.01;
    let mode = "fpsa";
    let step = 0;
    let playing = false;
    let timer = null;
    let pulseRaf = null;

    function animatePulse(duration = 520) {
      if (!loopPath || !loopPulse || mode !== "fpsa") return;
      cancelAnimationFrame(pulseRaf);
      const totalLen = loopPath.getTotalLength();
      const start = performance.now();
      loopPulse.setAttribute("opacity", "1");

      function frame(now) {
        const u = Math.min(1, (now - start) / duration);
        // ease-in-out
        const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const pt = loopPath.getPointAtLength(eased * totalLen);
        loopPulse.setAttribute("cx", pt.x.toFixed(1));
        loopPulse.setAttribute("cy", pt.y.toFixed(1));
        if (u < 1) {
          pulseRaf = requestAnimationFrame(frame);
        } else {
          loopPulse.setAttribute("opacity", "0.25");
        }
      }
      pulseRaf = requestAnimationFrame(frame);
    }

    function stopPlay() {
      playing = false;
      clearInterval(timer);
      timer = null;
      playBtn.textContent = "▶ Play Loop";
    }

    function render() {
      if (mode === "standard") {
        loopGroup.style.opacity = "0.08";
        qkTitle.textContent = "Q, K";
        qkSub.textContent = "from input X";
        vSubLabel.textContent = "from input X";
        attnIterLabel.textContent = "1 pass only";
        outText.textContent = "Out";
        outSub.textContent = "1-step";

        archStatus.textContent = "Single Pass";
        archStatus.className = "status-chip single";
        archStepVal.textContent = "t = 1 (fixed)";
        archResVal.textContent = "—";
        archResBar.style.width = "100%";
        archResBar.style.backgroundColor = "var(--ink-muted)";
        archCaption.innerHTML =
          'Standard attention computes <strong>Q, K, V</strong> once from <strong>X</strong> and exits immediately — no chance to revisit ambiguous tokens.';
        playBtn.disabled = true;
        stepBtn.disabled = true;
        resetBtn.disabled = true;
        return;
      }

      playBtn.disabled = false;
      stepBtn.disabled = false;
      resetBtn.disabled = false;
      loopGroup.style.opacity = "1";
      qkTitle.textContent = `Q_${step}, K_${step}`;
      qkSub.textContent = step === 0 ? "init Z_0 = X" : `from state Z_${step}`;
      vSubLabel.textContent = "Locked · computed once";
      attnIterLabel.textContent = `step t = ${step}`;
      outText.textContent = "Z*";
      outSub.textContent = "Equilib.";

      const res = residuals[Math.min(step, residuals.length - 1)];
      const converged = res < tol;

      archStepVal.textContent = converged ? `t = ${step} (settled)` : `t = ${step}`;
      archResVal.textContent = res.toFixed(3);
      const pct = Math.min(100, Math.max(4, (res / residuals[0]) * 100));
      archResBar.style.width = `${pct}%`;

      if (converged) {
        archStatus.textContent = "Equilibrium Z* ✓";
        archStatus.className = "status-chip converged";
        archResBar.style.backgroundColor = "var(--accent-eq)";
        archCaption.innerHTML =
          'Converged! Residual dropped below <code>ε = 0.01</code>. The representation satisfies <span class="tag-eq">Z* ≈ f(Z*)</span> and exits the layer.';
      } else {
        archStatus.textContent = step === 0 ? "Ready" : "Refining…";
        archStatus.className = "status-chip iterating";
        archResBar.style.backgroundColor = "var(--accent-q)";
        archCaption.innerHTML =
          step === 0
            ? 'Press <strong>Play Loop</strong> or <strong>Step +1</strong> to watch <span class="tag-q">Q<sub>t</sub>, K<sub>t</sub></span> re-query the locked <span class="tag-v">V</span> until the state stops changing.'
            : `Step ${step}: updated state <span class="tag-q">Z<sub>${step}</sub></span> feeds back into Q &amp; K while <span class="tag-v">V</span> stays anchored.`;
      }
    }

    function advance() {
      if (mode !== "fpsa") return;
      if (step >= residuals.length - 1) {
        stopPlay();
        return;
      }
      step += 1;
      animatePulse(520);
      render();
      if (step >= residuals.length - 1) {
        stopPlay();
      }
    }

    modeStd.addEventListener("click", () => {
      stopPlay();
      mode = "standard";
      modeStd.classList.add("active");
      modeFpsa.classList.remove("active");
      render();
    });

    modeFpsa.addEventListener("click", () => {
      stopPlay();
      mode = "fpsa";
      step = 0;
      modeFpsa.classList.add("active");
      modeStd.classList.remove("active");
      render();
    });

    playBtn.addEventListener("click", () => {
      if (playing) {
        stopPlay();
        return;
      }
      if (step >= residuals.length - 1) step = 0;
      playing = true;
      playBtn.textContent = "❚❚ Pause";
      advance();
      timer = setInterval(advance, 720);
    });

    stepBtn.addEventListener("click", () => {
      stopPlay();
      if (step >= residuals.length - 1) step = 0;
      else advance();
      render();
    });

    resetBtn.addEventListener("click", () => {
      stopPlay();
      step = 0;
      render();
    });

    render();
  }

  // --------------------------------------------------------------------------
  // 2. Act 2: Live FPSA Token Refinement Sandbox (Real Matrix Math in JS!)
  // --------------------------------------------------------------------------
  function initSandbox() {
    // 6D interpretable semantic embeddings per preset:
    // Each token vector x_i is normalized; V = X is held FIXED,
    // while Q_t = Z_t W_Q and K_t = Z_t W_K evolve with Z_t!
    const PRESETS = {
      coref: {
        tokens: ["The", "trophy", "didn't", "fit", "the", "suitcase", "because", "it", "was", "huge"],
        defaultFocus: 7, // "it"
        // Dimensions: [syntax_fn, entity_A(trophy), entity_B(suitcase), size_huge, action_fit, pronoun_bridge]
        X: [
          [1.00, 0.08, 0.00, 0.00, 0.00, 0.00], // The (easy)
          [0.05, 1.00, 0.05, 0.62, 0.15, 0.18], // trophy (entity A + big)
          [0.65, 0.15, 0.12, 0.05, 0.72, 0.00], // didn't
          [0.10, 0.35, 0.35, 0.25, 0.90, 0.10], // fit
          [1.00, 0.00, 0.08, 0.00, 0.00, 0.00], // the (easy)
          [0.05, 0.05, 1.00, -0.35, 0.20, 0.16], // suitcase (entity B, NOT huge)
          [0.85, 0.05, 0.05, 0.15, 0.30, 0.15], // because
          [0.02, 0.36, 0.34, 0.32, 0.05, 0.85], // it (ambiguous: nearly tied between trophy & suitcase, linked to size!)
          [0.92, 0.00, 0.00, 0.18, 0.00, 0.08], // was (easy)
          [0.04, 0.55, -0.25, 1.00, 0.12, 0.45], // huge (strong size cue)
        ],
        // Per-token anchor weight (function words stay strongly anchored -> converge in 2-3 steps;
        // ambiguous tokens rely more on context -> take more iterations!)
        anchor: [0.82, 0.52, 0.68, 0.58, 0.82, 0.54, 0.74, 0.24, 0.80, 0.56],
        explain: (step, focusWord, topWord, topWeight, convStep) => {
          if (focusWord === "it") {
            if (step <= 2) {
              return `At step <strong>t = ${step}</strong>, <strong>"it"</strong> splits attention between <em>"trophy"</em>, <em>"suitcase"</em>, and <em>"huge"</em> — a single pass is still uncertain.`;
            }
            return `By step <strong>t = ${step}</strong>, iterating Q &amp; K lets <strong>"it"</strong> absorb the size cue from <em>"huge"</em> and lock onto <strong>"${topWord}"</strong> (${Math.round(topWeight * 100)}%).`;
          }
          return `Token <strong>"${focusWord}"</strong> attends strongest to <strong>"${topWord}"</strong> (${Math.round(topWeight * 100)}%). ${
            convStep <= 3 ? `It is an easy token and stabilizes by step ${convStep}.` : `It settles at step ${convStep}.`
          }`;
        },
      },

      simple: {
        tokens: ["The", "cat", "sat", "on", "the", "warm", "mat"],
        defaultFocus: 1, // "cat"
        // Dimensions: [fn, animate_cat, verb_sat, loc_mat, attr_warm, misc]
        X: [
          [1.00, 0.10, 0.00, 0.00, 0.00, 0.05], // The
          [0.05, 1.00, 0.42, 0.12, 0.10, 0.00], // cat
          [0.10, 0.48, 1.00, 0.35, 0.05, 0.00], // sat
          [0.90, 0.05, 0.25, 0.35, 0.00, 0.05], // on
          [1.00, 0.00, 0.00, 0.10, 0.05, 0.05], // the
          [0.08, 0.08, 0.05, 0.65, 1.00, 0.00], // warm
          [0.05, 0.15, 0.32, 1.00, 0.55, 0.00], // mat
        ],
        anchor: [0.86, 0.72, 0.68, 0.80, 0.86, 0.72, 0.70],
        explain: (step, focusWord, topWord, topWeight, convStep) =>
          `Notice how fast this simple sentence settles! <strong>"${focusWord}"</strong> locks onto <strong>"${topWord}"</strong> (${Math.round(
            topWeight * 100
          )}%) and converges by step <strong>t = ${convStep}</strong> — matching the paper's 2–3 step behavior on easy inputs.`,
      },

      multihop: {
        tokens: ["Alice", "gave", "Bob", "the", "key", "for", "the", "blue", "door"],
        defaultFocus: 4, // "key"
        // Dimensions: [fn, alice, bob, transfer_obj(key), color_blue, target_door]
        X: [
          [0.05, 1.00, 0.18, 0.25, 0.00, 0.00], // Alice
          [0.25, 0.62, 0.62, 0.55, 0.00, 0.00], // gave
          [0.05, 0.18, 1.00, 0.58, 0.05, 0.15], // Bob
          [1.00, 0.00, 0.05, 0.12, 0.00, 0.00], // the
          [0.04, 0.18, 0.44, 0.75, 0.22, 0.52], // key (bridges Bob <-> blue door)
          [0.88, 0.00, 0.08, 0.28, 0.05, 0.30], // for
          [1.00, 0.00, 0.00, 0.00, 0.10, 0.10], // the
          [0.05, 0.00, 0.00, 0.18, 1.00, 0.68], // blue
          [0.04, 0.00, 0.10, 0.42, 0.65, 1.00], // door
        ],
        anchor: [0.68, 0.56, 0.44, 0.84, 0.28, 0.78, 0.84, 0.55, 0.42],
        explain: (step, focusWord, topWord, topWeight, convStep) =>
          step <= 2
            ? `At step <strong>t = ${step}</strong>, <strong>"${focusWord}"</strong> has only seen immediate neighbors. Scrub forward to watch multi-hop context propagate.`
            : `At step <strong>t = ${step}</strong>, multi-hop refinement links <strong>"${focusWord}"</strong> cleanly to <strong>"${topWord}"</strong> (${Math.round(
                topWeight * 100
              )}%), converging around step ${convStep}.`,
      },
    };

    const MAX_STEPS = 14;
    const EPS = 0.04;

    let currentPresetKey = "coref";
    let selectedToken = PRESETS.coref.defaultFocus;
    let currentStep = 1;
    let alpha = 0.65;
    let beta = 2.2;
    let sim = null;
    let animTimer = null;

    // Vector helpers
    const norm = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1e-8;
    const normalize = (v) => {
      const n = norm(v);
      return v.map((x) => x / n);
    };
    const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

    function runFPSASimulation(preset, dampAlpha, sharpnessBeta) {
      const N = preset.tokens.length;
      const D = preset.X[0].length;
      const X = preset.X.map(normalize);
      const V = X.map((v) => v.slice()); // V is HELD FIXED!

      let Z = X.map((v) => v.slice());
      const attns = [];       // attns[t] is N x N matrix for step t = 1..MAX_STEPS
      const residuals = [];   // residuals[t][i] = ||z_i^t - z_i^{t-1}|| / ||z_i^{t-1}||
      const convStep = new Array(N).fill(MAX_STEPS);
      const frozen = new Array(N).fill(false);

      for (let t = 0; t < MAX_STEPS; t++) {
        // Compute Q_t, K_t from current Z_t (with light diagonal scaling simulating W_Q, W_K)
        const A = [];
        for (let i = 0; i < N; i++) {
          const scores = new Array(N);
          let maxS = -Infinity;
          for (let j = 0; j < N; j++) {
            // Suppress pure self-identity slightly on ambiguous/content words so cross-token retrieval shows clearly
            const selfBias = i === j ? -0.18 * (1 - preset.anchor[i]) : 0;
            const s = sharpnessBeta * dot(Z[i], Z[j]) + selfBias;
            scores[j] = s;
            if (s > maxS) maxS = s;
          }
          const exps = scores.map((s) => Math.exp(s - maxS));
          const sumE = exps.reduce((a, b) => a + b, 0);
          A.push(exps.map((e) => e / sumE));
        }
        attns.push(A);

        const Znext = [];
        const resT = new Array(N);
        for (let i = 0; i < N; i++) {
          // Attn(Q_t, K_t) * V (fixed V!)
          const ctxVec = new Array(D).fill(0);
          for (let j = 0; j < N; j++) {
            const w = A[i][j];
            for (let d = 0; d < D; d++) ctxVec[d] += w * V[j][d];
          }
          // Residual anchor + attention output, normalized
          const anc = preset.anchor[i];
          const proposed = normalize(
            ctxVec.map((c, d) => anc * X[i][d] + (1 - anc) * c)
          );
          // Damped update: Z_{t+1} = (1 - alpha) Z_t + alpha * proposed
          const updated = frozen[i]
            ? Z[i].slice()
            : normalize(Z[i].map((zVal, d) => (1 - dampAlpha) * zVal + dampAlpha * proposed[d]));

          const diffSq = updated.reduce((s, u, d) => s + (u - Z[i][d]) ** 2, 0);
          const rel = Math.sqrt(diffSq) / norm(Z[i]);
          resT[i] = rel;
          if (!frozen[i] && rel < EPS && t >= 1) {
            frozen[i] = true;
            convStep[i] = t + 1;
          }
          Znext.push(updated);
        }
        residuals.push(resT);
        Z = Znext;
      }

      return { attns, residuals, convStep };
    }

    // DOM Elements
    const tokenStrip = document.getElementById("tokenStrip");
    const stepSlider = document.getElementById("sbStepSlider");
    const stepLabel = document.getElementById("sbStepLabel");
    const alphaSlider = document.getElementById("sbAlphaSlider");
    const alphaLabel = document.getElementById("sbAlphaLabel");
    const betaSlider = document.getElementById("sbBetaSlider");
    const betaLabel = document.getElementById("sbBetaLabel");
    const playBtn = document.getElementById("sbPlayBtn");
    const presetButtons = Array.from(document.querySelectorAll("#presetSwitcher .seg-btn"));
    const selectedTokenName = document.getElementById("selectedTokenName");
    const arcStepNum = document.getElementById("arcStepNum");
    const entropyBadge = document.getElementById("entropyBadge");
    const sandboxInsight = document.getElementById("sandboxInsight");
    const convergedSummary = document.getElementById("convergedSummary");
    const arcCanvas = document.getElementById("arcCanvas");
    const sparkCanvas = document.getElementById("sparkCanvas");
    const heatmapGrid = document.getElementById("heatmapGrid");

    function buildTokensAndHeatmap() {
      const preset = PRESETS[currentPresetKey];
      const N = preset.tokens.length;

      // Token chips
      tokenStrip.innerHTML = "";
      preset.tokens.forEach((word, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "token-chip";
        btn.dataset.idx = idx;
        btn.innerHTML = `<span class="token-word">${word}</span><span class="token-meta">…</span>`;
        btn.addEventListener("click", () => {
          selectedToken = idx;
          renderSandbox();
        });
        tokenStrip.appendChild(btn);
      });

      // Heatmap grid (N+1 cols for row labels)
      heatmapGrid.innerHTML = "";
      heatmapGrid.style.gridTemplateColumns = `54px repeat(${N}, 1fr)`;
      for (let i = 0; i < N; i++) {
        const lbl = document.createElement("div");
        lbl.className = "hm-label";
        lbl.textContent = preset.tokens[i];
        lbl.title = preset.tokens[i];
        heatmapGrid.appendChild(lbl);

        for (let j = 0; j < N; j++) {
          const cell = document.createElement("div");
          cell.className = "hm-cell";
          cell.dataset.r = i;
          cell.dataset.c = j;
          cell.style.cursor = "pointer";
          cell.addEventListener("click", () => {
            selectedToken = i;
            renderSandbox();
          });
          heatmapGrid.appendChild(cell);
        }
      }
    }

    function drawArcs() {
      const preset = PRESETS[currentPresetKey];
      const N = preset.tokens.length;
      const A = sim.attns[currentStep - 1];
      const weights = A[selectedToken];

      const { ctx, w, h } = setupHiDPI(arcCanvas);
      ctx.clearRect(0, 0, w, h);

      const accentQ = cssVar("--accent-q");
      const accentEq = cssVar("--accent-eq");
      const ink = cssVar("--ink");
      const inkMuted = cssVar("--ink-muted");
      const border = cssVar("--border");

      const padX = 28;
      const baseY = h - 34;
      const stepX = (w - 2 * padX) / Math.max(1, N - 1);
      const xs = preset.tokens.map((_, i) => padX + i * stepX);

      // Baseline
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, baseY);
      ctx.lineTo(w - padX, baseY);
      ctx.stroke();

      // Arcs from selectedToken -> j
      const srcX = xs[selectedToken];
      weights.forEach((weight, j) => {
        if (weight < 0.03) return;
        const dstX = xs[j];
        ctx.save();
        ctx.strokeStyle = j === selectedToken ? inkMuted : accentQ;
        ctx.globalAlpha = Math.min(0.95, 0.12 + weight * 1.45);
        ctx.lineWidth = Math.max(1.2, weight * 9);

        if (j === selectedToken) {
          // Small self-loop
          ctx.beginPath();
          ctx.arc(srcX, baseY - 14, 11, 0.2 * Math.PI, 2.1 * Math.PI);
          ctx.stroke();
        } else {
          const midX = (srcX + dstX) / 2;
          const dist = Math.abs(dstX - srcX);
          const arcH = Math.min(baseY - 22, 28 + dist * 0.38);
          ctx.beginPath();
          ctx.moveTo(srcX, baseY);
          ctx.quadraticCurveTo(midX, baseY - arcH, dstX, baseY);
          ctx.stroke();
        }
        ctx.restore();

        // Weight label above significant targets
        if (weight >= 0.14 && j !== selectedToken) {
          const midX = (srcX + dstX) / 2;
          const dist = Math.abs(dstX - srcX);
          const arcH = Math.min(baseY - 22, 28 + dist * 0.38);
          ctx.fillStyle = accentQ;
          ctx.font = `600 10.5px ${cssVar("--font-mono")}`;
          ctx.textAlign = "center";
          ctx.fillText(`${Math.round(weight * 100)}%`, midX, baseY - arcH * 0.54 - 4);
        }
      });

      // Token dots & labels
      preset.tokens.forEach((word, i) => {
        const x = xs[i];
        const isSel = i === selectedToken;
        const isConv = sim.convStep[i] <= currentStep;

        ctx.beginPath();
        ctx.arc(x, baseY, isSel ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? accentQ : isConv ? accentEq : inkMuted;
        ctx.fill();

        ctx.fillStyle = isSel ? accentQ : ink;
        ctx.font = `${isSel ? "700" : "500"} 11px ${cssVar("--font-sans")}`;
        ctx.textAlign = "center";
        ctx.fillText(word.length > 8 ? word.slice(0, 7) + "…" : word, x, baseY + 18);
      });
    }

    function drawSparklines() {
      const preset = PRESETS[currentPresetKey];
      const N = preset.tokens.length;
      const { ctx, w, h } = setupHiDPI(sparkCanvas);
      ctx.clearRect(0, 0, w, h);

      const accentQ = cssVar("--accent-q");
      const accentEq = cssVar("--accent-eq");
      const border = cssVar("--border");
      const inkMuted = cssVar("--ink-muted");

      const padL = 30, padR = 14, padT = 14, padB = 22;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const maxVal = 0.45;

      const xFor = (t) => padL + ((t - 1) / (MAX_STEPS - 1)) * plotW;
      const yFor = (v) => padT + plotH * (1 - Math.min(maxVal, v) / maxVal);

      // Subtle grid lines
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      [0, 0.2, 0.4].forEach((val) => {
        const y = yFor(val);
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.font = `10px ${cssVar("--font-mono")}`;
        ctx.textAlign = "right";
        ctx.fillText(val.toFixed(1), padL - 5, y + 3);
      });

      // Threshold dashed line (epsilon)
      const yEps = yFor(EPS);
      ctx.save();
      ctx.strokeStyle = accentEq;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(padL, yEps);
      ctx.lineTo(w - padR, yEps);
      ctx.stroke();
      ctx.restore();

      // Current step vertical guide
      const curX = xFor(currentStep);
      ctx.save();
      ctx.strokeStyle = accentQ;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, padT);
      ctx.lineTo(curX, h - padB);
      ctx.stroke();
      ctx.restore();

      // Draw all non-selected token curves faintly
      for (let i = 0; i < N; i++) {
        if (i === selectedToken) continue;
        ctx.beginPath();
        for (let t = 1; t <= MAX_STEPS; t++) {
          const x = xFor(t);
          const y = yFor(sim.residuals[t - 1][i]);
          if (t === 1) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = inkMuted;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Draw selected token curve boldly
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = accentQ;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let t = 1; t <= MAX_STEPS; t++) {
        const x = xFor(t);
        const y = yFor(sim.residuals[t - 1][selectedToken]);
        if (t === 1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Current point dot
      const curY = yFor(sim.residuals[currentStep - 1][selectedToken]);
      ctx.beginPath();
      ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = sim.convStep[selectedToken] <= currentStep ? accentEq : accentQ;
      ctx.fill();
      ctx.restore();

      // X-axis step labels
      ctx.fillStyle = inkMuted;
      ctx.font = `10px ${cssVar("--font-mono")}`;
      ctx.textAlign = "center";
      [1, 4, 8, 12, 14].forEach((t) => {
        ctx.fillText(`t=${t}`, xFor(t), h - 6);
      });
    }

    function renderSandbox() {
      const preset = PRESETS[currentPresetKey];
      const N = preset.tokens.length;
      const A = sim.attns[currentStep - 1];

      stepLabel.textContent = `t = ${currentStep} / ${MAX_STEPS}`;
      alphaLabel.textContent = alpha.toFixed(2);
      betaLabel.textContent = beta.toFixed(1);
      selectedTokenName.textContent = `"${preset.tokens[selectedToken]}"`;
      arcStepNum.textContent = String(currentStep);

      // Update token chips
      let convergedCount = 0;
      const chips = tokenStrip.querySelectorAll(".token-chip");
      chips.forEach((chip, i) => {
        const isFrozen = sim.convStep[i] <= currentStep;
        if (isFrozen) convergedCount += 1;
        chip.classList.toggle("selected", i === selectedToken);
        chip.classList.toggle("frozen", isFrozen);
        const meta = chip.querySelector(".token-meta");
        meta.textContent = isFrozen ? `✓ t=${sim.convStep[i]}` : `Δ ${sim.residuals[currentStep - 1][i].toFixed(2)}`;
      });

      convergedSummary.textContent = `Converged tokens: ${convergedCount} / ${N}`;

      // Entropy & top target for selected token
      const row = A[selectedToken];
      const entropy = -row.reduce((s, p) => s + (p > 1e-9 ? p * Math.log2(p) : 0), 0);
      entropyBadge.textContent = `entropy: ${entropy.toFixed(2)} bits`;

      let topIdx = 0;
      let topVal = -1;
      row.forEach((v, j) => {
        if (j !== selectedToken && v > topVal) {
          topVal = v;
          topIdx = j;
        }
      });

      sandboxInsight.innerHTML = preset.explain(
        currentStep,
        preset.tokens[selectedToken],
        preset.tokens[topIdx],
        topVal,
        sim.convStep[selectedToken]
      );

      // Update heatmap cells
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      const cells = heatmapGrid.querySelectorAll(".hm-cell");
      cells.forEach((cell) => {
        const r = Number(cell.dataset.r);
        const c = Number(cell.dataset.c);
        const val = A[r][c];
        const alphaCol = Math.min(0.96, 0.06 + val * 1.35);
        cell.style.backgroundColor = isDark
          ? `rgba(96, 165, 250, ${alphaCol.toFixed(2)})`
          : `rgba(37, 99, 235, ${alphaCol.toFixed(2)})`;
        cell.style.outline = r === selectedToken ? "1.5px solid var(--accent-q)" : "none";
        cell.title = `${preset.tokens[r]} → ${preset.tokens[c]}: ${(val * 100).toFixed(1)}%`;
      });

      drawArcs();
      drawSparklines();
    }

    function recomputeAndRender() {
      sim = runFPSASimulation(PRESETS[currentPresetKey], alpha, beta);
      renderSandbox();
    }

    function stopAnim() {
      clearInterval(animTimer);
      animTimer = null;
      playBtn.textContent = "▶ Animate";
    }

    playBtn.addEventListener("click", () => {
      if (animTimer) {
        stopAnim();
        return;
      }
      if (currentStep >= MAX_STEPS) currentStep = 1;
      playBtn.textContent = "❚❚ Pause";
      animTimer = setInterval(() => {
        if (currentStep >= MAX_STEPS) {
          stopAnim();
          return;
        }
        currentStep += 1;
        stepSlider.value = String(currentStep);
        renderSandbox();
      }, 420);
    });

    stepSlider.addEventListener("input", () => {
      stopAnim();
      currentStep = Number(stepSlider.value);
      renderSandbox();
    });

    alphaSlider.addEventListener("input", () => {
      alpha = Number(alphaSlider.value);
      recomputeAndRender();
    });

    betaSlider.addEventListener("input", () => {
      beta = Number(betaSlider.value);
      recomputeAndRender();
    });

    presetButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        stopAnim();
        currentPresetKey = btn.dataset.preset;
        selectedToken = PRESETS[currentPresetKey].defaultFocus;
        currentStep = 1;
        stepSlider.value = "1";
        presetButtons.forEach((b) => b.classList.toggle("active", b === btn));
        buildTokensAndHeatmap();
        recomputeAndRender();
      });
    });

    buildTokensAndHeatmap();
    recomputeAndRender();
    redrawHooks.push(() => renderSandbox());
  }

  // --------------------------------------------------------------------------
  // 3. Act 3: 2D Phase Portrait & Contraction / Rank Collapse Explorer
  // --------------------------------------------------------------------------
  function initPhaseLab() {
    const canvas = document.getElementById("phaseCanvas");
    const rhoSlider = document.getElementById("rhoSlider");
    const rhoLabel = document.getElementById("rhoLabel");
    const alphaSlider = document.getElementById("phaseAlphaSlider");
    const alphaLabel = document.getElementById("phaseAlphaLabel");
    const vModeBtns = Array.from(document.querySelectorAll("#vModeSwitcher .seg-btn"));
    const regimeTitle = document.getElementById("regimeTitle");
    const regimeDesc = document.getElementById("regimeDesc");
    const phaseStepsVal = document.getElementById("phaseStepsVal");
    const phaseDistVal = document.getElementById("phaseDistVal");

    let vMode = "fixed"; // "fixed" | "unfixed"
    let rho = 0.72;
    let alpha = 0.80;
    let z0 = { x: -0.78, y: 0.56 };
    const zStar = { x: 0.34, y: -0.18 }; // Unique equilibrium anchored by V
    let dragging = false;

    const rotAngle = 0.62; // Spiral rotation angle of attention Jacobian

    function stepFixed(pt) {
      const dx = pt.x - zStar.x;
      const dy = pt.y - zStar.y;
      const c = Math.cos(rotAngle);
      const s = Math.sin(rotAngle);
      // Raw map f(z) = z* + rho * R(theta) * (z - z*)
      const fx = zStar.x + rho * (c * dx - s * dy);
      const fy = zStar.y + rho * (s * dx + c * dy);
      // Damped update: (1 - alpha) z + alpha f(z)
      return {
        x: (1 - alpha) * pt.x + alpha * fx,
        y: (1 - alpha) * pt.y + alpha * fy,
      };
    }

    function effectiveRho() {
      // |(1 - alpha) + alpha * rho * e^(i*rotAngle)|
      const re = 1 - alpha + alpha * rho * Math.cos(rotAngle);
      const im = alpha * rho * Math.sin(rotAngle);
      return Math.sqrt(re * re + im * im);
    }

    function drawPhase() {
      const { ctx, w, h } = setupHiDPI(canvas);
      ctx.clearRect(0, 0, w, h);

      const accentQ = cssVar("--accent-q");
      const accentV = cssVar("--accent-v");
      const accentEq = cssVar("--accent-eq");
      const accentWarn = cssVar("--accent-warn");
      const border = cssVar("--border");
      const inkMuted = cssVar("--ink-muted");
      const ink = cssVar("--ink");

      const cx = w / 2;
      const cy = h / 2;
      const scale = Math.min(w, h) * 0.42;

      const toScreen = (p) => ({ sx: cx + p.x * scale, sy: cy - p.y * scale });

      // Subtle coordinate axes
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(w, cy);
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();

      rhoLabel.textContent = rho.toFixed(2);
      alphaLabel.textContent = alpha.toFixed(2);

      if (vMode === "unfixed") {
        // Show 4 token vectors collapsing into the origin (rank collapse)
        const starts = [
          { x: -0.78, y: 0.62, label: "tok₁" },
          { x: 0.72, y: 0.58, label: "tok₂" },
          { x: -0.68, y: -0.60, label: "tok₃" },
          { x: 0.76, y: -0.52, label: "tok₄" },
        ];
        const colors = [accentQ, cssVar("--accent-k"), accentV, accentWarn];

        starts.forEach((st, idx) => {
          let p = { x: st.x, y: st.y };
          ctx.beginPath();
          const s0 = toScreen(p);
          ctx.moveTo(s0.sx, s0.sy);

          for (let k = 0; k < 14; k++) {
            // Without fixed V, repeated averaging pulls every token toward the identical mean vector (0,0)
            p = { x: p.x * 0.72, y: p.y * 0.72 };
            const sp = toScreen(p);
            ctx.lineTo(sp.sx, sp.sy);
          }
          ctx.strokeStyle = colors[idx];
          ctx.lineWidth = 2.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(s0.sx, s0.sy, 5, 0, Math.PI * 2);
          ctx.fillStyle = colors[idx];
          ctx.fill();

          ctx.fillStyle = ink;
          ctx.font = `600 11px ${cssVar("--font-mono")}`;
          ctx.fillText(st.label, s0.sx + 8, s0.sy - 6);
        });

        // Collapsed singularity at origin
        const orig = toScreen({ x: 0, y: 0 });
        ctx.beginPath();
        ctx.arc(orig.sx, orig.sy, 9, 0, Math.PI * 2);
        ctx.fillStyle = accentWarn;
        ctx.globalAlpha = 0.2;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(orig.sx, orig.sy, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = accentWarn;
        ctx.font = `600 11px ${cssVar("--font-sans")}`;
        ctx.textAlign = "center";
        ctx.fillText("Rank Collapse (all tokens identical)", orig.sx, orig.sy + 24);
        ctx.textAlign = "start";

        regimeTitle.textContent = "Rank Collapse (Unfixed V)";
        regimeTitle.style.color = "var(--accent-warn)";
        regimeDesc.textContent =
          "Without V anchored to layer input X, repeated attention averages token vectors into a single uniform representation, erasing token identity.";
        phaseStepsVal.textContent = "Collapsed";
        phaseDistVal.textContent = "rank → 1";
        return;
      }

      // Fixed-V vector field
      const eff = effectiveRho();
      const stable = eff < 0.995;

      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 1;
      for (let gx = -1.0; gx <= 1.01; gx += 0.28) {
        for (let gy = -0.8; gy <= 0.81; gy += 0.28) {
          const p = { x: gx, y: gy };
          const n = stepFixed(p);
          const dx = n.x - p.x;
          const dy = n.y - p.y;
          const mag = Math.sqrt(dx * dx + dy * dy) || 1;
          const len = Math.min(0.11, mag * 0.45);
          const p1 = toScreen(p);
          const p2 = toScreen({ x: p.x + (dx / mag) * len, y: p.y + (dy / mag) * len });
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Trajectory from z0
      const pts = [z0];
      let cur = { ...z0 };
      let convStep = null;
      for (let k = 1; k <= 26; k++) {
        cur = stepFixed(cur);
        pts.push(cur);
        const dist = Math.hypot(cur.x - zStar.x, cur.y - zStar.y);
        if (convStep === null && dist < 0.025) convStep = k;
        if (dist > 4.5) break;
      }

      // Draw trajectory line
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const sp = toScreen(p);
        if (idx === 0) ctx.moveTo(sp.sx, sp.sy);
        else ctx.lineTo(sp.sx, sp.sy);
      });
      ctx.strokeStyle = stable ? accentQ : accentWarn;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Iterate dots
      pts.forEach((p, idx) => {
        if (idx > 16) return;
        const sp = toScreen(p);
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, idx === 0 ? 6.5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? accentQ : stable ? accentQ : accentWarn;
        ctx.fill();
      });

      // Fixed-point target Z* anchored by V
      const sStar = toScreen(zStar);
      ctx.beginPath();
      ctx.arc(sStar.sx, sStar.sy, 11, 0, Math.PI * 2);
      ctx.fillStyle = accentEq;
      ctx.globalAlpha = 0.18;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(sStar.sx, sStar.sy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = accentEq;
      ctx.fill();

      ctx.fillStyle = accentEq;
      ctx.font = `700 12px ${cssVar("--font-mono")}`;
      ctx.fillText("Z* (anchored by V)", sStar.sx + 10, sStar.sy + 4);

      const s0 = toScreen(z0);
      ctx.fillStyle = accentQ;
      ctx.font = `700 12px ${cssVar("--font-mono")}`;
      ctx.fillText("Z₀", s0.sx - 18, s0.sy - 10);

      // Update regime readout
      const lastPt = pts[pts.length - 1];
      const finalDist = Math.hypot(lastPt.x - zStar.x, lastPt.y - zStar.y);

      if (stable) {
        regimeTitle.textContent = `Contractive Regime (ρ_eff = ${eff.toFixed(2)} < 1)`;
        regimeTitle.style.color = "var(--accent-eq)";
        regimeDesc.textContent =
          rho >= 1
            ? "Raw map ρ ≥ 1 would diverge on its own, but damping α shrinks the effective contraction rate below 1 and restores equilibrium!"
            : "Every starting state Z₀ spirals smoothly into the unique fixed point Z* anchored by V.";
        phaseStepsVal.textContent = convStep ? `${convStep} steps` : "> 26 steps";
        phaseDistVal.textContent = finalDist.toFixed(3);
      } else {
        regimeTitle.textContent = `Divergent Regime (ρ_eff = ${eff.toFixed(2)} ≥ 1)`;
        regimeTitle.style.color = "var(--accent-warn)";
        regimeDesc.textContent =
          "The operator expands faster than it contracts — iterates spiral away. Try lowering damping α to stabilize the loop!";
        phaseStepsVal.textContent = "Does not settle";
        phaseDistVal.textContent = finalDist > 3 ? "∞ (diverging)" : finalDist.toFixed(2);
      }
    }

    function updateZ0FromEvent(e) {
      if (vMode !== "fixed") return;
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const scale = Math.min(rect.width, rect.height) * 0.42;
      z0 = {
        x: Math.max(-1.05, Math.min(1.05, (x - rect.width / 2) / scale)),
        y: Math.max(-0.95, Math.min(0.95, (rect.height / 2 - y) / scale)),
      };
      drawPhase();
    }

    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
      updateZ0FromEvent(e);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (dragging) updateZ0FromEvent(e);
    });
    canvas.addEventListener("pointerup", () => {
      dragging = false;
    });

    rhoSlider.addEventListener("input", () => {
      rho = Number(rhoSlider.value);
      drawPhase();
    });
    alphaSlider.addEventListener("input", () => {
      alpha = Number(alphaSlider.value);
      drawPhase();
    });

    vModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        vMode = btn.dataset.vmode;
        vModeBtns.forEach((b) => b.classList.toggle("active", b === btn));
        drawPhase();
      });
    });

    drawPhase();
    redrawHooks.push(drawPhase);
  }

  // --------------------------------------------------------------------------
  // 4. Act 4: O(1) Memory Comparator
  // --------------------------------------------------------------------------
  function initMemoryLab() {
    const slider = document.getElementById("memDepthSlider");
    const depthLabel = document.getElementById("memDepthLabel");
    const bpttBadge = document.getElementById("bpttBadge");
    const bpttBlocks = document.getElementById("bpttBlocks");
    const implicitBlocks = document.getElementById("implicitBlocks");
    const savingsText = document.getElementById("memSavingsText");

    function renderMem() {
      const T = Number(slider.value);
      depthLabel.textContent = `T = ${T} ${T === 1 ? "step" : "steps"}`;
      bpttBadge.textContent = `O(T) · ${T}× stored`;
      savingsText.textContent = T === 1 ? "Same at T = 1" : `${T}× activation memory saved`;

      bpttBlocks.innerHTML = "";
      for (let i = 1; i <= T; i++) {
        const el = document.createElement("div");
        el.className = "mem-block bptt";
        el.textContent = String(i);
        el.title = `Stored activation Z_${i}`;
        bpttBlocks.appendChild(el);
      }

      implicitBlocks.innerHTML = "";
      const ghostCount = Math.min(T - 1, 10);
      for (let i = 1; i <= ghostCount; i++) {
        const g = document.createElement("div");
        g.className = "mem-block ghost";
        g.textContent = String(i);
        g.title = `Discarded forward iterate Z_${i} (no_grad)`;
        implicitBlocks.appendChild(g);
      }
      if (T - 1 > ghostCount) {
        const dots = document.createElement("div");
        dots.className = "mem-block ghost";
        dots.textContent = "…";
        implicitBlocks.appendChild(dots);
      }
      const eq = document.createElement("div");
      eq.className = "mem-block implicit";
      eq.textContent = "Z* (only 1× stored)";
      implicitBlocks.appendChild(eq);
    }

    slider.addEventListener("input", renderMem);
    renderMem();
  }

  // --------------------------------------------------------------------------
  // 5. Act 5: Results Tab Switcher, Vision Patch Grid, & BibTeX Copy
  // --------------------------------------------------------------------------
  function initResultsAndBib() {
    const tabs = Array.from(document.querySelectorAll("#resultsTabs .seg-btn"));
    const panels = Array.from(document.querySelectorAll(".result-panel"));

    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = `panel-${btn.dataset.tab}`;
        tabs.forEach((t) => t.classList.toggle("active", t === btn));
        panels.forEach((p) => p.classList.toggle("active", p.id === target));
      });
    });

    // Illustrative 8x8 Vision Patch Grid (background: 2-3 iters, boundary: 9-14 iters)
    const patchGrid = document.getElementById("visionPatchGrid");
    const patchMap = [
      [2, 2, 2, 2, 3, 2, 2, 2],
      [2, 2, 3, 8, 10, 4, 2, 2],
      [2, 3, 11, 13, 12, 9, 3, 2],
      [2, 4, 12, 5, 6, 14, 4, 2],
      [2, 3, 10, 6, 5, 13, 3, 2],
      [2, 2, 9, 12, 11, 10, 2, 2],
      [2, 2, 3, 5, 4, 3, 2, 2],
      [2, 2, 2, 2, 2, 2, 2, 2],
    ];

    function renderVisionGrid() {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      patchGrid.innerHTML = "";
      patchMap.flat().forEach((iters) => {
        const cell = document.createElement("div");
        cell.className = "patch-cell";
        cell.textContent = String(iters);
        const intensity = (iters - 2) / 12;
        if (iters <= 3) {
          cell.style.backgroundColor = isDark
            ? "rgba(52, 211, 153, 0.16)"
            : "rgba(5, 150, 105, 0.13)";
          cell.style.color = "var(--accent-eq)";
        } else {
          const alphaC = 0.2 + intensity * 0.65;
          cell.style.backgroundColor = isDark
            ? `rgba(96, 165, 250, ${alphaC.toFixed(2)})`
            : `rgba(37, 99, 235, ${alphaC.toFixed(2)})`;
          cell.style.color = intensity > 0.55 ? "#ffffff" : "var(--ink)";
        }
        cell.title = `Patch converged in ${iters} iterations`;
        patchGrid.appendChild(cell);
      });
    }
    renderVisionGrid();
    redrawHooks.push(renderVisionGrid);

    // Copy BibTeX
    const copyBtn = document.getElementById("copyBibBtn");
    const bibBlock = document.getElementById("bibtexBlock");
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(bibBlock.innerText.trim());
        copyBtn.textContent = "Copied ✓";
        setTimeout(() => {
          copyBtn.textContent = "Copy BibTeX";
        }, 1800);
      } catch {
        copyBtn.textContent = "Select & Copy";
      }
    });
  }

  // --------------------------------------------------------------------------
  // Boot & Resize Handling
  // --------------------------------------------------------------------------
  window.addEventListener("DOMContentLoaded", () => {
    initChrome();
    initArchDemo();
    initSandbox();
    initPhaseLab();
    initMemoryLab();
    initResultsAndBib();
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => redrawHooks.forEach((fn) => fn()), 120);
  });
})();

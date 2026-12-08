# AI Visualization Engineer — reference

## Architecture families → visual vocabulary

| Family | Core glyphs | Must-show math |
|--------|-------------|----------------|
| MLP / backprop | layered nodes, weight edges | σ(Wx+b); ∂L/∂W |
| Gradient descent | loss landscape + cursor | θ ← θ − η∇L |
| CNN | feature maps, kernels | conv sum; channel stack |
| Transformer / LLM | tokens, QKV, heatmaps | softmax(QKᵀ/√dₖ)V |
| Embeddings / tok | id table, vectors | lookup + PE |
| RL | agent, env, reward | Gₜ / Q / policy (named) |
| Diffusion | noise schedule, denoise steps | xₜ formula family |
| Agents | plan/tool/loop | state machine; no fake memory |

## Toy Transformer fixture

```json
{
  "conceptId": "transformer-minilm-demo",
  "level": "intermediate",
  "tokenizer": "whitespace",
  "text": "cat sat mat",
  "tokens": ["cat", "sat", "mat"],
  "ids": [1, 2, 3],
  "shapes": {
    "seq": 3,
    "d_model": 8,
    "n_head": 2,
    "d_k": 4,
    "d_ff": 16,
    "vocab": 32
  },
  "positionalEncoding": "sin_cos",
  "normOrder": "pre_ln",
  "beats": [
    "tokenize",
    "embed",
    "positional",
    "self_attn_single_head",
    "multi_head_merge",
    "ffn_residual",
    "logits_next_token"
  ],
  "interactive": ["focusToken", "headIndex", "temperature", "step"],
  "seed": 0,
  "approximations": ["1 layer", "no dropout", "tiny dims", "no real pretrained weights"]
}
```

### Attention validation

For each head / row `i`: `sum_j α_ij ≈ 1` (tol `1e-6`).  
Scores use the same Q,K as drawn matrices.  
`d_k` in HUD equals `d_model / n_head` unless multi-query variant is declared.

## Forward / backward MLP micro-demo

```text
shapes: x∈R^2 → h∈R^3 → y∈R^1
forward: h=relu(W1 x+b1); y=W2 h+b2
loss: (y-y*)^2
backward: numeric or analytic ∂L/∂W; one GD step
tests: finite-diff gradient check on W1[0,0] within 1e-4
```

## Diffusion honesty

- Name schedule (linear / cosine) and whether latent or pixel.  
- Show forward noise then reverse for **one** seeded sample.  
- Do not claim “stable diffusion weights” unless loading real tensors (usually out of scope).

## RL honesty

- Define S, A, R, transition (gridworld ok).  
- Plot episodic return from the actual env loop.  
- Label policy on-policy vs replay if used.

## Comparison template

| Axis | Arch A | Arch B |
|------|--------|--------|
| Parallelism over seq | … | … |
| Inductive bias | … | … |
| Demo metric on shared task | … | … |

## Level guidelines

| Level | Show | Avoid |
|-------|------|-------|
| beginner | block diagram, 1 head attn heatmap, intuition | full Jacobian |
| intermediate | shapes, QKV mats, PE formula | production kernels |
| research | cited variants, complexity, ablations | unsourced SOTA claims |

## MathBits extension pattern

1. Pure demo forward (fixed seed/weights) + unit tests  
2. Map tensors → board frames (heatmaps as cells/graph; GD via existing `gradient`)  
3. Optional new `AlgorithmVizKind` / sim only if free-produce topics should hit it  
4. Topic-first detection — do not let `graphs-ml` niche steal non-ML titles  
5. Export via `algorithm-video-creator`; lab controls via `algorithm-animator` clock  

## Validation report template

```markdown
### Technical validation
- Level / approximations: …
- Shapes: …
- Attention row sums: …
- Next-token / GD identity checks: …
- Pass/fail: …
```

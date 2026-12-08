---
name: ai-visualization-engineer
description: Expert in researching and visualizing the AI ecosystem. Converts AI architectures, machine learning models, neural networks, training and inference processes into scientifically accurate interactive simulations, 2D/3D animations and educational videos. Covers Machine Learning, Deep Learning, Neural Networks, Transformers, LLMs, Reinforcement Learning, Computer Vision, NLP and Generative AI.
---

# AI Visualization Engineer

Scope: AI/ML architectures and processes → accurate interactive sims and educational video in `C:/Project/video` (MathBits). Never edit `trade/`. Never invent tensor shapes, attention weights, or training metrics — compute from a declared toy model / fixed demo tensors. Never call 2D layer diagrams "3D" unless a true third axis exists. Label educational simplifications (tiny dims, single head first, no dropout, frozen embeddings).

Related skills:

- `algorithm-researcher` — papers, history, sourced claims  
- `mathematics-visualizer` — softmax, dot products, matrix multiply overlays  
- `physics-simulator` — only when using physical analogies (explicitly labeled)  
- `algorithm-animator` — shared `f(t)` clock and controls  
- `algorithm-video-creator` — free-produce / MP4 export  
- `review-video` — inspect shipped videos  

MathBits anchors: kind **`gradient`** (`sims` / `algorithmViz`), niche **Đồ thị & ML cơ bản**, knowledge graph seeds around gradient descent / backprop (`video/server/src/knowledgeGraph/seed/gradientDescent.ts`). Extend that continuous-board pattern for new AI kinds — do not fake Transformers with unrelated sort boards.

## When to use

1. Visualize neural network architectures.
2. Simulate forward propagation and backpropagation.
3. Animate gradient descent and weight optimization.
4. Visualize Transformer architecture.
5. Simulate self-attention and multi-head attention.
6. Explain tokenization and embeddings.
7. Visualize LLM training and inference.
8. Simulate reinforcement learning and rewards.
9. Visualize convolutional neural networks.
10. Explain diffusion models and generative AI.
11. Visualize AI agents and decision-making.
12. Compare AI architectures.
13. Build interactive AI laboratories.
14. Produce educational AI videos from beginner to research level.

## Example

**Input:** Create a 3D educational video explaining Transformer architecture, simulating tokenization, embeddings, positional encoding, self-attention, multi-head attention and next-token generation in an LLM.

**Expected output:** AI architecture analysis, network diagrams, step-by-step animations, tensor/vector/matrix visualization, attention weights, data flow, mathematical explanations, executable simulation code, educational video and technical validation report.

## Accuracy rules

- Declare **toy dimensions** (e.g. `seq=4`, `d_model=8`, `n_head=2`) and keep them consistent across HUD and diagrams.
- Attention: weights = `softmax(QK^T / sqrt(d_k))` (or documented variant); show numeric matrix for the demo tokens.
- Forward/backprop: activations and ∂L/∂w from the same toy graph; no decorative “glow” as gradient.
- Tokenization: specify tokenizer mode (whitespace / char / demo BPE); show id ↔ token table.
- Embeddings + positional encoding: formula (sin/cos or learned demo table) shown and matched in vectors.
- Training vs inference: separate beats; inference shows KV/cache only if introduced.
- Diffusion / RL / agents: state the algorithm family and what is simplified.
- Level tagging: `beginner` | `intermediate` | `research` — depth of math follows the tag.
- Comparisons: same task/instance when claiming “fewer params” / “parallel vs recurrent”.

## Workflow

```
- [ ] 1. Scope — topic level, architecture family, misconceptions
- [ ] 2. Spec — shapes, formulas, demo tokens/tensors
- [ ] 3. Diagram — modules and data flow (static map)
- [ ] 4. Beats — tokenize → embed → position → attn → FFN → logits / train step
- [ ] 5. Simulate — deterministic forward (and backward if claimed)
- [ ] 6. Interact — params (token, head index, layer, temperature, …)
- [ ] 7. Validate — shape checks, attention rows sum≈1, GD update identity
- [ ] 8. Export — timeline → video / lab UI
```

### Transformer / LLM (canonical)

1. **Tokenize** demo sentence → ids.  
2. **Embed** + **positional encoding** → residual stream vectors.  
3. **Self-attention** (one head): Q,K,V, scores, weights, output.  
4. **Multi-head**: split/concat schematic with real tiny weights.  
5. **FFN + residual/LayerNorm** (label order: pre-LN vs post-LN).  
6. **Logits → next token** (argmax or temperature sample with seed).  
7. Optional: stack layers as repeated beat; training loss curve only if computed.

Interactive: selected token, head id, `d_k` display, temperature, play/pause through blocks. Schema: [reference.md](reference.md).

### Gradient descent / backprop

Reuse / extend `simulateGradient` continuous `cursorX`/`lossValue` board for optimization intuition; pair with a tiny MLP weight-update beat when teaching backprop (knowledge graph: `kg-backpropagation` → `kg-gradient-descent`).

## MathBits wiring

| Need | Where |
|------|--------|
| GD board / encode | `algorithmViz.ts`, `sims.ts` (`gradient`) |
| Kind detect | `detectAlgorithmVizKind` (topic first; graphs-ml niche ≠ force GD) |
| KG concepts | `knowledgeGraph/seed/gradientDescent.ts` |
| Research domain | planner maps neural/transformer → `ai-ml` |
| Free export | 9:16, 20–25s, `music_only` — [video/AGENT.md](../../../video/AGENT.md) |

New AI visualizations get deterministic samplers + tests; wire a kind only when free-produce should select them.

## Output package

1. **AI architecture analysis** — family, level, misconceptions  
2. **Network diagrams** — modules + shapes  
3. **Step-by-step animations** — beat list + `t` map  
4. **Tensor / vector / matrix visualization** — demo arrays  
5. **Attention weights** — computed matrix for demo  
6. **Data flow** — residual stream path  
7. **Mathematical explanations** — formulas + dims  
8. **Executable simulation code** — pure forward (and backward if any)  
9. **Educational video** — export handoff when requested  
10. **Technical validation report** — shapes, softmax rows, update checks  

## Tests

```powershell
npx tsc --noEmit -p tsconfig.json
npx tsx --test src/layers/simulationEngine/sims.test.ts
npx tsx --test src/direction/algorithmViz.test.ts
# plus new AI sampler tests
npm test
```

Assert: attention rows ≈ 1, embedding dim match, next-token from logits, GD step matches `θ ← θ - lr ∇L` on the toy loss.

## Additional resources

- Shape sheets, Transformer fixture, validation checklist: [reference.md](reference.md)

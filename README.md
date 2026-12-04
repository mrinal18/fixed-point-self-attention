# Closing the Loop with Fixed-Point Self-Attention

[![arXiv](https://img.shields.io/badge/arXiv-2611.40535-b31b1b.svg)](https://arxiv.org/abs/2611.40535)
[![NeurIPS 2026](https://img.shields.io/badge/NeurIPS-2026-4b44ce.svg)](https://arxiv.org/abs/2611.40535)
[![Interactive Blog](https://img.shields.io/badge/Interactive%20Blog-Explore-059669.svg)](https://mrinal18.github.io/fixed-point-self-attention/)

Official PyTorch implementation for **[Closing the Loop with Fixed-Point Self-Attention](https://arxiv.org/abs/2611.40535)** (NeurIPS 2026) by **Mrinal Mathur**, **Barak A. Pearlmutter**, and **Sergey Plis**.

👉 **Interactive Visual Explainer:** [mrinal18.github.io/fixed-point-self-attention](https://mrinal18.github.io/fixed-point-self-attention/)

---

## Overview

In a standard Transformer layer, self-attention runs once: queries examine keys, select values, and move on. **Fixed-Point Self-Attention (FPSA)** closes this loop *within* a single attention block by iterating the attention state until it stabilizes at an equilibrium:

$$Z^* = f(Z^*)$$

- **Fixed Values, Evolving Queries & Keys:** Values $V = X W_V$ are computed once from the layer input and held fixed to anchor token identity and prevent rank collapse, while $Q_t = Z_t W_Q$ and $K_t = Z_t W_K$ are recomputed from the evolving state $Z_t$.
- **Zero Extra Parameters:** Drop-in replacement for standard Multi-Head Self-Attention with exact parameter parity and pretrained weight compatibility.
- **Adaptive Computation Depth:** Simple inputs stabilize in 2–3 iterations, while complex or ambiguous inputs naturally refine deeper — with no auxiliary halting network.
- **Constant $O(1)$ Backward Memory:** Uses implicit differentiation (adjoint / phantom gradients) directly at $Z^*$ instead of storing intermediate unrolled activations.
- **Modest Compute Overhead:** Iterating *only* attention (not full Transformer blocks) keeps a median of 3–6 steps per layer at ~1.6× GFLOPs and 1.3×–1.4× wall-clock time vs. a scale-matched BERT-Base baseline.

### Headline Results
- **Language Encoders:** **+10.1 avg** gain on GLUE and **+15.1 F1** improvement on SQuAD over scale-matched reproduced baselines.
- **Vision & Multimodal:** Consistent gains across Vision (e.g., ViT) and Vision-Language benchmarks.
- **7B Decoder-Only LLMs:** Transfers cleanly to 7B pretrained models under matched LoRA fine-tuning.

---

## Repository Structure

| Path | Description |
| :--- | :--- |
| `src/model.py`, `src/adjoint.py` | Core `FPSAAttention`, `IteratedAttention`, `RoPE`, `BertEncoder`, and Neumann-RBP implicit gradient module |
| `src/fpsa_prime/` | **FPSA-Prime** — attention-level recurrence with residual scratchpad, equilibrium/fixed-unroll forward modes, and implicit/BPTT/one-step backward modes ([docs/FPSA-Prime.md](docs/FPSA-Prime.md)) |
| `src/fpsa_r/` | **FPSA-R** — joint two-level equilibrium, Anderson/GMRES implicit differentiation, and spectral contraction control for looped reasoning ([docs/FPSA-R.md](docs/FPSA-R.md)) |
| `experiments/fpsa_prime/` | Controlled comparisons and portable numerical verification for FPSA-Prime |
| `experiments/reasoning/` | Reasoning benchmarks, mechanism suite, and analysis scripts for FPSA-R |
| `experiments/sudoku_ablation/` | Spatial FPSA Sudoku ablation experiments |
| `notebooks/FPSA_Prime_Verification.ipynb` | Standalone verification notebook for FPSA-Prime |
| `scripts/` | End-to-end training, pretraining/fine-tuning, and ablation scripts |
| `tests/` | Unit tests verifying architectural, solver, and implicit-gradient invariants |

---

## Quickstart

### 1. Install Dependencies
```bash
pip install torch numpy pandas matplotlib pytest
```

### 2. Run Verification Tests
```bash
python -m pytest tests/ -q
```

### 3. Run FPSA-Prime Controlled Comparison
```bash
python -m experiments.fpsa_prime.controlled_compare \
  --family prime \
  --arch fpsa_prime \
  --task maze \
  --maze_size 5
```

### 4. Run FPSA-R Mechanism & Reasoning Experiments
```bash
python experiments/reasoning/mechanism.py   # mechanism experiments (minutes, CPU)
./scripts/run_all_fpsa_r.sh                 # full comparison grid
python experiments/reasoning/analyze.py     # tables + figures
```

---

## Documentation

- **[docs/FPSA-Prime.md](docs/FPSA-Prime.md)** — FPSA-Prime architecture, forward vs. backward semantics, solvers, and verification details.
- **[docs/FPSA-R.md](docs/FPSA-R.md)** — Joint two-level equilibrium, implicit differentiation fidelity, contraction control, and reasoning results.

---

## Citation

If you find this paper or codebase useful, please cite:

```bibtex
@inproceedings{mathur2026closing,
  title     = {Closing the Loop with Fixed-Point Self-Attention},
  author    = {Mathur, Mrinal and Pearlmutter, Barak A. and Plis, Sergey},
  booktitle = {Advances in Neural Information Processing Systems (NeurIPS)},
  year      = {2026},
  eprint    = {2611.40535},
  archivePrefix = {arXiv}
}
```

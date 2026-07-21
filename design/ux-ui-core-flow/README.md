# Core UX/UI Flow Diagrams

This directory contains source-driven diagrams used by
`docs/核心作钓UXUI页面图谱与信息层级-v0.1.md`.

## Source of truth

- `diagram-source/core-flow.json`: nodes, groups, edges, labels, and semantic styles.
- `scripts/generate_d2.py`: generates D2, SVG, and PNG outputs.
- `scripts/validate_diagram.py`: checks required nodes, causal edges, the active-fight isolation rule, and output files.
- `generated/`: reproducible render outputs; do not hand-edit the `.d2`, `.svg`, or `.png` files.

## Regenerate

The generator expects D2 at `.bin/d2` or on `PATH`, plus the bundled Codex Node.js runtime with `sharp`.

```bash
python3 design/ux-ui-core-flow/scripts/generate_d2.py
python3 design/ux-ui-core-flow/scripts/validate_diagram.py
```

If the bundled runtime moves, set `CODEX_BUNDLED_NODE` and
`CODEX_BUNDLED_NODE_MODULES`. To use another D2 binary, set
`BUFFETFISHING_D2_BIN`.

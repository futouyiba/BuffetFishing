#!/usr/bin/env python3
"""Generate reproducible D2 diagrams from JSON source."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "diagram-source" / "core-flow.json"
GENERATED = ROOT / "generated"
DEFAULT_CODEX_RUNTIME = Path(
    "/Users/songfu/.cache/codex-runtimes/codex-primary-runtime/dependencies"
)

PALETTE = {
    "planning": ("#F7F3E8", "#9A7B3F", 2),
    "attempt": ("#E7EEF8", "#315A8A", 3),
    "outcome": ("#EAF5EC", "#36734A", 2),
    "support": ("#F2F3F5", "#7A8088", 1),
    "screen": ("#FFFFFF", "#46515E", 2),
    "decision": ("#FFF2D9", "#B36A18", 3),
    "evidence": ("#EAF5F4", "#2F7773", 2),
    "anchor": ("#FFF0D6", "#B35A00", 3),
    "constraint": ("#FFF4F2", "#B14A3C", 2),
    "primary": ("#E8F0FC", "#2F5F98", 3),
    "secondary": ("#F4F7FA", "#6E7C8C", 2),
    "debug": ("#F6F3F8", "#7B6585", 1),
    "source": ("#E9F2FC", "#386C9D", 2),
    "adapter": ("#FFF1D8", "#A86612", 3),
    "gap": ("#FFF1EF", "#B64C3E", 2),
}


def q(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def style(kind: str, dashed: bool = False) -> str:
    fill, stroke, width = PALETTE.get(kind, PALETTE["screen"])
    parts = [
        f'style.fill: "{fill}"',
        f'style.stroke: "{stroke}"',
        f"style.stroke-width: {width}",
        'style.border-radius: 8',
        'style.font-color: "#1F2933"',
    ]
    if dashed or kind in {"gap", "debug", "constraint"}:
        parts.append("style.stroke-dash: 5")
    return "; ".join(parts)


def node_line(node: dict, indent: str = "") -> str:
    return f'{indent}{node["id"]}: {q(node["label"])} {{ {style(node.get("kind", "screen"))} }}'


def group_lines(group: dict) -> list[str]:
    lines = [
        f'{group["id"]}: {q(group["label"])} {{',
        f'  direction: {group.get("direction", "down")}',
        f'  {style(group.get("kind", "support"))}',
    ]
    for node in group.get("nodes", []):
        lines.append(node_line(node, "  "))
    lines.append("}")
    return lines


def edge_line(edge: dict) -> str:
    dashed = edge.get("dashed", False)
    color = "#8A6A5B" if dashed else "#3D556F"
    attrs = [f'style.stroke: "{color}"', "style.stroke-width: 2"]
    if dashed:
        attrs.append("style.stroke-dash: 5")
    return (
        f'{edge["from"]} -> {edge["to"]}: {q(edge.get("label", ""))} '
        f'{{ {"; ".join(attrs)} }}'
    )


def render(source: Path, stem: str) -> None:
    d2_path = Path(
        os.environ.get("BUFFETFISHING_D2_BIN", "")
        or shutil.which("d2")
        or ROOT.parents[1] / ".bin" / "d2"
    )
    if not d2_path.exists():
        raise RuntimeError("d2 CLI not found")
    svg = GENERATED / f"{stem}.svg"
    png = GENERATED / f"{stem}.png"
    common = [str(d2_path), "--layout", "elk", "--theme", "0", "--pad", "48"]
    subprocess.run([*common, str(source), str(svg)], check=True)
    node_path = Path(
        os.environ.get("CODEX_BUNDLED_NODE", "")
        or DEFAULT_CODEX_RUNTIME / "node" / "bin" / "node"
    )
    node_modules = Path(
        os.environ.get("CODEX_BUNDLED_NODE_MODULES", "")
        or DEFAULT_CODEX_RUNTIME / "node" / "node_modules"
    )
    if not node_path.exists() or not node_modules.exists():
        raise RuntimeError("bundled Node.js + sharp runtime not found")
    env = os.environ.copy()
    env["NODE_PATH"] = str(node_modules)
    subprocess.run(
        [str(node_path), str(ROOT / "scripts" / "render_svg_to_png.cjs"), str(svg), str(png)],
        check=True,
        env=env,
    )


def main() -> int:
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    GENERATED.mkdir(exist_ok=True)

    for diagram in data["diagrams"]:
        lines = [
            f'direction: {diagram.get("direction", "down")}',
            "vars: {",
            "  d2-config: { sketch: false }",
            "}",
            "",
            f'title: {q(diagram["title"])} {{ {style("anchor")} }}',
            "",
        ]
        for group in diagram.get("groups", []):
            lines.extend(group_lines(group))
            lines.append("")
        for note in diagram.get("notes", []):
            lines.append(node_line(note))
        lines.append("")
        groups = diagram.get("groups", [])
        if groups:
            lines.append(f'title -> {groups[0]["id"]} {{ style.opacity: 0 }}')
        lines.extend(edge_line(edge) for edge in diagram.get("edges", []))
        out = GENERATED / f'{diagram["name"]}.d2'
        out.write_text("\n".join(lines) + "\n", encoding="utf-8")
        render(out, diagram["name"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

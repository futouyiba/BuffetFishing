#!/usr/bin/env python3
"""Validate required UX nodes, edges, and generated render outputs."""

from __future__ import annotations

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "diagram-source" / "core-flow.json"
GENERATED = ROOT / "generated"

REQUIRED_BY_DIAGRAM = {
    "01-core-journey": {
        "nodes": {"discover.water", "discover.venue", "discover.plan", "attempt.waiting", "attempt.bite", "attempt.fight", "learn.settle", "learn.next"},
        "edges": {("discover.plan", "attempt.waiting"), ("attempt.bite", "attempt.fight"), ("attempt.fight", "learn.settle")},
    },
    "02-screen-information-priority": {
        "nodes": {"p0.map", "p0.plan", "p0.fight", "p0.settle", "p2.fight"},
        "edges": {("questions.qfight", "p0.fight"), ("p0.fight", "p1.fight"), ("p1.fight", "p2.fight")},
    },
    "03-feishu-to-ui-map": {
        "nodes": {"v3.weight", "master.formula", "master.quality", "master.daily", "adapter.snapshot", "adapter.gaps", "ui.fight", "ui.settle"},
        "edges": {("v3.weight", "adapter.snapshot"), ("master.formula", "adapter.snapshot"), ("adapter.viewmodel", "ui.fight")},
    },
}


def collect_nodes(diagram: dict) -> set[str]:
    nodes = {note["id"] for note in diagram.get("notes", [])}
    for group in diagram.get("groups", []):
        nodes.add(group["id"])
        nodes.update(f'{group["id"]}.{node["id"]}' for node in group.get("nodes", []))
    nodes.add("title")
    return nodes


def main() -> int:
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    diagrams = {diagram["name"]: diagram for diagram in data["diagrams"]}
    assert set(REQUIRED_BY_DIAGRAM).issubset(diagrams), "missing required diagrams"

    for name, requirements in REQUIRED_BY_DIAGRAM.items():
        diagram = diagrams[name]
        nodes = collect_nodes(diagram)
        edges = {(edge["from"], edge["to"]) for edge in diagram.get("edges", [])}
        assert requirements["nodes"].issubset(nodes), f"{name}: missing nodes {requirements['nodes'] - nodes}"
        assert requirements["edges"].issubset(edges), f"{name}: missing edges {requirements['edges'] - edges}"

        for source, target in edges:
            assert source in nodes, f"{name}: unknown edge source {source}"
            assert target in nodes, f"{name}: unknown edge target {target}"

        for suffix in (".d2", ".svg", ".png"):
            output = GENERATED / f"{name}{suffix}"
            assert output.exists() and output.stat().st_size > 0, f"missing output {output}"

    forbidden = ("attempt.fight", "support.daily")
    journey_edges = {(edge["from"], edge["to"]) for edge in diagrams["01-core-journey"]["edges"]}
    assert forbidden not in journey_edges, "daily system must not interrupt an active fight"
    print("validated 3 diagrams: required nodes, causal edges, isolation rule, and render outputs")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

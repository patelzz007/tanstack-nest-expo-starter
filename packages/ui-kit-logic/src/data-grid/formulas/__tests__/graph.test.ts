import { describe, expect, it } from "vite-plus/test";

import { orderFormulaEvaluation, type FormulaEvaluationStep } from "../graph";

/** Orders a graph given as node → precedents. */
function order(graph: Readonly<Record<string, readonly string[]>>): FormulaEvaluationStep[] {
  const edges = new Map(Object.entries(graph));
  return orderFormulaEvaluation(edges.keys(), (node) => edges.get(node) ?? []);
}

describe("orderFormulaEvaluation", () => {
  it("puts every node after the nodes it depends on", () => {
    expect(order({ c: ["b"], b: ["a"], a: [] })).toEqual([
      { kind: "evaluate", node: "a" },
      { kind: "evaluate", node: "b" },
      { kind: "evaluate", node: "c" },
    ]);
  });

  it("visits shared precedents once", () => {
    const steps = order({ d: ["b", "c"], b: ["a"], c: ["a"], a: [] });
    expect(steps.map((step) => (step.kind === "evaluate" ? step.node : "cycle"))).toEqual(["a", "b", "c", "d"]);
  });

  it("groups a cycle into one step, after what it reads and before what reads it", () => {
    const steps = order({ out: ["x"], x: ["y", "base"], y: ["x"], base: [] });
    expect(steps).toEqual([
      { kind: "evaluate", node: "base" },
      { kind: "cycle", nodes: ["y", "x"] },
      { kind: "evaluate", node: "out" },
    ]);
  });

  it("treats a node that depends on itself as a cycle", () => {
    expect(order({ a: ["a"] })).toEqual([{ kind: "cycle", nodes: ["a"] }]);
  });

  it("handles a chain far longer than the call stack allows", () => {
    const length = 200_000;
    const steps = orderFormulaEvaluation(
      Array.from({ length }, (_, index) => String(index)),
      (node) => (node === "0" ? [] : [String(Number(node) - 1)]),
    );
    expect(steps).toHaveLength(length);
    expect(steps.at(-1)).toEqual({ kind: "evaluate", node: String(length - 1) });
  });
});

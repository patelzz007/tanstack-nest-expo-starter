// The order in which formula cells are worked out, and which of them form a cycle. Tarjan's strongly-connected-
// components algorithm, iterative so that a long chain of references cannot exhaust the stack. Pure.

/** One step of the order: a cell to work out, or a group of cells that depend on each other (a circular reference). */
export type FormulaEvaluationStep =
  | { readonly kind: "evaluate"; readonly node: string }
  | { readonly kind: "cycle"; readonly nodes: readonly string[] };

/** Tarjan's bookkeeping for one node. */
interface NodeState {
  readonly node: string;
  readonly index: number;
  lowLink: number;
  onStack: boolean;
}

/** One node whose successors are being visited. */
interface Frame {
  readonly state: NodeState;
  readonly successors: readonly string[];
  next: number;
}

/**
 * Orders `nodes` so that every node comes after the nodes it depends on (`precedentsOf`, restricted to `nodes`). Nodes
 * on a cycle, and a node that depends on itself, come out together as one `cycle` step, after everything the cycle
 * depends on and before everything that depends on it.
 */
export function orderFormulaEvaluation(
  nodes: Iterable<string>,
  precedentsOf: (node: string) => readonly string[],
): FormulaEvaluationStep[] {
  const steps: FormulaEvaluationStep[] = [];
  const states = new Map<string, NodeState>();
  const stack: NodeState[] = [];
  const frames: Frame[] = [];

  const open = (node: string): void => {
    const state: NodeState = { node, index: states.size, lowLink: states.size, onStack: true };
    states.set(node, state);
    stack.push(state);
    frames.push({ state, successors: precedentsOf(node), next: 0 });
  };

  const close = (frame: Frame): void => {
    const { state } = frame;
    if (state.lowLink !== state.index) {
      return;
    }
    const component: string[] = [];
    for (let member = stack.pop(); member !== undefined; member = stack.pop()) {
      member.onStack = false;
      component.push(member.node);
      if (member === state) {
        break;
      }
    }
    const cyclic = component.length > 1 || frame.successors.includes(state.node);
    steps.push(cyclic ? { kind: "cycle", nodes: component } : { kind: "evaluate", node: state.node });
  };

  for (const root of nodes) {
    if (states.has(root)) {
      continue;
    }
    open(root);
    for (let frame = frames.at(-1); frame !== undefined; frame = frames.at(-1)) {
      const successor = frame.successors.at(frame.next);
      frame.next += 1;
      if (successor === undefined) {
        frames.pop();
        close(frame);
        const parent = frames.at(-1);
        if (parent !== undefined) {
          parent.state.lowLink = Math.min(parent.state.lowLink, frame.state.lowLink);
        }
        continue;
      }
      const known = states.get(successor);
      if (known === undefined) {
        open(successor);
      } else if (known.onStack) {
        frame.state.lowLink = Math.min(frame.state.lowLink, known.index);
      }
    }
  }
  return steps;
}

import ts from 'typescript';

const TYPE_SCRIPT_FILE = /\.[cm]?tsx?$/;
const SUPPRESSION = /^(?:\/\/|\/\*+)\s*(?:@ts-ignore|@ts-expect-error|(?:oxlint|eslint)-disable)/;

const BANNED_KEYWORDS = new Map<ts.SyntaxKind, string>([
  [ts.SyntaxKind.AnyKeyword, 'any'],
  [ts.SyntaxKind.UnknownKeyword, 'unknown'],
  [ts.SyntaxKind.NeverKeyword, 'never'],
]);

/** Counts the comments that switch a type or lint check off. Text inside strings is not a comment. */
function countSuppressions(tree: ts.SourceFile): number {
  const source = tree.getFullText();
  const comments = new Map<number, string>();

  // Tokens, not only nodes, because a comment can sit before a closing brace.
  const visit = (node: ts.Node): void => {
    for (const range of [
      ...(ts.getLeadingCommentRanges(source, node.pos) ?? []),
      ...(ts.getTrailingCommentRanges(source, node.end) ?? []),
    ]) {
      comments.set(range.pos, source.slice(range.pos, range.end));
    }
    node.getChildren(tree).forEach(visit);
  };
  visit(tree);

  return [...comments.values()].filter((comment) => SUPPRESSION.test(comment)).length;
}

/** Names the banned construct that a single node is, if it is one. */
function expressionRule(node: ts.Node): string | undefined {
  if (ts.isAsExpression(node)) return node.type.getText() === 'const' ? 'as-const' : 'cast';
  if (ts.isTypeAssertionExpression(node)) return 'cast';
  if (ts.isNonNullExpression(node)) return 'non-null';
  if (ts.isTypeOfExpression(node)) return 'typeof';
  if (ts.isBinaryExpression(node)) {
    return node.operatorToken.kind === ts.SyntaxKind.InKeyword ? 'in' : undefined;
  }
  if (ts.isElementAccessExpression(node)) {
    return ts.isNumericLiteral(node.argumentExpression) ? 'numeric-index' : undefined;
  }
  if (ts.isPropertyAccessExpression(node)) {
    const text = node.getText();
    if (text === 'Array.isArray') return 'is-array';
    return /^z\.(?:any|unknown|never)$/.test(text) ? 'zod-escape' : undefined;
  }
  if (ts.isPropertyDeclaration(node) || ts.isVariableDeclaration(node)) {
    return node.exclamationToken ? 'non-null' : undefined;
  }
  return BANNED_KEYWORDS.get(node.kind);
}

/** Whether a node is a class member that TypeScript lets carry `public`, `private` or `protected`. */
function needsAccessModifier(node: ts.Node): boolean {
  if (!ts.isClassElement(node) || !ts.isClassLike(node.parent)) return false;
  if (ts.isSemicolonClassElement(node) || ts.isClassStaticBlockDeclaration(node)) return false;
  // `#name` members are private by syntax and reject a modifier.
  if (node.name && ts.isPrivateIdentifier(node.name)) return false;

  const modifiers = ts.getCombinedModifierFlags(node);
  return (modifiers & ts.ModifierFlags.AccessibilityModifier) === 0;
}

/** Whether a function is part of a module's or class's surface but leaves its return type inferred. */
function lacksReturnType(node: ts.Node): boolean {
  if (ts.isMethodDeclaration(node)) return ts.isClassLike(node.parent) && !node.type;
  if (ts.isFunctionDeclaration(node)) {
    return Boolean(ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) && !node.type;
  }
  if (!ts.isVariableDeclaration(node) || node.type || !node.initializer) return false;

  const exported = ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export;
  const value = node.initializer;
  return Boolean(exported) && ts.isFunctionLike(value) && !value.type;
}

/**
 * Counts the constructs that `rules/00-non-negotiables.md` forbids in one source file. It reads
 * syntax only, so it is fast and deterministic. Annotation rules apply to TypeScript files alone.
 */
export function countViolations(fileName: string, source: string): Record<string, number> {
  const counts: Record<string, number> = {};
  const add = (rule: string): void => {
    counts[rule] = (counts[rule] ?? 0) + 1;
  };
  const isTypeScript = TYPE_SCRIPT_FILE.test(fileName);
  const tree = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);

  const visit = (node: ts.Node): void => {
    const rule = expressionRule(node);
    if (rule) add(rule);
    if (isTypeScript && needsAccessModifier(node)) add('access-modifier');
    if (isTypeScript && lacksReturnType(node)) add('return-type');
    node.forEachChild(visit);
  };
  visit(tree);

  const suppressions = countSuppressions(tree);
  if (suppressions > 0) counts['suppression'] = suppressions;

  return counts;
}

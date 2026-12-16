type Problem = {
  readonly title?: string;
  readonly detail?: string;
  readonly errors?: readonly { readonly field: string; readonly message: string }[];
};

function problemOf(error: unknown): Problem | null {
  if (typeof error !== "object" || error === null || !("detail" in error)) return null;
  const detail = error.detail;
  if (typeof detail !== "object" || detail === null || !("data" in detail)) return null;
  const data = detail.data;
  return typeof data === "object" && data !== null ? data : null;
}

/** What went wrong, in the words of the RFC 9457 problem the API answered with. */
export function problemMessage(error: unknown) {
  const problem = problemOf(error);
  if (problem === null) return error instanceof Error ? error.message : String(error);
  const fields = (problem.errors ?? []).map((e) => e.message);
  const detail = problem.detail ?? problem.title ?? "Request failed";
  return fields.length > 0 && !fields.includes(detail) ? `${detail} ${fields.join("; ")}` : detail;
}

/**
 * A syntax error as er-studio-react's banner places it: the one problem of the schema file, at
 * the 0-based position a language server would give for the parser's 1-based line and column.
 *
 * @example
 * parseDiagnostics("schema.ts", { message: "Expected `)`", line: 12, column: 3 })[0]?.range.start
 * // => { line: 11, character: 2 }
 */
export function parseDiagnostics(
  path: string,
  error: { readonly message: string; readonly line: number; readonly column: number },
) {
  const at = { line: error.line - 1, character: error.column - 1 };
  return [
    { path, range: { start: at, end: at }, message: error.message, severity: "error" },
  ] as const;
}

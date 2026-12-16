// The module that builds each query example's SQL with drizzler's own drizzle-orm, and what it
// gives back, read. Pure: core/schema-sql.ts says where the packages are and imports the module
// from memory.
import type { QueryExample, QueryExampleSql } from "./query-examples.js";

/** The tables' definitions as drizzle-kit writes them, or why they could not be written. */
export type SchemaDdl = { readonly statements: readonly string[]; readonly error: string | null };

// Drizzle's proxy drivers need no database client: the SQL is built, never sent.
const PROXIES = {
  pg: "drizzle-orm/pg-proxy",
  mysql: "drizzle-orm/mysql-proxy",
  sqlite: "drizzle-orm/sqlite-proxy",
} as const;

/**
 * drizzle-kit's programmatic API for each dialect, which writes a migration from two snapshots:
 * the entry of the project's drizzle-kit the module imports for the tables' definitions.
 */
export const KITS = {
  pg: "./payload/postgres",
  mysql: "./payload/mysql",
  sqlite: "./payload/sqlite",
} as const;

// What the first module holds still while the schema loads: `Math.random`, and Web Crypto's
// `getRandomValues` and `randomUUID`, set on the instance over the prototype's so a `delete` gives
// them back. In single quotes, as it sits in a double-quoted specifier, and percent-encoded there:
// the module is itself imported from a `data:` URL.
const LOAD_HOLD = [
  "globalThis.__drizzlerRandom=Math.random;",
  "Math.random=()=>0.5;",
  "Object.defineProperty(crypto,'getRandomValues',{value:(a)=>a.fill(0),configurable:true});",
  "Object.defineProperty(crypto,'randomUUID',{value:()=>'00000000-0000-4000-8000-000000000000',configurable:true});",
].join("");

/**
 * The module that imports the schema, builds `db` and turns each example into its SQL, and has
 * drizzle-kit write the tables' definitions. Every import is a URL, so the caller imports the
 * module from memory (a `data:` URL): no file is written.
 *
 * @param input.dialect - the dialect the schema is written for
 * @param input.fileUrls - the schema files, as the `file:` URLs the module imports
 * @param input.examples - the queries to build, each run with `db` and the tables in scope
 * @param input.resolve - where a module of drizzler's own drizzle-orm is, as a URL
 * @param input.kit - the URL of the project's drizzle-kit for the dialect; null without one
 * @returns the module's source
 */
export function makeProbeModule(input: {
  readonly dialect: keyof typeof PROXIES;
  readonly fileUrls: readonly string[];
  readonly examples: readonly QueryExample[];
  readonly resolve: (specifier: string) => string;
  readonly kit: string | null;
}) {
  const namespaces = input.fileUrls.map((_, i) => `__s${i}`);
  const tables = [...new Set(input.examples.map((example) => example.table))];
  return [
    // Imported first, so it runs before the schema's modules: a library that seeds itself from
    // `Math.random` or Web Crypto when it loads (Faker's own random generator, the counter and
    // fingerprint of cuid2's `init()`) gets the same seed on every run. A process that loads the
    // schema again has the module cached, and it does not run again.
    `import "data:text/javascript,${encodeURIComponent(LOAD_HOLD)}";`,
    `import * as __orm from ${JSON.stringify(input.resolve("drizzle-orm"))};`,
    `import __nodeCrypto from "node:crypto";`,
    `import { syncBuiltinESMExports as __syncBuiltins } from "node:module";`,
    `import { drizzle as __drizzle } from ${JSON.stringify(input.resolve(PROXIES[input.dialect]))};`,
    ...input.fileUrls.map((url, i) => `import * as __s${i} from ${JSON.stringify(url)};`),
    `if ("__drizzlerRandom" in globalThis) {`,
    `  Math.random = globalThis.__drizzlerRandom;`,
    `  delete globalThis.__drizzlerRandom;`,
    `  delete globalThis.crypto.getRandomValues;`,
    `  delete globalThis.crypto.randomUUID;`,
    `}`,
    `const __schema = Object.assign({}, ${namespaces.join(", ")});`,
    // Every table is queryable; each `defineRelations` export and part adds its relations, the
    // main one (with the most tables) first, each table's relations merged, as the studio does.
    `const __isRelational = (v) => v !== null && typeof v === "object" && !__orm.is(v, __orm.Table) &&`,
    `  Object.values(v).length > 0 && Object.values(v).every((e) => e !== null && typeof e === "object" &&`,
    `  __orm.is(e.table, __orm.Table) && typeof e.relations === "object");`,
    `const __relations = [__orm.defineRelations(__schema), ...Object.values(__schema)`,
    `  .filter(__isRelational).sort((a, b) => Object.keys(b).length - Object.keys(a).length)]`,
    `  .reduce((all, config) => {`,
    `    for (const [key, entry] of Object.entries(config)) {`,
    `      all[key] = all[key] === undefined ? entry : { ...entry, relations: { ...all[key].relations, ...entry.relations } };`,
    `    }`,
    `    return all;`,
    `  }, {});`,
    `const db = __drizzle(async () => ({ rows: [] }), { relations: __relations });`,
    `const { eq, and, count } = __orm;`,
    `const { ${tables.join(", ")} } = __schema;`,
    `const __param = (v) => v instanceof Date ? v.toISOString() : typeof v === "bigint" ? String(v) : v;`,
    `const __sql = (build) => {`,
    `  try { const q = build().toSQL(); return { sql: q.sql, params: q.params.map(__param), error: null }; }`,
    `  catch (e) { return { sql: null, params: [], error: String(e instanceof Error ? e.message : e) }; }`,
    `};`,
    // A default the schema computes ($defaultFn, $onUpdate) reads the clock or a random source;
    // they are held still while the SQL is built, so the docs are the same on every run.
    `const __fixed = Date.parse("2026-01-01T00:00:00.000Z");`,
    `const __Date = globalThis.Date;`,
    `class __FixedDate extends __Date {`,
    `  constructor(...args) { if (args.length === 0) super(__fixed); else super(...args); }`,
    `  static now() { return __fixed; }`,
    `}`,
    `const __crypto = globalThis.crypto;`,
    `const __random = Math.random;`,
    // `node:crypto`, which nanoid and uuid read and a schema may import `randomUUID` from: each
    // function is replaced on the module, and the named imports follow once the builtins are synced.
    // Its `getRandomValues` is a getter for the Web Crypto one, which is held still with the rest.
    `const __nodeRandom = {`,
    `  randomFillSync: (buffer) => buffer.fill(0),`,
    `  randomBytes: (size, callback) => { const b = Buffer.alloc(size); if (callback) callback(null, b); return b; },`,
    `  randomUUID: () => "00000000-0000-4000-8000-000000000000",`,
    `  randomInt: (min, max) => (typeof max === "number" ? min : 0),`,
    `};`,
    `const __nodeOriginal = Object.fromEntries(Object.keys(__nodeRandom).map((key) => [key, __nodeCrypto[key]]));`,
    `const __still = (run) => {`,
    `  globalThis.Date = __FixedDate;`,
    `  Math.random = () => 0.5;`,
    `  Object.defineProperty(__crypto, "randomUUID", { value: () => "00000000-0000-4000-8000-000000000000", configurable: true });`,
    `  Object.defineProperty(__crypto, "getRandomValues", { value: (array) => array.fill(0), configurable: true });`,
    `  Object.assign(__nodeCrypto, __nodeRandom);`,
    `  __syncBuiltins();`,
    `  try { return run(); }`,
    `  finally {`,
    `    globalThis.Date = __Date;`,
    `    Math.random = __random;`,
    `    delete __crypto.randomUUID;`,
    `    delete __crypto.getRandomValues;`,
    `    Object.assign(__nodeCrypto, __nodeOriginal);`,
    `    __syncBuiltins();`,
    `  }`,
    `};`,
    `export default __still(() => [`,
    ...input.examples.map((example) => `  __sql(() => ${example.code}),`),
    `]);`,
    // The tables' definitions, as `drizzle-kit generate` writes them for an empty database.
    ...ddlLines(input.kit),
  ].join("\n");
}

// The export that holds the tables' definitions: written by the project's drizzle-kit, or the
// reason there is none.
function ddlLines(kit: string | null) {
  if (kit === null) {
    return [
      `export const ddl = { statements: [], error: "drizzle-kit is not installed in the project" };`,
    ];
  }
  return [
    `export const ddl = await (async () => {`,
    `  try {`,
    `    const kit = await import(${JSON.stringify(kit)});`,
    `    const statements = await kit.generateMigration(await kit.generateDrizzleJson({}), await kit.generateDrizzleJson(__schema));`,
    `    return { statements: statements.map((s) => String(s).trim()), error: null };`,
    `  } catch (e) {`,
    `    return { statements: [], error: String(e instanceof Error ? e.message : e) };`,
    `  }`,
    `})();`,
  ];
}

type Built = {
  readonly sql: string | null;
  readonly params: readonly unknown[];
  readonly error: string | null;
};

function isBuilt(value: unknown): value is Built {
  return (
    typeof value === "object" &&
    value !== null &&
    "sql" in value &&
    "params" in value &&
    Array.isArray(value.params) &&
    "error" in value
  );
}

function builtOf(loaded: unknown, count: number) {
  const list =
    typeof loaded === "object" && loaded !== null && "default" in loaded ? loaded.default : null;
  return Array.isArray(list) && list.length === count && list.every(isBuilt) ? list : null;
}

function ddlOf(loaded: unknown): SchemaDdl {
  const ddl = typeof loaded === "object" && loaded !== null && "ddl" in loaded ? loaded.ddl : null;
  const statements =
    typeof ddl === "object" && ddl !== null && "statements" in ddl ? ddl.statements : null;
  const error = typeof ddl === "object" && ddl !== null && "error" in ddl ? ddl.error : null;
  if (!Array.isArray(statements) || !statements.every((s) => typeof s === "string")) {
    return { statements: [], error: "drizzle-kit did not give back the statements" };
  }
  return { statements, error: typeof error === "string" ? error : null };
}

/**
 * What the imported probe module gave back: each example with its SQL and params, and the DDL;
 * null when it did not give one built query per example.
 */
export function readProbeResult(
  loaded: unknown,
  examples: readonly QueryExample[],
): { readonly queries: readonly QueryExampleSql[]; readonly ddl: SchemaDdl } | null {
  const built = builtOf(loaded, examples.length);
  if (built === null) return null;
  return {
    // builtOf checked there is one built query per example.
    queries: examples.flatMap((example, i): readonly QueryExampleSql[] => {
      const sql = built[i];
      return sql === undefined ? [] : [{ ...example, ...sql }];
    }),
    ddl: ddlOf(loaded),
  };
}

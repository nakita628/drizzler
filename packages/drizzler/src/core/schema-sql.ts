import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Data, Effect } from "effect";
import * as z from "zod";
import type { QueryExample } from "../generator/query-examples.js";
import { schemaDialect } from "../generator/query-examples.js";
import { KITS, makeProbeModule, readProbeResult } from "../generator/query-probe.js";
import { isProjectFile, isProjectTypeScript } from "../schema/module-url.js";
import { resolveImport } from "../schema/sources.js";
import { lowerEnums } from "../schema/lower-enums.js";
import { elideTypeOnlyImports } from "../schema/strip-imports.js";
import { errorMessage } from "../helper/error-message.js";

/**
 * The schema could not be loaded, or drizzle-orm could not build the examples' SQL. It is
 * exported because the declaration of an exported function names it in its error channel.
 *
 * @public
 */
export class QuerySqlError extends Data.TaggedError("QuerySqlError")<{
  readonly message: string;
}> {}

// Whether the module hooks are registered; once per process.
const hooks = new Set<"registered">();

// The source without its types. Node calls the API experimental and says so on stderr each run;
// the CLI's output stays its own, so the warning is held back for this one call.
function stripTypes(source: string) {
  const original = Object.getOwnPropertyDescriptor(process, "emitWarning");
  Object.defineProperty(process, "emitWarning", { value: () => undefined, configurable: true });
  try {
    return module.stripTypeScriptTypes(source, { mode: "strip" });
  } finally {
    if (original === undefined) Reflect.deleteProperty(process, "emitWarning");
    else Object.defineProperty(process, "emitWarning", original);
  }
}

// Where a module of drizzler's own drizzle-orm is: the copy drizzler depends on builds the SQL.
function ownModule(specifier: string) {
  return import.meta.resolve(specifier);
}

function isDrizzleOrm(specifier: string) {
  return specifier === "drizzle-orm" || specifier.startsWith("drizzle-orm/");
}

/**
 * Lets Node load the schema as a bundler would: an import is resolved as drizzler reads the
 * schema (relative paths, `.js` for `.ts`, the tsconfig's `paths`), and a project `.ts` file is
 * loaded with its types stripped by Node itself, so no TypeScript install is needed. The schema's
 * own imports of drizzle-orm are answered with drizzler's copy, the one that builds the SQL, so
 * the tables and the `db` they are queried through are of one drizzle-orm, and a schema loads
 * with no `node_modules` beside it.
 */
function registerHooks() {
  if (hooks.has("registered")) return;
  hooks.add("registered");
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      const parent = context.parentURL;
      if (parent !== undefined && isProjectFile(parent)) {
        // Resolved as an import of this module would be, so it is drizzler's copy that answers.
        if (isDrizzleOrm(specifier)) {
          return nextResolve(specifier, { ...context, parentURL: import.meta.url });
        }
        const file = resolveImport(specifier, fileURLToPath(parent));
        if (file !== null) return { url: pathToFileURL(file).href, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (!isProjectTypeScript(url)) return nextLoad(url, context);
      const file = fileURLToPath(url);
      // Strip mode rejects an `enum`, so each is written as the object it stands for first.
      const source = lowerEnums(elideTypeOnlyImports(fs.readFileSync(file, "utf8"), file), file);
      return { format: "module", source: stripTypes(source), shortCircuit: true };
    },
  });
}

const KitPackage = z
  .object({ exports: z.record(z.string(), z.unknown()) })
  .meta({ description: "The package.json of drizzle-kit, read for the entry of one dialect" });

const KitEntry = z
  .object({ import: z.object({ default: z.string() }) })
  .meta({ description: "An entry of drizzle-kit's exports: the file an `import` of it loads" });

/**
 * The module of the project's drizzle-kit that writes a dialect's migrations, as the URL to
 * import: found from the schema's first file as Node would find the package, and null when the
 * project has none or it has no such entry.
 */
function projectKit(schemaFile: string, dialect: keyof typeof KITS) {
  return Effect.sync(() => {
    const found = module.findPackageJSON("drizzle-kit", pathToFileURL(schemaFile));
    if (found === undefined) return null;
    const read = KitPackage.safeParse(JSON.parse(fs.readFileSync(found, "utf8")));
    if (!read.success) return null;
    const entry = KitEntry.safeParse(read.data.exports[KITS[dialect]]);
    return entry.success
      ? pathToFileURL(path.join(path.dirname(found), entry.data.import.default)).href
      : null;
  }).pipe(Effect.catchDefect(() => Effect.succeed(null)));
}

/**
 * The SQL of a schema as it runs: its files are imported, each example's `.toSQL()` is read from
 * a proxy driver of the schema's dialect, built by the drizzle-orm drizzler depends on, and the
 * tables' definitions are written by the project's drizzle-kit as `drizzle-kit generate` would
 * for an empty database. The module that does it is imported from memory: nothing is written,
 * and nothing connects to a database.
 *
 * ```mermaid
 * flowchart LR
 *   files[schema files] --> probe[probe module, imported from memory]
 *   probe --> orm[drizzler's drizzle-orm: proxy db] --> sql[".toSQL() of each example"]
 *   probe --> kit[the project's drizzle-kit: generateMigration] --> ddl[CREATE TABLE ...]
 * ```
 *
 * @param input.files - every file the schema is made of, as the CLI collected them
 * @param input.examples - the queries to build
 * @returns each example with its SQL and params, and the DDL (or why drizzle-kit could not write
 *   it); fails with QuerySqlError when the schema cannot be loaded
 */
export function schemaSql(input: {
  readonly files: readonly string[];
  readonly examples: readonly QueryExample[];
}) {
  return Effect.gen(function* () {
    if (
      typeof module.registerHooks !== "function" ||
      typeof module.stripTypeScriptTypes !== "function"
    ) {
      return yield* new QuerySqlError({
        message: "loading the schema needs Node.js 22.15 or later",
      });
    }
    const sources = input.files.map((file) => fs.readFileSync(file, "utf8"));
    const dialect = schemaDialect(sources);
    if (dialect === null) {
      return yield* new QuerySqlError({
        message: "no schema file imports a drizzle-orm core module",
      });
    }
    const [first] = input.files;
    const kit = first === undefined ? null : yield* projectKit(first, dialect);
    registerHooks();
    const source = makeProbeModule({
      dialect,
      fileUrls: input.files.map((schemaFile) => pathToFileURL(schemaFile).href),
      examples: input.examples,
      resolve: ownModule,
      kit,
    });
    const loaded = yield* Effect.tryPromise({
      try: (): Promise<unknown> =>
        import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}`),
      catch: (thrown) => new QuerySqlError({ message: errorMessage(thrown) }),
    });
    const result = readProbeResult(loaded, input.examples);
    if (result === null) {
      return yield* new QuerySqlError({
        message: "the schema did not give back the examples' SQL",
      });
    }
    return result;
  });
}

import { describe, expect, it } from "vite-plus/test";
import type { QueryExample } from "./query-examples.js";
import { makeProbeModule, readProbeResult } from "./query-probe.js";

const examples = [
  { table: "users", title: "All users", code: "db.select().from(users)" },
  { table: "posts", title: "One post", code: "db.select().from(posts).limit(1)" },
] as unknown as readonly QueryExample[];

describe("makeProbeModule", () => {
  it("imports each schema file, the dialect's proxy and kit, and builds every example", () => {
    const source = makeProbeModule({
      dialect: "pg",
      fileUrls: ["file:///app/a.ts", "file:///app/b.ts"],
      examples,
      resolve: (specifier) => `file:///drizzler/node_modules/${specifier}/index.js`,
      kit: "file:///app/node_modules/drizzle-kit/payload-postgres.mjs",
    });
    expect(source).toContain(
      'import * as __orm from "file:///drizzler/node_modules/drizzle-orm/index.js";',
    );
    expect(source).toContain(
      'import { drizzle as __drizzle } from "file:///drizzler/node_modules/drizzle-orm/pg-proxy/index.js";',
    );
    expect(source).toContain('import * as __s0 from "file:///app/a.ts";');
    expect(source).toContain('import * as __s1 from "file:///app/b.ts";');
    expect(source).toContain("const __schema = Object.assign({}, __s0, __s1);");
    expect(source).toContain("const { users, posts } = __schema;");
    expect(source).toContain("  __sql(() => db.select().from(posts).limit(1)),");
    expect(source).toContain(
      'await import("file:///app/node_modules/drizzle-kit/payload-postgres.mjs")',
    );
    // Before the schema loads, so a library seeding itself from Math.random gets one seed (#62).
    expect(source.indexOf(encodeURIComponent("Math.random=()=>0.5"))).toBeLessThan(
      source.indexOf("file:///app/a.ts"),
    );
    // And Web Crypto, which cuid2's init() draws its counter and fingerprint from (#68).
    expect(source.indexOf(encodeURIComponent("'getRandomValues'"))).toBeLessThan(
      source.indexOf("file:///app/a.ts"),
    );
    expect(source).toContain("  delete globalThis.crypto.getRandomValues;");
  });
});

describe("makeProbeModule, without a drizzle-kit in the project", () => {
  it("says so in place of the tables' definitions, and imports no kit", () => {
    const source = makeProbeModule({
      dialect: "sqlite",
      fileUrls: ["file:///app/a.ts"],
      examples,
      resolve: (specifier) => `file:///drizzler/node_modules/${specifier}/index.js`,
      kit: null,
    });
    expect(source).toContain(
      'export const ddl = { statements: [], error: "drizzle-kit is not installed in the project" };',
    );
    expect(source).not.toContain("generateMigration");
  });
});

describe("readProbeResult", () => {
  const built = [
    { sql: "select * from users", params: [], error: null },
    { sql: "select * from posts limit $1", params: [1], error: null },
  ];

  it("pairs each example with its SQL, and reads the DDL", () => {
    expect(
      readProbeResult(
        { default: built, ddl: { statements: ["CREATE TABLE users"], error: null } },
        examples,
      ),
    ).toStrictEqual({
      queries: [
        { ...examples[0], ...built[0] },
        { ...examples[1], ...built[1] },
      ],
      ddl: { statements: ["CREATE TABLE users"], error: null },
    });
  });

  it("says when drizzle-kit gave no statements, and is null without one query per example", () => {
    expect(readProbeResult({ default: built, ddl: null }, examples)?.ddl).toStrictEqual({
      statements: [],
      error: "drizzle-kit did not give back the statements",
    });
    expect(readProbeResult({ default: built.slice(1) }, examples)).toBeNull();
    expect(readProbeResult(null, examples)).toBeNull();
  });
});

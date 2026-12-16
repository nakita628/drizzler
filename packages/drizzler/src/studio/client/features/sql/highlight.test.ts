import { describe, expect, it } from "vite-plus/test";
import { highlightOf, modelOfTable } from "./highlight.js";

const schema = {
  models: [
    { name: "user", dbName: "users" },
    { name: "post", dbName: null },
  ],
};

describe("highlightOf", () => {
  it("merges each table's columns, in lower case, and is null for no table", () => {
    const map = highlightOf({
      tables: [
        { name: "Users", columnsUsed: ["ID"] },
        { name: "users", columnsUsed: ["created_at"] },
      ],
    });
    expect(map).toStrictEqual(new Map([["users", new Set(["id", "created_at"])]]));
    expect(highlightOf({ tables: [] })).toBeNull();
    expect(highlightOf(null)).toBeNull();
  });
});

describe("modelOfTable", () => {
  it("finds the export the database knows by a name, in any case", () => {
    expect(modelOfTable(schema, "USERS")).toBe("user");
    expect(modelOfTable(schema, "post")).toBe("post");
    expect(modelOfTable(schema, "gone")).toBeNull();
    expect(modelOfTable(null, "users")).toBeNull();
  });
});

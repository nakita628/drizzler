import type { z } from "@hono/zod-openapi";
import type { CanvasSchema, SchemaHighlight } from "er-chart-react";
import type { CanvasSchemaSchema } from "../../../server/routes/index.js";

/** The schema as `POST /diagram/schema` answers it: each table also knows the lines it is declared on. */
export type ApiCanvasSchema = z.infer<typeof CanvasSchemaSchema>;

/**
 * What the cards and edges are built from, as text to compare. The lines a table is declared on
 * are left out: typing above a table moves them, and that is no reason to build the cards again.
 */
export function structureOf(schema: ApiCanvasSchema) {
  return JSON.stringify({
    models: schema.models.map(({ lines: _lines, ...model }) => model),
    relations: schema.relations,
    enums: schema.enums,
  });
}

/**
 * The schema as er-chart-react's canvas draws it. A relation only `defineRelations` declares is
 * what the canvas calls `annotated`: no constraint behind it, drawn dashed.
 */
export function canvasSchema(schema: ApiCanvasSchema): CanvasSchema {
  return {
    models: schema.models.map(({ lines: _lines, ...model }) => model),
    relations: schema.relations.map((relation) => ({
      ...relation,
      origin: relation.origin === "relations" ? "annotated" : relation.origin,
    })),
    enums: schema.enums,
  };
}

/**
 * The tables a Drizzle query touches as the canvas lights them up. The query names a table by
 * its export and a column by its property; the canvas matches the database's names, lowercased.
 *
 * @param schema - the schema the canvas draws
 * @param tables - the tables the query touches, by export name, each with the columns it names
 * @returns the highlight; null when the query touches nothing, which leaves every card as it is
 */
export function touchedOf(
  schema: ApiCanvasSchema | null,
  tables: readonly { readonly table: string; readonly columns: readonly string[] }[],
): SchemaHighlight | null {
  if (tables.length === 0) return null;
  const models = new Map((schema?.models ?? []).map((model) => [model.name, model]));
  return new Map(
    tables.map(({ table, columns }) => {
      const model = models.get(table);
      const dbNames = new Map(
        (model?.fields ?? []).map((field) => [field.name, field.dbName ?? field.name]),
      );
      return [
        (model?.dbName ?? table).toLowerCase(),
        new Set(columns.map((column) => (dbNames.get(column) ?? column).toLowerCase())),
      ];
    }),
  );
}

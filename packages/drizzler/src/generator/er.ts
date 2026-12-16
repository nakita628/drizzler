import { renderPng, renderSvg } from "er-chart";
import type { DiagramTheme, WireStyle } from "er-chart";
import { diagramSchema } from "../helper/index.js";

type Schema = ReturnType<typeof diagramSchema>;

/** How a drawing is drawn: its colours, and how its wires run. Light and curved when left out. */
export type DiagramStyle = {
  readonly theme?: DiagramTheme;
  readonly wireStyle?: WireStyle;
};

/**
 * Draws a parsed schema, laid out automatically, as an SVG document. The drawing is er-chart's,
 * the one the studio's canvas shows.
 *
 * @param schema - the tables, relations and enums to draw
 * @param style - the colour scheme, light by default, and how the wires run, curved by default
 * @returns the SVG document
 */
export function schemaSvg(schema: Schema, style: DiagramStyle = {}) {
  return renderSvg({ ...schema, ...style });
}

/** The ER diagram of a Drizzle schema, laid out automatically, as an SVG document. */
export function erSvg(code: readonly string[], style: DiagramStyle = {}) {
  return schemaSvg(diagramSchema(code), style);
}

/**
 * The part of a schema around one table: the table, the tables a relation joins it to, the
 * relations that touch it, and the enums those tables hold. What its own ER diagram draws.
 *
 * @param schema - the whole parsed schema
 * @param table - the table's export name
 * @returns the same shape as the schema, cut down to the table's neighbourhood
 */
export function neighborhood(schema: Schema, table: string): Schema {
  const relations = schema.relations.filter((r) => r.from.model === table || r.to.model === table);
  const names = new Set([table, ...relations.flatMap((r) => [r.from.model, r.to.model])]);
  const models = schema.models.filter((m) => names.has(m.name));
  const held = new Set(
    models.flatMap((m) => m.fields.filter((f) => f.kind === "enum").map((f) => f.type)),
  );
  return { models, relations, enums: schema.enums.filter((e) => held.has(e.name)) };
}

/**
 * The same drawing rasterised to PNG at 2x. er-chart swaps the font stacks for the ones that put
 * CJK first: its rasteriser draws nothing for a family that lacks a glyph, where a browser falls
 * back one glyph at a time.
 */
export function erPng(code: readonly string[], style: DiagramStyle = {}): Uint8Array {
  return renderPng({ ...diagramSchema(code), ...style });
}

import type { DataField, FieldInput } from "er-data-react";
import type { StudioField } from "er-studio-react";

/**
 * The table the data pages draw: the docs' account of each column (its type, key, default and
 * reference) is what the columns table, the details panel and the grid's editors read.
 */
type GridColumn = {
  readonly name: string;
  readonly dbName: string;
  readonly type: string;
  readonly nullable: boolean;
  readonly primaryKey: boolean;
  readonly unique: boolean;
  readonly isList: boolean;
  readonly enumName: string | null;
  readonly defaults: readonly string[];
  readonly description: string | null;
  readonly references: { readonly table: string; readonly column: string } | null;
};

export type GridTable = {
  readonly name: string;
  readonly dbName: string;
  readonly description: string | null;
  readonly columns: readonly GridColumn[];
  readonly indexes: readonly { readonly type: string; readonly columns: readonly string[] }[];
};

export type GridEnum = { readonly name: string; readonly values: readonly string[] };

const INDEX_LABELS: ReadonlyMap<string, string> = new Map([
  ["id", "primary key"],
  ["unique", "unique"],
  ["normal", "index"],
  ["fulltext", "fulltext"],
]);

/** What a column carries besides its type, written as short chips: its key, uniqueness, default. */
function columnAttributes(column: GridColumn) {
  return [
    ...(column.primaryKey ? ["primary key"] : []),
    ...(column.unique && !column.primaryKey ? ["unique"] : []),
    ...column.defaults,
    ...(column.references ? [`→ ${column.references.table}.${column.references.column}`] : []),
  ];
}

/**
 * A table as er-studio-react's columns table and details panel read it: what they call a model
 * with fields. An enum column is typed by its enum, which is what makes its type a link.
 *
 * @param table - the table, as the docs describe it
 * @returns the key's columns and every column as a field
 */
export function studioModel(table: GridTable): {
  readonly primaryKey: readonly string[];
  readonly fields: readonly StudioField[];
} {
  return {
    primaryKey: table.columns.filter((column) => column.primaryKey).map((column) => column.name),
    fields: table.columns.map((column) => ({
      name: column.name,
      dbName: column.dbName === column.name ? null : column.dbName,
      kind: column.enumName === null ? "scalar" : "enum",
      type: column.enumName ?? column.type,
      isList: column.isList,
      isRequired: !column.nullable,
      isId: column.primaryKey,
      isUnique: column.unique,
      isForeignKey: column.references !== null,
      documentation: column.description,
      attributes: columnAttributes(column),
    })),
  };
}

/** `primary key (id)`, `index (authorId, createdAt)`: a table's indexes as the panel lists them. */
export function indexLabels(table: GridTable) {
  return table.indexes.map(
    (index) => `${INDEX_LABELS.get(index.type) ?? index.type} (${index.columns.join(", ")})`,
  );
}

const INTEGERS = /^(int|integer|smallint|bigint|serial|smallserial|bigserial|tinyint|mediumint)$/iu;
const NUMBERS = /^(real|double|doublePrecision|float|numeric|decimal)$/iu;
// The types the database numbers itself.
const SERIALS = /^(serial|smallserial|bigserial)$/iu;

/** How a column is typed in: a list as its text, whatever it holds; the database reads it. */
function inputOf(column: GridColumn): FieldInput {
  if (column.isList) return "text";
  if (column.enumName !== null) return "enum";
  if (column.type === "boolean") return "boolean";
  if (INTEGERS.test(column.type)) return "integer";
  return NUMBERS.test(column.type) ? "number" : "text";
}

/**
 * The columns of a table as er-data-react's grid edits them: typed in by their Drizzle type, the
 * columns the database tells a row apart by marked as the key, and a column with a default left
 * to the database when it is left out of an insert.
 *
 * @param table - the table, as the docs describe it
 * @param enums - the schema's enums, for the values an enum column takes
 * @param rowKey - the columns the connected database tells a row apart by
 * @returns a field per column
 */
export function dataFields(
  table: GridTable,
  enums: readonly GridEnum[],
  rowKey: readonly string[],
): readonly DataField[] {
  const key = new Set(rowKey);
  const options = new Map(enums.map((value) => [value.name, value.values] as const));
  return table.columns.map((column) => {
    const input = inputOf(column);
    const field: DataField = {
      name: column.name,
      input,
      isRequired: !column.nullable,
      isId: key.has(column.name),
      isGenerated: column.defaults.length > 0 || SERIALS.test(column.type),
      isForeignKey: column.references !== null,
      documentation: column.description,
    };
    return column.enumName === null
      ? field
      : { ...field, options: options.get(column.enumName) ?? [] };
  });
}

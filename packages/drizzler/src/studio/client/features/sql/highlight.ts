// What the SQL page marks on the schema canvas: the tables a statement touches and the columns it
// reads from each, by the names the database knows, which is how er-chart-react's canvas matches
// them; and the export a table's page is named by.

type Analysed = {
  readonly tables: readonly { readonly name: string; readonly columnsUsed: readonly string[] }[];
} | null;

type Schema = {
  readonly models: readonly {
    readonly name: string;
    readonly dbName: string | null;
  }[];
} | null;

/** The tables a statement touches and the columns it reads from each, keyed by lowercased table name. */
export function highlightOf(statement: Analysed) {
  if (statement === null || statement.tables.length === 0) return null;
  const map = new Map<string, Set<string>>();
  for (const table of statement.tables) {
    const key = table.name.toLowerCase();
    const used = map.get(key) ?? new Set<string>();
    for (const column of table.columnsUsed) used.add(column.toLowerCase());
    map.set(key, used);
  }
  return map;
}

/** The export of the table the database knows by `table` (any case); null for one the schema lacks. */
export function modelOfTable(schema: Schema, table: string) {
  const key = table.toLowerCase();
  return (
    schema?.models.find((model) => (model.dbName ?? model.name).toLowerCase() === key)?.name ?? null
  );
}

import { Button, buttonVariants, SearchField, Tabs, Tooltip } from "@heroui/react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { DataGrid } from "er-data-react";
import type { DataRow } from "er-data-react";
import { DetailsPanel, FieldsTable, relationsOf, useDebounced } from "er-studio-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { LuArrowRight, LuFileText, LuGitCompare, LuInfo } from "react-icons/lu";
import { studioLink } from "../../components/studio-link.js";
import {
  getDbKey,
  getDbRowsTableNameQueryOptions,
  useDb,
  useDeleteDbRowsTableName,
  usePatchDbRowsTableName,
  usePostDbRowsTableName,
} from "../../hooks/index.js";
import { problemMessage } from "../../lib/problem.js";
import { useUiStore } from "../../lib/store.js";
import { canvasSchema } from "../schema/canvas-schema.js";
import { useSavedDiagram } from "../schema/saved-diagram.js";
import { dataFields, indexLabels, studioModel } from "./table.js";
import type { GridEnum, GridTable } from "./table.js";

/** How long the box may go on being typed in before the query behind it is worth a round trip. */
const SEARCH_DELAY_MS = 250;

/** The rows a page of the grid holds: er-data-react's own page size, asked of the server. */
const PAGE_SIZE = 100;

/** The tab a page opens on: the one asked for, the columns for a named column, else the data. */
function openingTab(
  tab: "data" | "columns" | null,
  column: string | null,
  connected: boolean,
): "data" | "columns" {
  if (tab !== null) return tab;
  if (column !== null) return "columns";
  return connected ? "data" : "columns";
}

/** What the data tab shows: why there are no rows, or the grid once there are. */
function RowsPane({
  connected,
  error,
  failure,
  grid,
}: {
  readonly connected: boolean;
  readonly error: string | null;
  readonly failure: string | null;
  readonly grid: ReactNode;
}) {
  if (!connected) {
    return (
      <div className="m-6 rounded-[10px] border border-line bg-surface p-5 text-muted">
        <div className="mb-1 font-semibold text-ink">No database connected</div>
        <pre className="m-0 font-mono text-code whitespace-pre-wrap">
          {error ?? "Start the studio with --url <connection string> or set DATABASE_URL."}
        </pre>
      </div>
    );
  }
  if (failure !== null) return <div className="error-box m-6">{failure}</div>;
  if (grid === null) return <div className="p-6 text-muted">Loading rows…</div>;
  return grid;
}

/** Where else the table is shown: the diagram and the schema file. */
function TableLinks({ name }: { readonly name: string }) {
  return (
    <>
      <Link className={buttonVariants({ variant: "ghost" })} to="/" search={{ focus: name }}>
        <LuGitCompare size={15} />
        Show in diagram
      </Link>
      <Link className={buttonVariants({ variant: "ghost" })} to="/schema" search={{ focus: name }}>
        <LuFileText size={15} />
        Drizzle schema
      </Link>
    </>
  );
}

/**
 * A table's page: its rows on er-data-react's grid (read, searched, edited, added and deleted
 * there), its columns on er-studio-react's table, and everything else about it in the panel
 * beside.
 */
// oxlint-disable-next-line complexity -- a page component; its branches are the states it renders
export function TableView({
  table,
  enums,
  tab,
  column,
}: {
  readonly table: GridTable;
  readonly enums: readonly GridEnum[];
  readonly tab: "data" | "columns" | null;
  /** A column to open on and point at, as the palette hands one over. */
  readonly column: string | null;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const theme = useUiStore((s) => s.theme);
  const database = useDb().data ?? null;
  const connected = database?.connected ?? false;
  const rowKey = database?.tables.find((t) => t.name === table.name)?.key;
  // A link that names a column means the columns, whichever tab the database would have opened.
  const activeTab = openingTab(tab, column, connected);
  const [search, setSearch] = useState("");
  const [columnQuery, setColumnQuery] = useState("");
  const [skip, setSkip] = useState(0);
  const [details, setDetails] = useState(true);
  // The grid's box holds what is being typed; the query behind it settles first, so a table of a
  // million rows is read once per pause rather than once per letter.
  const applied = useDebounced(search, SEARCH_DELAY_MS);

  const rows = useQuery({
    ...getDbRowsTableNameQueryOptions({
      param: { tableName: table.name },
      query: { skip: String(skip), take: String(PAGE_SIZE), search: applied },
    }),
    enabled: connected && activeTab === "data",
    placeholderData: keepPreviousData,
    retry: false,
  });
  // The row counts in the sidebar are of the database too.
  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: getDbKey() });
  }
  const insert = usePostDbRowsTableName();
  const update = usePatchDbRowsTableName();
  const remove = useDeleteDbRowsTableName();
  const param = { tableName: table.name };
  const page = rows.data ?? null;
  const model = useMemo(() => studioModel(table), [table]);
  const fields = useMemo(() => dataFields(table, enums, rowKey ?? []), [table, enums, rowKey]);
  const names = useMemo(() => ({ models: [], enums }), [enums]);
  // The relations come with their cardinalities from the saved schema's diagram.
  const diagram = useSavedDiagram().schema;
  const relations = useMemo(
    () => (diagram === null ? [] : relationsOf(table.name, canvasSchema(diagram).relations)),
    [diagram, table.name],
  );

  const grid =
    page === null ? null : (
      <DataGrid
        table={table.name}
        fields={fields}
        rows={page.rows}
        total={page.total}
        skip={page.skip}
        pageSize={PAGE_SIZE}
        onPage={setSkip}
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setSkip(0);
        }}
        loading={rows.isFetching}
        // The columns folded away are remembered per table, and the page is downloaded under its name.
        storageKey={`drizzler-studio:columns:${table.name}`}
        fileName={table.name}
        theme={theme}
        // A failed write rejects with the API's own words, and the grid says so; what was written
        // is read again.
        onInsert={async (values: DataRow) => {
          await insert.mutateAsync({ param, json: { values } }).catch((error: unknown) => {
            throw new Error(problemMessage(error), { cause: error });
          });
          await invalidate();
        }}
        onUpdate={async (where: DataRow, values: DataRow) => {
          await update.mutateAsync({ param, json: { where, values } }).catch((error: unknown) => {
            throw new Error(problemMessage(error), { cause: error });
          });
          await invalidate();
        }}
        onDelete={async (keys: readonly DataRow[]) => {
          const settled = await Promise.allSettled(
            keys.map((where) => remove.mutateAsync({ param, json: { where } })),
          );
          await invalidate();
          const failed = settled.filter((result) => result.status === "rejected").length;
          if (failed > 0) {
            throw new Error(`${failed} ${failed === 1 ? "row" : "rows"} could not be deleted.`);
          }
        }}
      />
    );

  return (
    <section
      className={`grid min-h-0 flex-1 overflow-hidden ${details ? "grid-cols-[minmax(0,1fr)_320px]" : "grid-cols-[minmax(0,1fr)]"}`}
    >
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-3">
          <h1 className="page-title">{table.name}</h1>
          {table.dbName === table.name ? null : (
            <span className="font-mono text-ui text-muted">{table.dbName}</span>
          )}
          {activeTab === "columns" ? (
            <SearchField
              className="min-w-[200px] flex-1"
              aria-label="Search the columns"
              value={columnQuery}
              onChange={setColumnQuery}
            >
              <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="Search the columns…" />
                <SearchField.ClearButton />
              </SearchField.Group>
            </SearchField>
          ) : null}
          <TableLinks name={table.name} />
          <Tooltip>
            <Button
              variant={details ? "secondary" : "ghost"}
              isIconOnly
              className="ml-auto"
              aria-label="Toggle details"
              onPress={() => {
                setDetails((d) => !d);
              }}
            >
              <LuInfo />
            </Button>
            <Tooltip.Content>Toggle details</Tooltip.Content>
          </Tooltip>
        </header>
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-2">
          <Tabs
            selectedKey={activeTab}
            onSelectionChange={(key) => {
              void navigate({
                to: "/tables/$name",
                params: { name: table.name },
                search: { tab: key === "columns" ? "columns" : "data" },
              });
            }}
          >
            <Tabs.ListContainer className="w-fit">
              <Tabs.List aria-label={`${table.name} views`}>
                <Tabs.Tab id="data">Data</Tabs.Tab>
                <Tabs.Tab id="columns">Columns</Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>
        </div>
        {activeTab === "data" ? (
          <RowsPane
            connected={connected}
            error={database?.error ?? null}
            failure={rows.isError ? problemMessage(rows.error) : null}
            grid={grid}
          />
        ) : (
          <>
            {table.description === null ? null : (
              <p className="m-0 border-b border-line bg-surface-2 px-6 py-2.5 whitespace-pre-wrap text-muted">
                {table.description}
              </p>
            )}
            <FieldsTable
              names={names}
              model={model}
              query={columnQuery}
              highlight={column}
              link={studioLink}
            />
          </>
        )}
      </div>
      {details ? (
        <DetailsPanel
          model={model}
          relations={relations}
          indexes={indexLabels(table)}
          link={studioLink}
          footer={
            <Link
              className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
              to="/schema"
              search={{ focus: table.name }}
            >
              Open the Drizzle schema <LuArrowRight size={13} />
            </Link>
          }
        />
      ) : null}
    </section>
  );
}

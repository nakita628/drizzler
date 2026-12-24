import { useNavigate } from "@tanstack/react-router";
import { CommandPalette, schemaEntries } from "er-studio-react";
import type { PaletteEntry, PaletteSchema } from "er-studio-react";
import { useMemo } from "react";
import { LuBook, LuFileText, LuGitCompare, LuTerminal, LuZap } from "react-icons/lu";
import { useDocs } from "../../hooks/index.js";
import { useUiStore } from "../../lib/store.js";

// er-studio-react lists models and fields; a Drizzle schema has tables and columns.
const LABELS = { model: "Table", enumeration: "Enum", field: "Column" } as const;

/**
 * Jump to any page, table, enum or column by name, on er-studio-react's palette: the studio gives
 * it its pages and where each entry of the schema opens. Mounted once by the shell, so the chord
 * reaches it from every page.
 */
export function StudioPalette() {
  const docs = useDocs().data ?? null;
  const open = useUiStore((s) => s.paletteOpen);
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen);
  const navigate = useNavigate();
  const schema = useMemo<PaletteSchema | null>(
    () =>
      docs === null
        ? null
        : {
            models: docs.tables.map((table) => ({
              name: table.name,
              fields: table.columns.map((column) => ({
                name: column.name,
                isId: column.primaryKey,
                isForeignKey: column.references !== null,
              })),
            })),
            enums: docs.enums.map(({ name }) => ({ name })),
          },
    [docs],
  );
  const entries = useMemo<readonly PaletteEntry[]>(
    () => [
      {
        id: "page:diagram",
        label: "Schema",
        kind: "Page",
        icon: <LuGitCompare size={15} />,
        go() {
          void navigate({ to: "/" });
        },
      },
      {
        id: "page:schema",
        label: "Drizzle schema",
        kind: "Page",
        icon: <LuFileText size={15} />,
        go() {
          void navigate({ to: "/schema" });
        },
      },
      {
        id: "page:sql",
        label: "SQL",
        kind: "Page",
        icon: <LuTerminal size={15} />,
        go() {
          void navigate({ to: "/sql" });
        },
      },
      {
        id: "page:query",
        label: "Query",
        kind: "Page",
        icon: <LuZap size={15} />,
        go() {
          void navigate({ to: "/query" });
        },
      },
      {
        id: "page:docs",
        label: "Docs",
        kind: "Page",
        icon: <LuBook size={15} />,
        go() {
          void navigate({ to: "/docs" });
        },
      },
      ...schemaEntries(
        schema,
        {
          model(name) {
            void navigate({ to: "/tables/$name", params: { name }, search: {} });
          },
          enumeration(name) {
            void navigate({ to: "/enums/$name", params: { name } });
          },
          field(table, column) {
            void navigate({
              to: "/tables/$name",
              params: { name: table },
              search: { tab: "columns", column },
            });
          },
        },
        LABELS,
      ),
    ],
    [schema, navigate],
  );
  return (
    <CommandPalette
      entries={entries}
      open={open}
      onOpenChange={setPaletteOpen}
      label="Search the schema"
      placeholder="Jump to a page, table, enum or column…"
    />
  );
}

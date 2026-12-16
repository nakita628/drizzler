import { useLocation } from "@tanstack/react-router";
import { PaletteButton, shortcutLabel, SidebarFrame } from "er-studio-react";
import type { NavItem, StatusLine } from "er-studio-react";
import {
  LuBook,
  LuDroplet,
  LuFileText,
  LuGitCompare,
  LuList,
  LuTable,
  LuTerminal,
  LuZap,
} from "react-icons/lu";
import { studioLink } from "../../components/studio-link.js";
import { useDb, useDbCounts, useDocs, useSchema } from "../../hooks/index.js";
import { useUiStore } from "../../lib/store.js";

const PAGES = [
  { id: "diagram", label: "Schema", icon: <LuGitCompare />, path: "/" },
  { id: "schema", label: "Drizzle schema", icon: <LuFileText />, path: "/schema" },
  { id: "sql", label: "SQL", icon: <LuTerminal />, path: "/sql" },
  { id: "query", label: "Query", icon: <LuZap />, path: "/query" },
  { id: "docs", label: "Docs", icon: <LuBook />, path: "/docs" },
] as const;

const BRAND = {
  name: "Drizzler Studio",
  icon: <LuDroplet size={18} />,
  target: { kind: "page", id: "diagram" },
} as const;

const CONNECTION_LABELS = {
  live: "Watching",
  offline: "Disconnected",
  connecting: "Connecting",
} as const;

// Green while followed, red when lost, grey while waiting.
const CONNECTION_STATES = { live: "on", offline: "warn", connecting: "off" } as const;

const NO_DATABASE = "Start the studio with --url, or set DATABASE_URL, to browse and edit rows.";

type Database = {
  readonly connected: boolean;
  readonly dialect: string | null;
  readonly url: string | null;
  readonly error: string | null;
};

/** The platform the browser names, or none outside a browser, where there is no navigator. */
function platformOf(browser: { readonly platform: string } | undefined) {
  return browser?.platform ?? "";
}

function databaseLabel(db: Database | null) {
  if (db === null) return "Database: checking…";
  if (db.connected)
    return [db.dialect ?? "database", db.url].filter((part) => part !== null).join(" · ");
  return db.error === null ? "No database connected" : "Database not connected";
}

function databaseState(db: Database | null) {
  if (db?.connected === true) return "on";
  return db !== null && db.error !== null ? "warn" : "off";
}

/** The page a path is on: the diagram's only at `/` itself, every other one under its own path. */
function pageItems(pathname: string): readonly NavItem[] {
  return PAGES.map(({ id, label, icon, path }) => ({
    id,
    label,
    icon,
    target: { kind: "page", id },
    active: path === "/" ? pathname === "/" : pathname.startsWith(path),
  }));
}

/** A table's name, with its row count after it once the database has said. */
function tableLabel(name: string, count: number | undefined) {
  return count === undefined ? name : `${name} (${count.toLocaleString()})`;
}

/**
 * The studio's sidebar on er-studio-react's frame: the pages, the tables of the schema with their
 * row counts, its enums, and whether the file and the database are being followed.
 */
// oxlint-disable-next-line complexity -- a page component; its branches are the states it renders
export function Sidebar({ onHide }: { readonly onHide: () => void }) {
  const file = useSchema().data?.file ?? null;
  const docs = useDocs().data ?? null;
  const db = useDb().data ?? null;
  const connected = db?.connected === true;
  const counts = useDbCounts({ query: { enabled: connected, retry: false } }).data?.counts ?? {};
  const connection = useUiStore((s) => s.connection);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen);
  const pathname = decodeURIComponent(useLocation({ select: (location) => location.pathname }));
  const tables: readonly NavItem[] = (docs?.tables ?? []).map(({ name }) => ({
    id: name,
    label: tableLabel(name, counts[name]),
    icon: <LuTable size={15} />,
    target: { kind: "model", name },
    active: pathname === `/tables/${name}`,
  }));
  const enums: readonly NavItem[] = (docs?.enums ?? []).map(({ name }) => ({
    id: name,
    label: name,
    icon: <LuList size={15} />,
    target: { kind: "enum", name },
    active: pathname === `/enums/${name}`,
  }));
  const status: readonly StatusLine[] = [
    {
      id: "schema",
      label: [CONNECTION_LABELS[connection], file].filter((part) => part !== null).join(" · "),
      state: CONNECTION_STATES[connection],
    },
    {
      id: "database",
      label: databaseLabel(db),
      state: databaseState(db),
      ...(connected ? {} : { title: db?.error ?? NO_DATABASE }),
    },
  ];
  return (
    <SidebarFrame
      brand={BRAND}
      theme={theme}
      onToggleTheme={toggleTheme}
      onHide={onHide}
      search={
        <PaletteButton
          shortcut={shortcutLabel("k", platformOf(globalThis.navigator))}
          label="Search the schema"
          onPress={() => {
            setPaletteOpen(true);
          }}
        />
      }
      pages={pageItems(pathname)}
      sections={[
        { title: "Tables", items: tables },
        ...(enums.length > 0 ? [{ title: "Enums", items: enums }] : []),
      ]}
      status={status}
      link={studioLink}
    />
  );
}

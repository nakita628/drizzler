import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { SchemaErrorBanner, StudioShell } from "er-studio-react";
import { useSchema } from "../../hooks/index.js";
import { useSchemaFileEvents } from "../../lib/events.js";
import { parseDiagnostics } from "../../lib/problem.js";
import { StudioPalette } from "../palette/palette.js";
import { Sidebar } from "../sidebar/sidebar.js";

// Whether the sidebar is folded away, as er-studio-react's shell remembers it.
const SIDEBAR_KEY = "drizzler-studio:sidebar";

/**
 * The frame around every page, on er-studio-react's shell: the sidebar (a drawer on a narrow
 * screen), the schema-error banner and the routed page.
 */
export function Shell() {
  useSchemaFileEvents();
  const snapshot = useSchema().data ?? null;
  const parseError = snapshot?.parseError ?? null;
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <>
      <StudioShell
        storageKey={SIDEBAR_KEY}
        bar={<strong className="truncate text-lead">Drizzler Studio</strong>}
        // oxlint-disable-next-line react/no-unstable-nested-components -- StudioShell takes its sidebar as a function of `hide`, not as a component
        sidebar={({ hide }) => <Sidebar onHide={hide} />}
      >
        <main className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          {/* The editor shows the error where it is; every other page says so in one line. */}
          {snapshot !== null && parseError !== null && pathname !== "/schema" ? (
            <SchemaErrorBanner
              error={parseError.message}
              diagnostics={parseDiagnostics(snapshot.file, parseError)}
              note="Showing the last version that parsed."
              action={
                <Link
                  className="shrink-0 underline"
                  to="/schema"
                  search={{ line: parseError.line }}
                >
                  Fix it in the editor
                </Link>
              }
            />
          ) : null}
          <Outlet />
        </main>
      </StudioShell>
      <StudioPalette />
    </>
  );
}

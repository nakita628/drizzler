import { Button, Tooltip } from "@heroui/react";
import { useNavigate } from "@tanstack/react-router";
import { DiagramToolbar, SchemaCanvas as DiagramCanvas } from "er-chart-react";
import type {
  DiagramNodeRef,
  LayoutPositions,
  SchemaCanvasActions,
  SchemaHighlight,
} from "er-chart-react";
import { loadPositions, savePositions } from "er-studio-react";
import { useCallback, useMemo } from "react";
import { LuCornerDownRight, LuLayoutGrid, LuSpline } from "react-icons/lu";
import { useUiStore } from "../../lib/store.js";
import { layoutStorageKey } from "../../lib/wire-style.js";
import { canvasSchema, structureOf } from "./canvas-schema.js";
import type { ApiCanvasSchema } from "./canvas-schema.js";
import { useSavedDiagram } from "./saved-diagram.js";

// What the wire button says for the style the canvas is drawn in: it names the other one.
const WIRE_SWITCH = {
  curved: {
    label: "Straight wires",
    hint: "Run the wires along the grid",
    Icon: LuCornerDownRight,
  },
  orthogonal: { label: "Curved wires", hint: "Draw the wires as curves", Icon: LuSpline },
} as const;

/**
 * The ER diagram of a schema, on er-chart-react's canvas: the cards, the wires, Auto layout and
 * the downloads are its own, drawn by the same er-chart `drizzler -o er.svg` writes with. What the
 * studio adds is where the cards were left (per schema file, in localStorage), the theme and the
 * wire style it is set to, and the way from a card to its page.
 */
export function SchemaCanvas({
  schema,
  schemaPath,
  focus = null,
  highlight = null,
  touched = null,
  compact = false,
}: {
  readonly schema: ApiCanvasSchema;
  readonly schemaPath: string;
  readonly focus?: string | null;
  /** The card to select, as a click would. */
  readonly highlight?: string | null;
  /** The tables a statement touches; the cards it leaves alone fade, the columns it reads are marked. */
  readonly touched?: SchemaHighlight | null;
  /** Beside an editor: no minimap, no downloads, and always the diagram. */
  readonly compact?: boolean;
}) {
  const storageKey = layoutStorageKey(schemaPath);
  const theme = useUiStore((s) => s.theme);
  const wireStyle = useUiStore((s) => s.wireStyle);
  const toggleWireStyle = useUiStore((s) => s.toggleWireStyle);
  const navigate = useNavigate();
  // A redraw while typing brings a new schema object every time; the canvas is handed a new one
  // only when the tables, relations or enums changed, so the cards keep where they were put.
  const structure = structureOf(schema);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `structure` is the schema, compared by what it draws
  const drawn = useMemo(() => canvasSchema(schema), [structure]);
  // Read again whenever the schema is: the canvas takes the positions of the cards it has not
  // drawn yet from here, and keeps the ones it has where they are.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `drawn` is what makes the stored layout worth reading again
  const positions = useMemo(() => loadPositions(storageKey), [storageKey, drawn]);
  const onPositionsChange = useCallback(
    (next: LayoutPositions) => {
      savePositions(storageKey, next);
    },
    [storageKey],
  );
  const onOpenNode = useCallback(
    ({ kind, name }: DiagramNodeRef) => {
      if (kind === "model") void navigate({ to: "/tables/$name", params: { name }, search: {} });
      else void navigate({ to: "/enums/$name", params: { name } });
    },
    [navigate],
  );
  const toolbar = useCallback(
    (actions: SchemaCanvasActions) => {
      if (compact) {
        return (
          <Button variant="outline" size="sm" onPress={actions.onRelayout}>
            <LuLayoutGrid size={15} aria-hidden="true" />
            Auto layout
          </Button>
        );
      }
      const { label, hint, Icon } = WIRE_SWITCH[wireStyle];
      return (
        <div className="flex gap-2">
          <Tooltip>
            <Button variant="outline" onPress={toggleWireStyle}>
              <Icon size={15} aria-hidden="true" />
              {label}
            </Button>
            <Tooltip.Content>{hint}</Tooltip.Content>
          </Tooltip>
          <DiagramToolbar
            onExportPng={actions.onExportPng}
            onExportSvg={actions.onExportSvg}
            onRelayout={actions.onRelayout}
            isEmpty={actions.isEmpty}
            isExporting={actions.isExporting}
          />
        </div>
      );
    },
    [compact, toggleWireStyle, wireStyle],
  );
  return (
    <div className="relative min-h-0 flex-1">
      <DiagramCanvas
        // The layout of another schema file is another canvas: the cards start where that file's
        // were left, not where this one's are.
        key={storageKey}
        schema={drawn}
        positions={positions}
        onPositionsChange={onPositionsChange}
        theme={theme}
        wireStyle={wireStyle}
        focus={focus}
        selected={highlight}
        touched={touched}
        onOpenNode={onOpenNode}
        toolbar={toolbar}
        fileName="er"
        minimap={!compact}
        view={compact ? "diagram" : "auto"}
      />
    </div>
  );
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** The saved schema's ER diagram across the page, fitted to a table when a link names one. */
export function SchemaView({ focus }: { readonly focus: string | null }) {
  const { snapshot, schema } = useSavedDiagram();
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3.5 border-b border-line bg-surface px-6 py-3.5">
        <h1 className="page-title">Schema</h1>
        {schema === null ? null : (
          <span className="text-lead text-muted">
            {plural(schema.models.length, "table", "tables")} ·{" "}
            {plural(schema.relations.length, "relation", "relations")}
            {schema.enums.length > 0 ? ` · ${plural(schema.enums.length, "enum", "enums")}` : ""}
          </span>
        )}
      </header>
      {schema === null || snapshot === null ? (
        <div className="diagram-canvas flex flex-1 items-center justify-center text-body text-muted">
          {snapshot?.parseError ? "The saved schema does not parse." : "Drawing…"}
        </div>
      ) : (
        <SchemaCanvas schema={schema} schemaPath={snapshot.file} focus={focus} />
      )}
    </section>
  );
}

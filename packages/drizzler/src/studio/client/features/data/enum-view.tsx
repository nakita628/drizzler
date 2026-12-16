import { buttonVariants } from "@heroui/react";
import { Link } from "@tanstack/react-router";
import { CopyButton, EnumView as EnumPage } from "er-studio-react";
import { LuFileText } from "react-icons/lu";
import { studioLink } from "../../components/studio-link.js";

type Enum = {
  readonly name: string;
  readonly dbName: string;
  readonly description: string | null;
  readonly values: readonly string[];
};

type Tables = readonly {
  readonly name: string;
  readonly columns: readonly { readonly name: string; readonly enumName: string | null }[];
}[];

function copyButton(text: string, what: string) {
  return <CopyButton text={text} what={what} />;
}

/** An enum's page, on er-studio-react's: its values, the columns that hold it, and the way to its source. */
export function EnumView({ tables, value }: { readonly tables: Tables; readonly value: Enum }) {
  const uses = tables.flatMap((table) =>
    table.columns
      .filter((column) => column.enumName === value.name)
      .map((column) => ({ model: table.name, field: column.name })),
  );
  return (
    <EnumPage
      value={{
        name: value.name,
        dbName: value.dbName === value.name ? null : value.dbName,
        documentation: value.description,
        values: value.values.map((name) => ({ name, dbName: null })),
      }}
      uses={uses}
      link={studioLink}
      copy={copyButton}
      action={
        <Link
          className={buttonVariants({ variant: "ghost" })}
          to="/schema"
          search={{ focus: value.name }}
        >
          <LuFileText size={15} />
          Drizzle schema
        </Link>
      }
    />
  );
}

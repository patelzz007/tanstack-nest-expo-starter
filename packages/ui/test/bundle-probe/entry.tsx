// The probe page's entry: React and a button per data grid component, each of which loads its component's module
// with a dynamic import, as an app's route or action would. Whatever this file imports statically is the page's main
// bundle; `pnpm budgets` warns when ExcelJS, jsPDF or the import worker land in it.

import { StrictMode, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";

/** The probe modules, one lazy chunk each. */
const PROBES = {
  "data-table": () => import("./probe-data-table"),
  "table-core": () => import("./probe-table-core"),
  "table-records": () => import("./probe-table-records"),
  "table-scorecard": () => import("./probe-table-scorecard"),
  "cell-renderers": () => import("./probe-cell-renderers"),
  spreadsheet: () => import("./probe-spreadsheet"),
  xlsx: () => import("./probe-xlsx"),
  pdf: () => import("./probe-pdf"),
  "import-worker": () => import("./probe-import-worker"),
};

/** A button per probe; the page says which ones it loaded. */
function Probe(): ReactElement {
  const [loaded, setLoaded] = useState<string[]>([]);
  return (
    <main>
      {Object.entries(PROBES).map(([name, load]) => (
        <button
          key={name}
          type="button"
          onClick={() => {
            void load().then(() => setLoaded((names) => [...names, name]));
          }}
        >
          {name}
        </button>
      ))}
      <output>{loaded.join(", ")}</output>
    </main>
  );
}

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Probe />
    </StrictMode>,
  );
}

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("PageHead pads itself when it has no sub-navigation and drops the padding when it does", async () => {
  const { PageHead } = await import("../../components/kit/page-head");

  const plain = renderToStaticMarkup(
    createElement(PageHead, {
      title: "Automations",
      description: "Scheduled work",
    })
  );
  assert.match(plain, /class="app-page-head app-page-head--plain"/);
  assert.match(plain, /<h1 class="app-page-title">Automations<\/h1>/);
  assert.match(plain, /<p class="app-page-sub">Scheduled work<\/p>/);
  assert.doesNotMatch(plain, /app-page-actions/);

  const withNav = renderToStaticMarkup(
    createElement(
      PageHead,
      { title: "Automations", actions: createElement("button", null, "New") },
      createElement("nav", { className: "app-subnav" })
    )
  );
  assert.match(withNav, /class="app-page-head"/);
  assert.doesNotMatch(withNav, /app-page-head--plain/);
  assert.match(
    withNav,
    /<div class="app-page-actions"><button>New<\/button><\/div>/
  );
  assert.match(withNav, /<nav class="app-subnav"><\/nav><\/header>$/);
});

test("sub-navigation items match exactly unless they ask for prefix matching", async () => {
  const { isSubNavItemCurrent } = await import("../../components/kit/subnav");
  const exact = {
    id: "runs",
    href: "/acme/automations/runs?tab=all",
    label: "Runs",
  };
  const prefix = { ...exact, match: "prefix" as const };

  assert.equal(isSubNavItemCurrent(exact, "/acme/automations/runs"), true);
  assert.equal(isSubNavItemCurrent(exact, "/acme/automations/runs/42"), false);
  assert.equal(isSubNavItemCurrent(prefix, "/acme/automations/runs/42"), true);
  assert.equal(
    isSubNavItemCurrent(prefix, "/acme/automations/runs-archive"),
    false
  );
});

test("DataTable rows carry the column tracks and cells mark the layout they belong to", async () => {
  const {
    DataTable,
    DataTableHead,
    DataTableHeadCell,
    DataTableRow,
    DataCell,
  } = await import("../../components/kit/data-table");

  const html = renderToStaticMarkup(
    createElement(
      DataTable,
      { columns: "14px minmax(0,1fr) 96px" },
      createElement(
        DataTableHead,
        null,
        createElement(DataTableHeadCell, null, "Name"),
        createElement(DataTableHeadCell, { align: "end" }, "Updated")
      ),
      createElement(
        DataTableRow,
        { href: "/acme/sandboxes/1", selected: true },
        createElement(DataCell, { variant: "lead" }, "•"),
        createElement(
          DataCell,
          { variant: "main" },
          createElement("span", null, "api")
        ),
        createElement(DataCell, { variant: "end", deskOnly: true }, "2m"),
        createElement(DataCell, { cardOnly: true }, "2 minutes ago")
      )
    )
  );

  assert.match(
    html,
    /role="table" class="app-table" style="--cols:14px minmax\(0,1fr\) 96px"/
  );
  assert.match(html, /role="columnheader" class="app-cell app-cell--end"/);
  assert.match(
    html,
    /<a role="row" class="app-table-row" aria-selected="true" href="\/acme\/sandboxes\/1">/
  );
  assert.match(html, /class="app-cell app-cell--lead"/);
  assert.match(html, /class="app-cell app-cell--main"/);
  assert.match(html, /class="app-cell app-cell--end app-cell--desk"/);
  assert.match(html, /class="app-cell app-cell--card"/);

  const plainRow = renderToStaticMarkup(
    createElement(DataTableRow, null, createElement(DataCell, null, "x"))
  );
  assert.match(plainRow, /^<div role="row" class="app-table-row">/);
});

test("ListRow grows to 44px when it has a description and links when given a href", async () => {
  const { ListRow } = await import("../../components/kit/list-row");

  const short = renderToStaticMarkup(
    createElement(ListRow, { title: "Deploy" })
  );
  assert.match(short, /^<div class="app-list-row">/);
  assert.doesNotMatch(
    short,
    /app-list-row--tall|app-list-row-sub|app-list-row-meta/
  );

  const link = renderToStaticMarkup(
    createElement(ListRow, {
      href: "/acme/runs/1",
      title: "Deploy",
      description: "main → production",
      meta: "3m",
    })
  );
  assert.match(
    link,
    /^<a class="app-list-row app-list-row--tall" href="\/acme\/runs\/1">/
  );
  assert.match(
    link,
    /<span class="app-list-row-sub">main → production<\/span>/
  );
  assert.match(link, /<span class="app-list-row-meta">3m<\/span>/);
});

test("StatTile and Panel render their optional meta only when given", async () => {
  const [{ StatTile }, { Panel, PanelHead }] = await Promise.all([
    import("../../components/kit/stat-tiles"),
    import("../../components/kit/panel"),
  ]);

  const tile = renderToStaticMarkup(
    createElement(StatTile, { label: "Runs", value: "128", meta: "+12 today" })
  );
  assert.match(
    tile,
    /<div class="app-stat-label">Runs<\/div><div class="app-stat-value">128<\/div><div class="app-stat-meta">\+12 today<\/div>/
  );
  assert.doesNotMatch(
    renderToStaticMarkup(
      createElement(StatTile, { label: "Runs", value: "0" })
    ),
    /app-stat-meta/
  );

  const panel = renderToStaticMarkup(
    createElement(
      Panel,
      { flush: true },
      createElement(PanelHead, { meta: "4 rows" }, "Recent")
    )
  );
  assert.match(panel, /^<section class="app-panel app-panel--flush">/);
  assert.match(
    panel,
    /<div class="app-panel-head">Recent<span class="app-meta">4 rows<\/span><\/div>/
  );
});

test("Chip is a toggle only when it has a pressed state or a click handler", async () => {
  const { Chip, Segmented } = await import("../../components/kit/controls");

  const label = renderToStaticMarkup(
    createElement(Chip, { count: 3 }, "Failed")
  );
  assert.match(
    label,
    /^<span class="app-chip">Failed<span class="app-count">3<\/span><\/span>$/
  );

  const toggle = renderToStaticMarkup(
    createElement(Chip, { pressed: true }, "Mine")
  );
  assert.match(
    toggle,
    /^<button type="button" aria-pressed="true" class="app-chip">Mine<\/button>$/
  );

  const segmented = renderToStaticMarkup(
    createElement(Segmented, {
      label: "View",
      value: "list",
      onChange: () => undefined,
      options: [
        { value: "list", label: "List" },
        { value: "board", label: "Board" },
      ],
    })
  );
  assert.match(
    segmented,
    /role="group" aria-label="View" class="app-segmented"/
  );
  assert.match(segmented, /aria-pressed="true"[^>]*>List<\/button>/);
  assert.match(segmented, /aria-pressed="false"[^>]*>Board<\/button>/);
});

test("the dashboard layout loads the kit stylesheet after the dashboard styles", async () => {
  const { readFile } = await import("node:fs/promises");
  const layout = await readFile(
    new URL("../../app/(dashboard)/layout.tsx", import.meta.url),
    "utf8"
  );
  const dashboard = layout.indexOf('import "../dashboard.css"');
  const kit = layout.indexOf('import "../app-kit.css"');
  assert.ok(dashboard !== -1 && kit !== -1 && kit > dashboard);
});

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// React's createElement overloads reject data-* keys in object literals; a
// spread of a plain record carries them through.
const tid = (value: string) =>
  ({ "data-testid": value }) as Record<string, string>;

test("Page forwards rest props and PageHead is a plain div that pads itself only without children", async () => {
  const { Page, PageHead } = await import("../../components/kit/page-head");

  const page = renderToStaticMarkup(
    createElement(Page, { narrow: true, ...tid("settings-page") }, "x")
  );
  assert.match(
    page,
    /^<div class="app-page app-page--narrow" data-testid="settings-page">x<\/div>$/
  );

  const plain = renderToStaticMarkup(
    createElement(PageHead, {
      title: "Automations",
      description: "Scheduled work",
      ...tid("head"),
    })
  );
  assert.match(
    plain,
    /^<div class="app-page-head app-page-head--plain" data-testid="head">/
  );
  assert.doesNotMatch(plain, /<header/);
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
  assert.match(withNav, /^<div class="app-page-head">/);
  assert.doesNotMatch(withNav, /app-page-head--plain/);
  assert.match(
    withNav,
    /<div class="app-page-actions"><button>New<\/button><\/div>/
  );
  assert.match(withNav, /<nav class="app-subnav"><\/nav><\/div>$/);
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

test("DataTable rows keep row semantics, link through a named stretched link and mark cells per layout", async () => {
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
        {
          link: { href: "/acme/sandboxes/1", linkLabel: "Open api" },
          selected: true,
        },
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
    /<div role="row" class="app-table-row" aria-selected="true">/
  );
  assert.match(
    html,
    /<a aria-label="Open api" class="app-table-row-link" href="\/acme\/sandboxes\/1"><\/a><\/div><\/div>$/
  );
  assert.doesNotMatch(html, /<a[^>]*role="row"/);
  assert.match(html, /class="app-cell app-cell--lead"/);
  assert.match(html, /class="app-cell app-cell--main"/);
  assert.match(html, /class="app-cell app-cell--end app-cell--desk"/);
  assert.match(html, /class="app-cell app-cell--card"/);

  const plainRow = renderToStaticMarkup(
    createElement(
      DataTableRow,
      { ...tid("row") },
      createElement(DataCell, null, "x")
    )
  );
  assert.match(
    plainRow,
    /^<div role="row" class="app-table-row" data-testid="row"><div role="cell" class="app-cell">x<\/div><\/div>$/
  );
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
      leading: "•",
      title: "Deploy",
      description: "main → production",
      meta: "3m",
    })
  );
  assert.match(
    link,
    /^<a class="app-list-row app-list-row--tall" href="\/acme\/runs\/1">/
  );
  assert.match(link, /<span class="app-list-row-lead">•<\/span>/);
  assert.match(
    link,
    /<span class="app-list-row-sub">main → production<\/span>/
  );
  assert.match(link, /<span class="app-list-row-meta">3m<\/span>/);
});

test("StatTiles, Panel and SectionLabel render their optional meta only when given", async () => {
  const [
    { StatTiles, StatTile },
    { Panel, PanelHead, PanelBody },
    { SectionLabel },
  ] = await Promise.all([
    import("../../components/kit/stat-tiles"),
    import("../../components/kit/panel"),
    import("../../components/kit/controls"),
  ]);

  const tiles = renderToStaticMarkup(
    createElement(
      StatTiles,
      null,
      createElement(StatTile, {
        label: "Runs",
        value: "128",
        meta: "+12 today",
      }),
      createElement(StatTile, { label: "Failed", value: "0" })
    )
  );
  assert.match(
    tiles,
    /^<div class="app-stat-tiles"><div class="app-stat-tile"><div class="app-stat-label">Runs<\/div><div class="app-stat-value">128<\/div><div class="app-stat-meta">\+12 today<\/div><\/div><div class="app-stat-tile"><div class="app-stat-label">Failed<\/div><div class="app-stat-value">0<\/div><\/div><\/div>$/
  );

  const panel = renderToStaticMarkup(
    createElement(
      Panel,
      { flush: true, "aria-label": "Recent" },
      createElement(PanelHead, { meta: "4 rows" }, "Recent"),
      createElement(PanelBody, null, "rows")
    )
  );
  assert.match(
    panel,
    /^<section class="app-panel app-panel--flush" aria-label="Recent">/
  );
  assert.match(
    panel,
    /<div class="app-panel-head">Recent<span class="app-meta">4 rows<\/span><\/div><div class="app-panel-body">rows<\/div><\/section>$/
  );
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(Panel, null, "x")),
    /app-panel--flush/
  );

  const label = renderToStaticMarkup(
    createElement(SectionLabel, { meta: "3" }, "Today")
  );
  assert.match(
    label,
    /^<div class="app-section-label">Today<span class="app-meta">3<\/span><\/div>$/
  );
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(SectionLabel, null, "Today")),
    /app-meta/
  );
});

test("Chip is a toggle only when it has a pressed state or a click handler, and keeps its props either way", async () => {
  const { Chip, ChipRow, Toolbar } =
    await import("../../components/kit/controls");

  const label = renderToStaticMarkup(
    createElement(Chip, { count: 3, ...tid("failed-chip") }, "Failed")
  );
  assert.match(
    label,
    /^<span class="app-chip" data-testid="failed-chip">Failed<span class="app-count">3<\/span><\/span>$/
  );

  const toggle = renderToStaticMarkup(
    createElement(Chip, { pressed: true, ...tid("mine-chip") }, "Mine")
  );
  assert.match(
    toggle,
    /^<button type="button" aria-pressed="true" class="app-chip" data-testid="mine-chip">Mine<\/button>$/
  );

  const strippedStatic = renderToStaticMarkup(
    createElement(Chip, { disabled: true, title: "Read only" }, "Locked")
  );
  assert.match(
    strippedStatic,
    /^<span class="app-chip" title="Read only">Locked<\/span>$/
  );

  const clickable = renderToStaticMarkup(
    createElement(Chip, { onClick: () => undefined }, "Clear")
  );
  assert.match(
    clickable,
    /^<button type="button" class="app-chip">Clear<\/button>$/
  );

  const row = renderToStaticMarkup(
    createElement(
      Toolbar,
      null,
      createElement(ChipRow, { className: "ml-auto" }, "chips")
    )
  );
  assert.match(
    row,
    /^<div class="app-toolbar"><div class="app-chips ml-auto">chips<\/div><\/div>$/
  );
});

test("Segmented marks the selected option pressed and names the group", async () => {
  const { Segmented } = await import("../../components/kit/controls");

  const segmented = renderToStaticMarkup(
    createElement(Segmented, {
      label: "View",
      value: "list",
      onChange: () => undefined,
      options: [
        { value: "list", label: "List" },
        { value: "board", label: "Board", icon: createElement("i", null) },
      ],
    })
  );
  assert.match(
    segmented,
    /^<div role="group" aria-label="View" class="app-segmented">/
  );
  assert.match(
    segmented,
    /<button type="button" class="app-seg" aria-pressed="true">List<\/button>/
  );
  assert.match(
    segmented,
    /<button type="button" class="app-seg" aria-pressed="false"><i><\/i>Board<\/button>/
  );
});

test("Field describes its control with the help text", async () => {
  const { Field } = await import("../../components/kit/controls");

  const described = renderToStaticMarkup(
    createElement(
      Field,
      {
        label: "Branch",
        htmlFor: "branch",
        help: "Pull requests target it.",
        helpId: "branch-help",
      },
      createElement("input", {
        id: "branch",
        "aria-describedby": "branch-error",
      })
    )
  );
  assert.match(
    described,
    /<label class="app-field-label" for="branch">Branch<\/label>/
  );
  assert.match(
    described,
    /<input id="branch" aria-describedby="branch-error branch-help"\/>/
  );
  assert.match(
    described,
    /<p id="branch-help" class="app-field-help">Pull requests target it.<\/p>/
  );

  const generated = renderToStaticMarkup(
    createElement(
      Field,
      { label: "Name", help: "Shown in the sidebar." },
      createElement("input", null)
    )
  );
  const helpId = /aria-describedby="([^"]+)"/.exec(generated)?.[1];
  assert.ok(helpId, "control is described by the generated help id");
  assert.match(
    generated,
    new RegExp(`<p id="${helpId}" class="app-field-help">`)
  );

  // The label points at the control even when the caller gave no ids.
  const controlId = /<input id="([^"]+)"/.exec(generated)?.[1];
  assert.ok(controlId, "control received a generated id");
  assert.match(
    generated,
    new RegExp(`<label class="app-field-label" for="${controlId}">`)
  );

  const ownId = renderToStaticMarkup(
    createElement(
      Field,
      { label: "Name" },
      createElement("input", { id: "name" })
    )
  );
  assert.match(
    ownId,
    /<label class="app-field-label" for="name">Name<\/label><input id="name"\/>/
  );
  assert.doesNotMatch(ownId, /app-field-help|aria-describedby/);

  const { Fragment } = await import("react");
  const composite = renderToStaticMarkup(
    createElement(
      Field,
      {
        label: "Range",
        htmlFor: "from",
        help: "Inclusive.",
        helpId: "range-help",
      },
      createElement(
        Fragment,
        null,
        createElement("input", { id: "from" }),
        createElement("input", { id: "to" })
      )
    )
  );
  // A Fragment child is left alone: the caller owns the wiring.
  assert.match(
    composite,
    /<label class="app-field-label" for="from">Range<\/label><input id="from"\/><input id="to"\/>/
  );
  assert.match(
    composite,
    /<p id="range-help" class="app-field-help">Inclusive.<\/p>/
  );
});

test("EmptyState renders icon, title, text and actions in order", async () => {
  const { EmptyState } = await import("../../components/kit/empty-state");

  const full = renderToStaticMarkup(
    createElement(EmptyState, {
      icon: createElement("svg", null),
      title: "No triggers yet",
      text: "Connect an event.",
      actions: createElement("button", null, "Add"),
      ...tid("empty"),
    })
  );
  assert.match(
    full,
    /^<div class="app-empty" data-testid="empty"><svg><\/svg><p class="app-empty-title">No triggers yet<\/p><p class="app-empty-text">Connect an event.<\/p><div class="app-empty-actions"><button>Add<\/button><\/div><\/div>$/
  );
  assert.match(
    renderToStaticMarkup(createElement(EmptyState, { title: "Nothing here" })),
    /^<div class="app-empty"><p class="app-empty-title">Nothing here<\/p><\/div>$/
  );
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

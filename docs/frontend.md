# Frontend

SvelteKit 3 with Svelte 5 in **runes mode** (forced), [houdini](https://houdinigraphql.com) 2 as
the GraphQL client, Tailwind 4 and flowbite-svelte for the UI, apexcharts for the charts.

What the UI is *supposed to look like* — the two typefaces, what each colour means, how dates
and money are written, and the handful of flowbite defaults that are overridden — is
**[../frontend/DESIGN.md](../frontend/DESIGN.md)**. Read it before adding a screen.

## Layout

The list pages are thin routes wrapping a table component, each paired with a modal for
create and edit:

```
src/routes/
  +page.svelte              the start page
  login/
  expenses/  balances/  categories/  accounts/  rules/  deliveries/
  analysis/                 the tabbed dashboard
  api-keys/                 named read/read-write credentials and one-time secret display
  analysis/[year]/[[month]]/  one month, or one year without it
src/lib/
  *Table.svelte             one per list page
  *Modal.svelte             create/edit, one per entity
  ExpenseDetailModal.svelte + ExpenseChangelog.svelte + ChangeList.svelte
  Chart.svelte              the apexcharts wrapper
  navigation.ts             navbar entries and page titles
  money.ts  decimals.ts  filters.ts  table_sort.svelte.ts  table_styles.ts
  analysis/                 the seven tabs and their shared state
```

`rules` holds both rule kinds in tabs. `analysis/` has one `*View.svelte` per tab plus
`state.svelte.ts`, which is where the shared range and date-axis selection live.

`Chart.svelte` keeps ApexCharts' default bundle and registers optional renderers used by the
application alongside that import. Sunburst needs `apexcharts/sunburst` in ApexCharts 8.
Register additional optional renderers there when introducing a chart that needs one, rather
than switching every chart to the full bundle.

`TableSection.svelte` provides the six list screens' shared native section/container layout.
It has no framework integration or styling options; the outer background/padding and inner
width/gutters are the list-page contract.

## Framework configuration

`vite.config.ts` passes preprocessing, forced runes, the Node adapter and five-minute deployment
polling directly to `sveltekit({...})`. There is no separate Svelte configuration file.
SvelteKit 3 and adapter-node 6 are upgraded together; Node 22.17 or newer is required
(the image and CI use Node 26). TypeScript remains deliberately pinned to 6.

Application library imports use the package's `#lib/*` subpath mapping with explicit
extensions, for example `#lib/money.ts` and `#lib/Chart.svelte`. Generated GraphQL artifacts
retain the distinct `$houdini` alias. `tsconfig.json` extends `$app/tsconfig`, includes Houdini
output and uses both generated type directories.

`src/service-worker/index.ts` has its own project extending `$app/tsconfig/service-worker`.
Its allowlist resolves the `{ path }` entries from `$app/manifest` through `$app/paths`;
versioned caches retain the previous build's immutable chunks. Only build/static assets
are cached: GraphQL always reaches the network. `npm run check` checks this project separately.

## Data fetching

**Component queries do not load themselves.** houdini 2 removed `@load`, the
`_<Name>Variables` convention and route-level `+page.gql` codegen. Every query is declared
inline and fetched explicitly:

```svelte
const store = graphql(`query Foo { ... }`);
$effect(() => void store.fetch());
```

For filtered tables the variables are computed from component state and passed through the
fetch call — that is what makes the effect re-run when a filter changes:

```svelte
$effect(() => void expenseStore.fetch({ variables: expenseVariables() }));
```

Route data is therefore **client-side only**; there is no SSR of query results, and that is a
deliberate non-goal rather than something waiting to be finished.

Filtering and sorting are **server-side** through typed arguments: each list query takes a
`search` string, whatever filters that entity has, and a `sortBy` enum plus `sortDir`.

The client url is relative (`/graphql`) because it ships in the browser bundle — the vite dev
server proxies it to `:8181`, traefik routes it in production. `MONETA__…`-style
`GRAPHQL_API_URL` is vestigial: it fed a server-side houdini client that no longer exists, and
neither the compose file nor the `dev` script that still set it have any effect.

`DateTime` and `UUID` are custom scalars, configured in `houdini.config.js`; `DateTime`
unmarshals to a real `Date`.

## Schema

`schema.graphql` is **generated and checked in**, prettier-ignored, and must not be
hand-edited:

```sh
cd backend && cargo run -- schema > ../frontend/schema.graphql
```

It is also the API reference — the backend's doc comments become descriptions in the SDL.

## Verifying

```sh
npm run build && npm run check && npm run lint && npm test
```

**Run `npm run build` before `check` or `lint`.** The build triggers houdini codegen; without it
the `$houdini` types are stale or missing and you will chase type errors that are not real. If
codegen gets into a bad state, `rm -rf .houdini .svelte-kit` and rebuild.

`npm test` is vitest over the plain modules under `src/lib` — the pure ones (`money.ts`,
`decimals.ts`, `filters.ts`, `expense_utils.ts`, `table_sort`, `regex_highlight`), where the logic is worth
pinning down and no browser is needed. It has a `vitest.config.ts` of its own so it loads
neither houdini's plugin, whose watcher held every run open for ten seconds after the last
assertion, nor anything else the app needs only in order to build. **There are no component or
end-to-end tests.**

Use invented people, merchants, references, amounts and timestamps in fixtures, including the
backend's statement-parsing examples. Preserve the input format and the boundary being tested,
not the original bank line. Never copy household statements or customer identifiers into tests.
The statement formatter treats IBAN and BIC fields as opaque text, so its zeroed bank identifier
and test BIC deliberately do not identify a real account.

## Conventions worth knowing

- Indentation is **tabs** here (`.prettierrc` sets `useTabs`) and rustfmt defaults in the
  backend. Just run the formatters.
- **The UI is German; everything else is English** — labels, headings, messages and empty
  states are German, while identifiers, comments, GraphQL field names, URL paths and query
  parameters are not. A url is part of the interface a developer works with. The exception is a
  value that *is* the German text, such as a downloaded file's name.
- **TypeScript is pinned to 6 on purpose.** The 7.x Go port ships no CJS entry, so it crashes
  `svelte-check` and `eslint`, and SvelteKit, svelte-check and typescript-eslint all cap their
  peer range at `^6`. `npm outdated` will keep suggesting 7; don't take it.
- **A modal inside a `<TabItem>` cannot close itself.** Writing to a `bind:open` prop from a
  component rendered inside flowbite's tabs does not reach the parent, so the rules page closes
  its modals from the parent's `onsubmit` callback. Modals on plain pages close themselves and
  are fine as they are.
- The **login redirect** keys on `extensions.code == "UNAUTHENTICATED"` alone, so a backend that
  is down does not look like a session that ended.

## API-key management

`routes/api-keys/+page.svelte` uses the session-only `apiKeys` query/mutation namespace.
Its default is read-only with no expiry; the optional local datetime is sent as an instant.
Creation returns a token shown in a separate one-time dialog with clipboard copy. Closing
the dialog forgets the displayed token; list queries return metadata only. Removal confirms
the named key before physically deleting it. Expired rows remain visible with an
`Abgelaufen` badge and the same removal action. API-key operations do not invalidate the
financial analysis cache.


# Run, deploy and troubleshoot

## Run it

```sh
pnpm install
pnpm dev
```

The API is on port 4000, web on 3000, admin on 3001 and Metro on 8081. No settings are needed. Open `/todos` in web and in
admin side by side: a change in one shows in the other.

After pulling a change to `packages/contracts` or `packages/query`, restart `pnpm dev` and Metro. A server that keeps
running may hold the old build.

## Environment variables

Copy an app's `.env.example` to `.env`. A variable that is set in the environment itself wins over the file.

| Variable              | App        | Read when                       | Default                                                  | What it does                                                                  |
| --------------------- | ---------- | ------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `NODE_ENV`            | API        | Start                           | `production`                                             | `development` leaves `/admin` open when there is no key. `pnpm dev` sets it   |
| `PORT`                | API        | Start                           | `4000`                                                   |                                                                               |
| `CORS_ORIGINS`        | API        | Start                           | The local web and admin addresses                        | Only for browsers that call the API directly. Ours do not                     |
| `ADMIN_API_KEY`       | API, admin | Start, and per request in admin | Empty                                                    | Opens `/admin`. The same value in both, at least 32 characters without spaces |
| `API_URL`             | web, admin | Per request                     | `http://localhost:4000`                                  | Where the app's server finds the API                                          |
| `VITE_SITE_URL`       | web, admin | **Build**                       | The local address                                        | The public address. `/api` accepts changes from it                            |
| `EXPO_PUBLIC_API_URL` | mobile     | **Build**                       | The computer that runs the emulator, in development only | Where the phone finds the API. A release without it stops at the start        |

> [!WARNING]
> Everything named `VITE_…` or `EXPO_PUBLIC_…` is written into files that anyone can read. Never put a secret there.

Make a key with `openssl rand -hex 32`.

## Deploy

Nothing has been deployed yet. The plan is one DigitalOcean Droplet with Caddy or nginx in front
([ADR-0018](../decisions/ADR-0018-droplet-behind-our-own-proxy.md)).

> [!CAUTION]
> Three things to settle before the first deployment:
>
> 1. `pnpm start` of web and admin answers 403 for a public host name. See
>    [#46](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/46), which also has the Caddy and nginx files.
> 2. Nobody can sign in until #41, and admin's `/api` proxy adds the key for any caller. Whoever opens the admin site
>    and calls `/api` can delete everything. Keep it off the public internet
>    ([ADR-0017](../decisions/ADR-0017-admin-key-until-sign-in.md), [ADR-0026](../decisions/ADR-0026-auth-screens-ui-only.md)).
> 3. All data is lost when the API restarts ([ADR-0016](../decisions/ADR-0016-in-memory-storage.md)).

Checklist:

- [ ] Build web and admin with their public `https` address in `VITE_SITE_URL`
- [ ] Set `ADMIN_API_KEY` to the same value for the API and the admin app
- [ ] Do not set `NODE_ENV=development` for the API
- [ ] Run **one** API process. Two would not share todos, keys or live events
- [ ] Only the reverse proxy is reachable from outside for web and admin. The API must be reachable for phones
- [ ] The reverse proxy passes `Host` on (Caddy does; nginx needs `proxy_set_header Host $host;`)
- [ ] HTTP/2 is on. Over HTTP/1.1, about six open tabs use up the browser's connections to the site
- [ ] `text/event-stream` is not compressed by the reverse proxy
- [ ] The upload limit of the reverse proxy (1 MB in nginx) is above the largest file in the contracts

Check it afterwards:

```sh
# Reads, and a search with the QUERY method: both answer 200
curl -i https://app.example.com/api/todos
curl -i -X QUERY https://app.example.com/api/todos/search -H 'content-type: application/json' -d '{"text":"milk"}'

# A live stream: stays open and sends "ping" every 15 seconds
curl -N https://app.example.com/api/todos/changes

# A change from another site: 403
curl -i -X POST https://app.example.com/api/todos -H 'origin: https://evil.example' -H 'content-type: application/json' -d '{"title":"x"}'

# Admin calls through the web app: 404
curl -i https://app.example.com/api/admin/overview
```

## Troubleshoot

Start with the `requestId` of the error. It is in the answer's body, and the API logs unexpected errors under it.

### Starting and building

| You see                                                         | Why                                                   | Do this                                               |
| --------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------- |
| `Property 'notes' is missing in type …` in `packages/query`     | The contract has an endpoint that the client does not | Add its line, see [Add a resource](add-a-resource.md) |
| An app does not know a new endpoint or field                    | It uses the old build of `packages/contracts`         | Keep `pnpm dev` running, or build the package         |
| `ADMIN_API_KEY must be at least 32 characters without spaces …` | The key is too short or has a space                   | `openssl rand -hex 32`                                |
| `EXPO_PUBLIC_API_URL must be an http or https address`          | A release build has no address, or it is misspelled   | Set it and build again                                |
| A port is in use                                                | An earlier `pnpm dev` is still running                | `pnpm run pkill`                                      |

### The checks

`pnpm check` (and so `pnpm ci:local`) runs these before the tests; CI runs them in the `checks` job, which `verify` needs.

| Command             | Checks                                                                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`         | Rule 60's forbidden imports (apps from packages, Prisma or the API in a frontend, Node in client code, the other platform's kit) and import cycles |
| `pnpm strict`       | The constructs `rules/00-governance-and-agent-control/00-non-negotiables.md` forbids, against `quality/strict-baseline.json`                       |
| `pnpm architecture` | Feature entries, contract schemas declared again, route trees, and the runtimes of each workspace                                                  |
| `pnpm skills`       | The Claude Code skills under `.claude/skills`                                                                                                      |

| You see                                                                  | Why                                                              | Do this                                                               |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| `imports "…/features/x/…", a file inside the x feature`                  | Only a feature's `index.ts` is for code outside it               | Import from `@/features/x`; export what is needed from its `index.ts` |
| `declares XSchema, a schema that @repo/contracts already exports`        | Two schemas for one payload drift apart                          | Import it from `@repo/contracts`, or extend it under another name     |
| `routeTree.gen.ts: differs from what TanStack Router's generator writes` | The tree was edited, or a route changed without the tree         | Run `pnpm --filter @repo/web build` (or admin's) and commit the tree  |
| `… does not say where its code runs`                                     | A `package.json` lacks `"repo": { "runtimes": [...] }`           | Add the runtimes its code supports: `browser`, `node`, `react-native` |
| `… runs on react-native, but its dependency … does not support …`        | A package would load code where it cannot run                    | Depend on a package for that platform, or move the code into one      |
| `Rule 60 §…` from `pnpm lint`                                            | A forbidden import; the message says where the code goes instead | Follow the message                                                    |
| `import(no-cycle): Dependency cycle detected`                            | Two modules import each other                                    | Move what both need into a third module, or pass it in                |

### Calls that fail

| You see                                                                     | Why                                                                             | Do this                                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 503 from `/api`, and `The API could not be reached` in the web server's log | The API is down, or `API_URL` is wrong                                          | Open `API_URL` + `/health` from that server                               |
| 404 from `/api/…` for a path that the API has                               | The contract does not have it, or it is an admin path asked through web         | Add it to the contract                                                    |
| 403 `This change did not come from our own pages`                           | The address in the browser is not `VITE_SITE_URL`, and `Host` was not passed on | Build with the right address; pass `Host` on                              |
| 403 `The admin features are turned off, …`                                  | The API runs as production without a key                                        | Set `ADMIN_API_KEY`                                                       |
| 401 `This needs the key of the admin app`                                   | The two keys differ                                                             | Give both apps the same value                                             |
| 400 with `fieldErrors`                                                      | The input does not match the contract. The names say where: `body.title`        | Correct that field                                                        |
| 409 `IDEMPOTENCY_KEY_REUSED`                                                | One key was sent with two different requests                                    | Only if you set the key yourself: use a new one per change                |
| 415                                                                         | The body was not sent as JSON                                                   | Send `content-type: application/json`                                     |
| `The server sent an answer this version of the app does not understand`     | The app and the API have different contracts                                    | Build and start both again                                                |
| `Blocked request. This host … is not allowed`                               | Vite's preview server and a public host name                                    | [#46](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/46) |

### Data and live updates

| You see                                     | Why                                                                        | Do this                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| All todos are back as they were             | The API restarted, and its data is in memory                               | Nothing: this is how the demo works                                     |
| A change does not appear in another app     | Its stream is closed, or a second API process handled the change           | Look for the open `changes` request in the network tab; run one process |
| Pages stop loading with many tabs open      | HTTP/1.1 allows about six connections per site, and each stream holds one  | Close tabs. In production turn HTTP/2 on                                |
| A stream ends after a minute                | Something in between closes quiet connections sooner than every 15 seconds | Raise its limit                                                         |
| Something refused jumps back after a moment | The server said no, so the change was undone. A toast says why             | Read the toast                                                          |
| Data is up to 30 seconds old                | Data counts as fresh for 30 seconds                                        | Expected. A change or a live event refreshes it at once                 |

### Mobile

| You see                                                 | Why                                                                          | Do this                                                                                              |
| ------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| No connection from an Android emulator, API 37 or later | Expo Go may not reach the local network                                      | `adb shell pm grant host.exp.exponent android.permission.ACCESS_LOCAL_NETWORK`, then restart the app |
| No connection from a real phone                         | `localhost` is the phone itself                                              | Use the computer's address, or `adb reverse tcp:4000 tcp:4000` with `http://localhost:4000`          |
| A new address is not used                               | It is written into the bundle                                                | Restart Metro                                                                                        |
| The banner stays on "Sending 2 changes…"                | The API answers 429, 502, 503 or 504, so the changes wait and are sent again | Bring the API back. They then go in order                                                            |
| Stored data is gone after an update                     | A new app version starts without the old results. Unsent changes are kept    | Expected                                                                                             |
| A todo was added twice                                  | The API restarted, or more than 24 hours passed, between two attempts        | Known limit, see [ADR-0009](../decisions/ADR-0009-idempotency-keys.md)                               |
| Hooks fail with an error about the query client         | Two copies of TanStack Query in the bundle                                   | See "One copy of React and TanStack Query" in the [mobile README](../../apps/mobile/README.md)       |

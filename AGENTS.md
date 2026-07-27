<!-- intent-skills:start -->
## Skill Loading

Before editing files for a substantial task:
- Run `pnpm dlx @tanstack/intent@latest list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm dlx @tanstack/intent@latest load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

<!-- project-context:start -->
# Project Context

## Scaffolding

This app was generated with the TanStack CLI, then wired up with TanStack Intent:

```bash
npx @tanstack/cli@latest create my-tanstack-app --agent --package-manager pnpm --tailwind
npx @tanstack/intent@latest install
npx @tanstack/intent@latest list
```

- `create` used the default preset (`file-router` mode, TypeScript, git init, dependency install). No `--template`/add-on flags were passed, so this is the **blank TanStack Start base template** — no auth, database, ORM, testing, deployment, or other integrations were selected. Two routes only: `/` and `/about`.
- The `--tailwind` flag is deprecated as of this CLI version and was a no-op — Tailwind v4 is enabled by default in the standard Start scaffold (already present in `package.json` and `vite.config.ts`).
- `--agent` produced this AGENTS.md with the `intent-skills` block (top of file) pre-wired for every installed TanStack package.
- `intent install` refreshed the skill-loading block in AGENTS.md; `intent list` enumerated 9 intent-enabled packages / 31 skills (router-core, start-client-core, react-start, devtools, devtools-vite, devtools-event-client, router-plugin, start-server-core, virtual-file-routes).

**Before making any architectural or library-specific change** (routing, server functions, SSR, middleware, auth, deployment, devtools, etc.), run the matching `pnpm dlx @tanstack/intent@latest load <id>` command listed in the `intent-skills` block above and follow its guidance instead of guessing — the skills reflect the exact installed versions.

## Stack

- Framework: TanStack Start (React 19) + TanStack Router (file-based routing, `src/routes`)
- Styling: Tailwind CSS v4 (`@tailwindcss/vite`)
- Build tool: Vite (default toolchain from the CLI — Rolldown/rsbuild etc. were not selected)
- Package manager: pnpm
- Devtools: `@tanstack/react-devtools` + `@tanstack/router-devtools` wired into `src/routes/__root.tsx`
- Language: TypeScript (strict)

## Project structure (unchanged from CLI output)

```
src/
  components/   Header, Footer, ThemeToggle
  routes/       __root.tsx, index.tsx, about.tsx  (file-based routing)
  router.tsx    createRouter() factory
  styles.css
vite.config.ts  devtools() must stay first in the plugins array
tsr.config.json TanStack Router codegen config
```

No changes were made to this structure — it's kept as generated per the "preserve unless there's a clear reason to change it" guidance.

## Environment variables

None required. The blank starter has no server-side integrations (no database, auth provider, or external API keys), so there is no `.env` file and none is needed to run `pnpm dev` or `pnpm build`. `.env` and `*.local` are already in `.gitignore` for when env vars are introduced later. Any client-exposed env vars added in the future must be prefixed `VITE_` (see the `start-core/execution-model` intent skill for the isomorphic env var rules before adding any).

## Scripts

- `pnpm dev` — start dev server on port 3000
- `pnpm build` — production build
- `pnpm preview` — preview the production build
- `pnpm generate-routes` — manually regenerate `src/routeTree.gen.ts` (normally automatic via the router Vite plugin)

## Deployment notes

Not deployed/configured yet. This scaffold is framework-default (Vite/Nitro-based Start output) and can target Node.js, Vercel, Netlify, Cloudflare Workers, Bun, or Railway. Before picking a target, load the `start-core/deployment` intent skill (`pnpm dlx @tanstack/intent@latest load @tanstack/start-client-core#start-core/deployment`) — it covers selective SSR, SPA mode, static prerendering, and per-target config (e.g. `.wrangler`, `.output`, `.vinxi` build artifact folders are already gitignored).

## Known gotchas

- pnpm no longer reads the `pnpm.onlyBuiltDependencies` field from `package.json` (prints a warning on install). It should be moved to `pnpm-workspace.yaml` if build-script approval for `esbuild`/`lightningcss` is needed; otherwise the warning is harmless.
- `intent.skills` is not yet set in this project, so `intent list` surfaces every discovered skill source. A future TanStack Intent version will require an explicit allowlist — add one if skill noise becomes a problem.
- `devtools()` must remain the first plugin in `vite.config.ts`'s plugins array (enforced by the `devtools-vite-plugin` skill).

## Next steps

- `pnpm install` (if `node_modules` wasn't carried over) then `pnpm dev` to confirm the app boots.
- Decide on and add any real integrations (auth, database, CMS, analytics, etc.) one at a time, consulting the relevant intent skill before wiring each in.
- Pick a deployment target and load the `start-core/deployment` skill before adding target-specific config.
- Replace the placeholder copy in `src/routes/index.tsx` / `about.tsx` with real content once the app has a purpose beyond the starter.
<!-- project-context:end -->

# Contract rules every agent must follow
## DISK RULE (read this first)
Do NOT run `npm install`/`npm ci`, do NOT create `node_modules`, do NOT `git clone`, do NOT build locally. A previous agent in an earlier project left 6GB behind. Read files with `gh api repos/anchitjaincfa/runforgood/contents/<path>?ref=<branch> --jq .content | base64 -d`; write via the Git Data API (push.sh given in your prompt: one atomic commit, `force:false`); CI (GitHub Actions) is your compiler. Only temp files inside the session scratchpad dir you were given, and delete them.
## Frozen things (change only via docs/requests/<ws>.jsonl)
enums, ids, models, read-models, commands, query params, result envelope, repo operations, routes, analytics events, email taxonomy, env guard, design tokens + `src/components/ui/*`.
## Next.js 16 rules
- `params`, `searchParams`, `cookies()`, `headers()` are async: `const { slug } = await params`.
- Use `src/proxy.ts` (exists). Never author `middleware.ts`.
- Page prop types: use generated globals `PageProps<'/spots/[listingSlug]'>`, `LayoutProps<'/'>`, `RouteContext<'/api/v1/x/[id]'>` (run `next typegen`; CI does).
- Server Components call the repo directly via `getRepo()` (W3: `src/lib/repos/index.ts`) — never fetch your own `/api` route handlers.
- Repos/server modules start with `import "server-only"`. Client components (`"use client"`) must not import them. Client components receive plain read-model props and call server actions from `src/lib/actions/*` (W9).
- Cache tags: public reads `pub:listings`, `pub:listing:<id>`, `pub:race:<slug>`, `pub:charity:<slug>`, `pub:counters`; dashboards `dash:<charityId>:*` (never cached publicly). Do not read cookies/headers inside cached functions.
- Mutations revalidate EXACT tags: createListing/updateListing/setListingStatus/confirmListingByToken → `pub:listings`, `pub:listing:<id>`, `pub:counters`, `pub:charity:<slug>`.
- Money = integer minor units; format with engine `formatMoney`. Dates ISO UTC; display in the EDITION timezone with engine `formatInTz`.
- Every mutation UI shows `<PreviewNotSubmitted />` when `meta.simulated`.
- Use only `src/contract/routes.ts` builders for links.
- Every page: loading/empty/error/unauthorized handled, keyboard operable, labelled controls, no colour-only meaning.
## Preview semantics
Writes validate fully with the command zod schema, then return `ok(data, {simulated:true})` and store nothing persistently. Journeys that need state use the signed preview overlay cookie (`rf_preview`, ≤30 min, ≤3.5KB delta) owned by W3.

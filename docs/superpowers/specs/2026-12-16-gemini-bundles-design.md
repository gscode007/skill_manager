# Bundles: role-based skill sets scouted from the web by Gemini

Date: 2026-12-16 · Status: draft, awaiting approval

## Why

The user wants ready-made **role bundles** such as "Marketing team" or "Coding optimization": sets of skills that together cover one kind of work. They want them built from what people actually use, with Gemini scouting the whole public web (not only GitHub) for shared setups, skill packs and roundups. The bundles live in a new **Bundles** section of the app and refresh on a schedule.

## Goals

- A new **Bundles** tab in the UI, next to Find, Installed and Updates. A matching `skills bundles` CLI command.
- About 8–15 role bundles. Each has a name, a one-line description, its skills, the number of sources behind it, and links to those sources.
- Every skill in a bundle exists on GitHub and was chosen from its real public description.
- Skills you already have are marked installed. One button installs only the missing skills, and every skill still goes through the existing security scan and approval.
- A refresh runs periodically: when the app is opened and the saved bundles are older than the interval (`weekly` by default, or `daily`). There is also a manual refresh.
- The tab is useful without a Gemini key, because a reviewed starter set ships with the app.

## Non-goals

- No background daemon or OS scheduled task. A refresh only happens while the app or CLI runs.
- No user-defined or user-edited bundles (for now).
- No personalised bundles. The bundles are the same for everyone, and only the ✓ marks depend on you.
- No replacement for the existing Find, trending or DeepSeek features. Bundles is additive.

## Anti-goals (a failure even if it works)

- A bundle listing a skill that doesn't exist or won't install.
- Anything from this machine sent to Gemini: installed-skill names, paths, local files, tokens.
- A bundle install that skips the security scan or installs everything without the user seeing each skill.
- The tab blocking or spinning on a slow web search while saved bundles exist.
- Refreshes running more often than the interval, which burns the user's Gemini quota.

## Constraints

- **AI policy** (memory: `no-claude-api`, `gemini-bundles`): no Claude/Anthropic API. Gemini is opt-in through the `GEMINI_API_KEY` env var only, never stored in config. Gemini may receive search queries and public web or skill text, and nothing local. Every run prints or shows a notice like "privacy: sent search queries and public skill descriptions to generativelanguage.googleapis.com".
- **No SDK.** Use plain `fetch`, like [src/core/ai.ts](../../../src/core/ai.ts) does for DeepSeek, with the same error handling: never echo the request (it carries the key), and surface the network cause.
- Reuse the existing pieces: the `Cache`, `stateDir` and `writeJson` helpers in [state.ts](../../../src/core/state.ts), the `GitHub` client and skills.sh source for verification, and install/scan/approval in [install.ts](../../../src/core/install.ts).
- **UI pattern:** Next.js route handlers under `ui/app/api/*`, protected by `guard()`, with progress streamed by `ndjson()`, as in [api/trending/route.ts](../../../ui/app/api/trending/route.ts). The tab plugs into [Widget.tsx](../../../ui/components/Widget.tsx) in both the sidebar and the narrow top-tabs layout.

## Approaches considered

- **A. One grounded call returns finished bundles, then verify.** This is the simplest, but Gemini would pick skills from search snippets, and bundles get thinned when links turn out to be fake.
- **B. Search, verify, then group. (Chosen by the user.)** Several grounded search passes collect skill mentions and source links. Our code verifies each skill on GitHub and reads its public description. A second, ungrounded Gemini call groups only the verified skills into role bundles. It costs about 5–8 calls per refresh, but every skill is real and chosen on substance.
- **C. Existing finder for candidates, Gemini only groups.** This is cheapest, but it doesn't search the open web, which is the point. Rejected.

## Design

### 1. Gemini client: `src/core/gemini.ts`

- Env var `GEMINI_API_KEY`. Config block `gemini: { enabled, model, interval: "daily" | "weekly" }`, merged like `ai` in `loadConfig`.
- `generateContent` on `generativelanguage.googleapis.com/v1beta`, with the key in the `x-goog-api-key` header.
- **Grounded calls** use the `google_search` tool. Grounded output may not support a forced JSON schema on every model, so ask for JSON in the prompt and parse it leniently (strip code fences, take the outermost object). Collect source URLs from `groundingMetadata` as well as from the model's text.
- **Grouping calls** have no tools and use `responseMimeType: "application/json"`.
- `geminiAvailable(cfg)` requires **both** `GEMINI_API_KEY` and `gemini.enabled === true`. `enabled` defaults to **false**. Many developers already have a Gemini key set for other tools, so a key alone must never start sending queries to Google. The user turns scouting on with a **Turn on scouting** button in the tab, which first states what is sent and where, or with `skills bundles enable`. *(Builder's call, following the user's opt-in privacy rule.)*
- The default model is a current Flash model that supports Search grounding, and it can be changed in config. The builder checks the current model name and the free-tier grounding limits when implementing.

### 2. Scout pipeline: `src/core/bundles.ts`

1. **Search passes (grounded, about 4–6 calls).** One general pass ("skill packs and agent setups people share for Claude Code / Codex / Cursor") plus passes on role themes (marketing and growth, coding quality and performance, frontend and design, security, data and research, writing and docs). Each pass returns `{ mentions: [{ name, url?, role, sourceUrl }] }`. Gemini can see and use any public page. Queries contain only the fixed theme text.
2. **Verify (no AI).** Resolve each mention to a GitHub skill: use its direct URL if given, otherwise search GitHub or skills.sh by name, through the existing clients and cache. Fetch the repo metadata and SKILL.md description. Drop anything that doesn't resolve to a real skill. De-duplicate by repo plus skill path, and keep every source URL that mentioned a skill.
   - **Sources** are real page URLs only. Grounding metadata often gives short-lived `vertexaisearch.cloud.google.com` redirect links, so resolve each one once at scout time (a HEAD request that follows the redirect; it carries nothing local) and store the final URL. Drop any that fail. The privacy notice mentions this.
   - Google's grounding terms ask apps to show the Search Suggestions they return, so store `searchEntryPoint` from each pass and show it in a bundle's sources view. *(Builder's call.)*
3. **Group (one ungrounded call).** Send the verified skills (name, URL, public description, mention count, roles seen) and ask for 8–15 role bundles: `{ id, name, description, skills: [url] }`. Each bundle needs at least 3 skills and at most about 10, and only URLs from the input are allowed. Code then enforces this: it drops unknown URLs, drops bundles under 3 skills, and computes `sourceCount` and `sources` from step 2, never trusting the model for them.
4. **Save** `bundles.json` in `stateDir`: `{ generatedAt, model, bundles: [...], skills: {url → {name, description, stars}} }`.

If any step fails, the old `bundles.json` is kept and the error is reported.

### 3. When refreshes run

- `isStale(saved, cfg)` returns true when `generatedAt` is older than the interval (24h for daily, 7d for weekly).
- **UI:** `GET /api/bundles` returns the saved bundles (or the starter set), plus `stale`, `canRefresh` (a key is present) and `refreshing`. If the bundles are stale and a key is present, the client starts `POST /api/bundles/refresh` in the background (ndjson progress). The tab shows the current bundles the whole time, with "updated N days ago · refreshing…".
- A **lock file** in `stateDir` stops two refreshes at once (for example the UI and the CLI). A stale lock older than 30 minutes is ignored.
- After a failed refresh, the next automatic attempt waits at least 6 hours (recorded in the saved file), so a broken key or an exhausted quota doesn't retry on every open. Manual refresh always runs.
- **CLI:** `skills bundles` lists bundles and says if they're stale. It **never refreshes on its own**; only the UI refreshes automatically. `skills bundles refresh` forces a scout, sharing the same lock and backoff record. `skills bundles enable|disable` toggles `gemini.enabled`. *(Builder's call.)*
- **`skills bundles install <id>`**:
  - With no flags, it prints the bundle's missing skills and exits without installing anything.
  - With `--yes`, it installs each missing skill through the normal install path. Clean skills install. Flagged skills end as `halted` and are listed at the end with their `skills install <url> --yes` command, so each flagged skill is approved one by one.
  - A bundle-level `--yes` **never** approves a flagged skill. `needs-choice` uses the `--tool` flag if one is given; otherwise that skill is reported and skipped.
  - Exit code: 0 if everything installed, 2 if anything halted or was skipped.
  - The `skill-manager` SKILL.md gets a rule: on "install the X bundle", show the user the list first, and run with `--yes` only after they say go. *(Builder's call, following the anti-goals.)*

### 4. Starter set

`src/data/bundles.seed.json`, in the same shape as `bundles.json`, is produced by running the scout once during development and reviewed by hand before it's committed. It's used when no saved `bundles.json` exists. It's shown as "starter bundles" with its date, and it's replaced by the first successful refresh.

### 5. Bundles tab (UI)

```
Bundles                                updated 2 days ago · Refresh
──────────────────────────────────────────────────────────────────
Marketing team                                    7 skills · 3 installed
Copywriting, SEO, ad creative, launch emails and analytics.
copywriting ✓  seo-audit  ad-creative ✓  email-sequence  …
Seen in: 4 sources                       [Preview]  [Install 4 missing]
```

- Installed ✓ marks are computed locally from the inventory (`getInventory`) with the existing `markInstalled` rule from `scout.ts` (same content hash, or same name), so skills installed by hand also count and "Install missing" doesn't hit collisions. This is never sent anywhere. *(Builder's call: `InstalledSkill` has no repo field, so a repo match isn't possible.)*
- Opening a bundle lists its skills with checkboxes (missing skills ticked by default), each with a Preview (existing PreviewSheet), plus the list of source links.
- **Install missing** works through the ticked skills one at a time, using the existing install flow per skill: scan, approval for flagged skills, tool choice. It shows progress like "2 of 4". A failed or declined skill is skipped, the rest continue, and a summary appears at the end.
- With no key, the tab shows a short note: "Set GEMINI_API_KEY to scout fresh bundles weekly. Sends search queries and public skill text to Google." It never shows a blocking error.
- The privacy line appears under the "updated…" header after a refresh.

### 6. Tests

- Gemini response parsing: fenced JSON, malformed JSON, grounding metadata URLs.
- Group-step enforcement: unknown URLs dropped, small bundles dropped, source counts computed from verification.
- `isStale`, the lock and the backoff.
- Installed matching.
- No local data in requests: assert that the request bodies built by the pipeline contain no installed-skill names or local paths, using a stubbed `fetch`.

## Left to the builder

- Exact prompt wording, the theme list and the number of passes (stay at or under about 8 calls per refresh).
- Component structure inside the tab and the visual details, following the existing UI style.
- How bundle install reuses `InstallPanel`, as a queue around it or a small variant.
- File names for the route handlers and tests.

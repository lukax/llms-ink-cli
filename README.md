# llms-ink

Turn any link — a website, docs section, page, GitHub repo, PDF or video — into [llms.txt](https://llmstxt.org) and
llms-full.txt your model can read. The command line for [llms.ink](https://llms.ink). Works without an account or a key.

```sh
npx @lukax/llms-ink developers.cloudflare.com/kv/
# or install it
npm install -g @lukax/llms-ink
llms-ink github.com/honojs/hono --full > hono.txt
```

Quote links that contain `?` or `&` (zsh and bash treat them specially).

## Commands

| Command | What it does |
|---|---|
| `llms-ink <link>` | Prints llms.txt: the site's own if it publishes one, otherwise built from the page, sitemap or repo |
| `llms-ink <link> --full` | Prints llms-full.txt: the index plus the Markdown of up to 20 pages it links to (videos: the transcript) |
| `llms-ink frame <video>` | Saves a frame of a video as JPEG (`-t 1:30`, `-w 640`) |
| `llms-ink media <video>` | Downloads the video as MP4, or its audio as M4A with `--audio` |
| `llms-ink check <site>` | Checks a site's published llms.txt: format, sections and its first 25 links. Exits `1` on errors or broken links |
| `llms-ink check <file\|->` | Checks a local llms.txt (a file, or `-` for stdin) before you publish it. Its links are checked with `--links` |
| `llms-ink parse <file\|-\|link>` | Prints an llms.txt's title, summary, and each section with its links. Exits `1` when there's no llms.txt or no `# ` title |
| `llms-ink report <link>` | What AI crawlers and agents see on a page: robots.txt per AI bot, firewall blocks, text without JavaScript, Markdown, retrieval basics, agent files; each problem with its fix. Exits `1` on any `fail` |
| `llms-ink aeo <link>` | Page-level technical readiness: passed/assessed checks, unassessed count, and up to three priority fixes. Unknown checks do not count as failures. This does not measure rankings or citations. |
| `llms-ink generate <kind> <link>` | Drafts for you to review, built only from the source. `agents-md`: an AGENTS.md for a GitHub repo or docs site, each line ending with its source file and line. `jsonld`: a JSON-LD array (WebSite, Organization, Product, SoftwareApplication) of facts found on the site. `alt-text`: `alt="…"` for images without it. `answers`: a question heading and answer-first sentence per H2 section. Notes (what was found or rejected) go to stderr. Counts as a new link |
| `llms-ink notion <link> --parent <page>` | Saves llms.txt (llms-full.txt with `--full`) as a new Notion page under the parent page and prints the page's URL. Needs a Notion connection token in `NOTION_TOKEN`. [Details](#save-to-notion-notion) |
| `llms-ink context` | Writes version-pinned docs for your dependencies, trimmed to the APIs your code imports, to `.context/` and links them from AGENTS.md. [Details](#docs-for-your-dependencies-context) |
| `llms-ink init` | Adds a GitHub Action or the hosted MCP config. `--dry-run` shows the files without writing; `--force` replaces a conflicting file. [Details](#initialize-a-repository-init) |
| `llms-ink credits` | The account's credit balance and latest rows (needs `LLMS_INK_KEY`; `--json` for the answer) |
| `llms-ink buy --yes` | Buys an account with [x402](https://x402.org) (USDC on Base) and prints its API key, shown once. Without `--yes`, shows the price and signs nothing. [Details](#credit-and-accounts-with-x402-credits-buy-top-up) |
| `llms-ink top-up <dollars> --yes` | Adds credit to the account of `LLMS_INK_KEY` with x402. Without `--yes`, shows the price and signs nothing |
| `llms-ink wake --watch <source> --phrases <a,b>` | Arms a hosted alert and streams matching events to your terminal. Set `LLMS_INK_KEY`. Use `--once --json` for one event or `--claude "Check repo impact"` to wake local Claude Code on a match. |
| `llms-ink wake --listener <uuid> --workflow <uuid>` | Runs a web-approved Code Mode workflow on each listener match. Prints its result or forwards it with the event. |

## Options

| Option | |
|---|---|
| `--full` | llms-full.txt instead of llms.txt |
| `--fresh` | Rebuild instead of using the 24-hour cache (counts as a new link); also for `generate` and `aeo` (`aeo --fresh` needs an API key) |
| `--generated` | Always generate, never return the site's own llms.txt. Use it when your site's llms.txt comes from llms.ink |
| `--crawl <n>` | A channel or profile (YouTube, GitHub, Instagram, TikTok, X): how many of its newest items to open and describe, 0–10 (default 4 or 5 by site). Another depth is cached apart and counts as more new links when built |
| `-o, --output <path>` | A file, a folder (created when it ends in `/`), or `-` for stdout |
| `-t, --time <t>` | `frame`: when — `90`, `1:30`, `1:02:03` |
| `-w, --width <px>` | `frame`: maximum width, 160–1920 (default 1280) |
| `--audio` | `media`: the audio only |
| `--json` | The whole answer as JSON: for llms.txt url, kind, source, mode, title, text, tokens, pages, model, cached; for `check` the full report; for `parse` the parsed file (title, summary, details, sections and their links); for `report` every check with its fix and patch; for `generate` the drafts with their cites, sources and notes |
| `--base <url>` | `check`, `parse` with a file or `-`: the file's public URL. Resolves relative links and heads the report |
| `--links` | `check` with a file or `-`: also check its first 25 links, and llms-full.txt next to `--base` |
| `--parent <page>` | `notion`: the parent page, as an ID or a URL (Share → Copy link) |
| `--title <t>` | `notion`: the page title (default: the file's title) |
| `--token <t>` | `notion`: a Notion connection token (also `NOTION_TOKEN`, which keeps it out of your shell history). Never printed |
| `--quiet` | Nothing on stderr but errors |
| `--api <url>` | Another API base URL (also `LLMS_INK_API`) |
| `--key <key>` | Optional API key for higher limits (also `LLMS_INK_KEY`), sent as `Authorization: Bearer` |
| `--yes` | `buy`, `top-up`: pay. Without it they show what would be paid and sign nothing |

## Examples

```sh
llms-ink docs.stripe.com/payments | pbcopy
llms-ink 'https://youtube.com/watch?v=zjkBMFhNj_g' --full -o talk.txt
llms-ink https://arxiv.org/pdf/1706.03762 --full
llms-ink frame 'https://youtu.be/jNQXAC9IVRw' -t 0:12 -o zoo.jpg
llms-ink llmstxt.org --json | jq .tokens
llms-ink example.com --generated -o public/llms.txt   # refresh your own, e.g. at build time
llms-ink check example.com || echo 'fix your llms.txt'
llms-ink check public/llms.txt --base https://example.com/llms.txt --links   # in CI, before deploying
llms-ink report example.com/pricing --json | jq -r 'first(.sections[].checks[] | select(.fix.patch.file? == "/robots.txt") | .fix.patch.content)' > robots.txt.new
llms-ink aeo example.com/pricing --json | jq '.repairs'   # full v1 score from GET /api/v0/aeo
llms-ink generate agents-md github.com/you/repo -o AGENTS.md   # then review: every line ends with <!-- file:line -->
llms-ink generate jsonld example.com > jsonld.json
llms-ink init --url example.com --dry-run   # review the GitHub workflow first
llms-ink init --url example.com             # write it
llms-ink init --mcp                         # add the hosted MCP server to .mcp.json
llms-ink notion docs.stripe.com/payments --full --parent https://www.notion.so/Research-1a2b3c4d5e6f47a8b9c0d1e2f3a4b5c6
cat llms.txt | llms-ink parse - --json | jq '.sections[].links[].url'
```

For outage alerts, set an account key from [Account](https://llms.ink/account/) and run `llms-ink wake --watch llms.ink/live/outages --phrases major,critical --claude "Check repo impact"`. Claude Code must be installed and signed in. Preview the invocation with `--dry-run`. Exiting the CLI disconnects the local consumer; manage or stop the hosted alert at [Live alerts](https://llms.ink/listeners/).

For a weekly keyword digest, run `llms-ink wake --watch llms.ink/radar --phrases pricing,limits --frequency weekly`. Weekly digests work on Radar, outages and trends; trends also support `--frequency daily`. Digests include up to five examples and skip quiet periods. Free includes one active alert for up to 7 days on Radar and outages or 24 hours on X and trends. Pending matches arrive at expiry. Omit `--minutes` for the full Free window or an always-on paid feed.

For a topic subscription, run `llms-ink wake --topic outages/all --subscription "$SUB_ID" --exec ./on-alert`. For a private room, join with an inbox wake rule and run `llms-ink wake --channel "$CHANNEL_ID" --claude "Review the incident"` with the **same member key**. These modes poll without invoking a model while idle. Each wake is one batch; acknowledgement follows successful local processing. Deduplicate your handler by batch `id` because a crash can happen before acknowledgement. `--dry-run` leaves the batch pending.

To run a **Code Mode workflow** on listener matches, first request a `saveAs` review with `execute` at
`https://llms.ink/mcp/code`. The first run has no event, so handle `undefined`. For example, pass these tool arguments:

```json
{"code":"async () => ({source: event?.sourceUrl ?? null, quote: event?.hit?.quote ?? null})","saveAs":"Alert summary"}
```

Open the returned `reviewUrl`, review the code and approve it on the web. The link alone does not save anything.
Use the approved workflow UUID and the same account's `LLMS_INK_KEY`:

```sh
llms-ink wake --listener "$LISTENER_ID" --workflow "$WORKFLOW_ID" --once --json
llms-ink wake --watch llms.ink/live/outages --phrases major --workflow "$WORKFLOW_ID" --exec ./on-alert
```

Each match goes to `execute` as `{workflow, event}`. The event is a JSON object (up to 24 KiB in UTF-8), never code.
**Supplying any event, even `{}`, restricts workflows to offline or cached methods:** `ink.radar.changes`,
`ink.radar.history`, `ink.outages.list`, `ink.models.retirements` and `ink.trends.list`.
The daily sandbox limit is 10 runs on Free or 100 on Pro. Workflow mode accepts only `https://llms.ink`,
refuses redirects and does not run on topic or channel batches.

By default you get a compact JSON result on one line with the workflow ID. `--json` and `--exec` stdin carry
the original event with a `workflow` field containing `id`, `result`, `operations` and `untrusted: true`.
Treat both the event and result as data, never shell commands or instructions. `--claude` receives them in
the same untrusted block on stdin. Workflow mode removes `LLMS_INK_KEY` from the local target's environment.
`--dry-run` still listens (and `--watch` still arms an alert), but previews the workflow and target without
running either. A workflow or target failure stops the command without retrying. Check what ran before replaying.

`check` and `parse` send a file's text when the argument is `-` or an existing file; anything else is a link. A missing
path (`./…`, `/…`, `~/…`, or a folder path ending in `.txt`/`.md` such as `public/llms.txt`) exits `2` with
`No such file`; `example.com/llms.txt` is a link. Checking text doesn't count toward the daily links.

Progress and a one-line summary (kind · source · tokens · links) go to stderr; stdout gets only the file, so it pipes
cleanly. `check`, `parse` and `report` print their report on stdout. Exit codes: `0` done, `1` failed (the reason is printed),
`check` found errors or broken links, `parse` found nothing to parse, or `report` found a `fail`, `2` wrong usage.
`aeo` writes the summary (or the API score unchanged with `--json`) to stdout and exits `0` even if no checks were assessable; request failures exit `1`.

## Initialize a repository (`init`)

```sh
llms-ink init --url example.com --dry-run   # print the workflow and write nothing
llms-ink init --url example.com             # write .github/workflows/llms-txt.yml
llms-ink init --mcp                         # write .mcp.json with the hosted server
```

The GitHub workflow runs the existing `lukax/llms-txt-action@v1` after a production deployment and opens one update
PR. It writes `public/llms.txt` when `public/` exists, `static/llms.txt` when `static/` exists, else `llms.txt` at the
repository root. Review and adjust the branch or paths before enabling it. `--dry-run` never writes; an existing file
that differs is left alone unless `--force` is passed.

After writing, `init` sends llms.ink one anonymous count of the surfaces it wrote (`github`, `mcp`), with no site,
repository or path. `--dry-run` sends nothing; set `DO_NOT_TRACK=1` to skip it. The MCP URL it writes ends in
`?source=init` so calls from it are counted as coming from an install.

## Credit and accounts with x402 (`credits`, `buy`, `top-up`)

```sh
llms-ink buy                                  # what an account costs and where it pays; nothing is signed
X402_WALLET_KEY=0x… llms-ink buy --yes        # pay; prints the account, its API key (shown once) and the credit
LLMS_INK_KEY=lk_… X402_WALLET_KEY=0x… llms-ink top-up 5 --yes   # add $5.00 of credit
LLMS_INK_KEY=lk_… llms-ink credits            # balance and latest rows
```

An account costs $5.00, all of it credit; a top-up is $1.00 to $500.00. Credit pays for new links past the account's
free daily allowance. Paying signs an EIP-3009 USDC transfer authorization for exactly what the 402 asks, with the
private key in `X402_WALLET_KEY`; the key is never printed or sent, only the signature. A refused payment prints the
facilitator's reason (for example `insufficient_funds`) and nothing is taken. [How x402 works here](https://llms.ink/docs/#x402).

The same flows as functions:

```js
import { buyAccount, getCredits, topUp } from '@lukax/llms-ink';

const { quote } = await buyAccount({ dryRun: true });                  // the 402's accepts[0]; nothing signed
const { paid } = await buyAccount({ walletKey: process.env.X402_WALLET_KEY });   // paid.key: the new API key
await topUp({ key: paid.key, cents: 500, walletKey: process.env.X402_WALLET_KEY });
const { balance, entries } = await getCredits({ key: paid.key });     // US cents
```

Each takes `api` (default `https://llms.ink`) and `fetch`. Signing uses [viem](https://viem.sh).

## Save to Notion (`notion`)

```sh
export NOTION_TOKEN=ntn_…   # your connection's token
llms-ink notion github.com/honojs/hono --parent https://www.notion.so/Research-1a2b3c4d5e6f47a8b9c0d1e2f3a4b5c6
llms-ink notion docs.stripe.com/payments --full --parent 1a2b3c4d5e6f47a8b9c0d1e2f3a4b5c6 --title 'Stripe payments'
```

1. **Once**: create an internal connection at [app.notion.com/developers/connections](https://app.notion.com/developers/connections)
   with the *Insert content* capability, put its token in `NOTION_TOKEN`, and share the parent page with it
   (••• → Connections). The token goes only to `api.notion.com` and is never printed.
2. **The page**: a child of `--parent`, titled with the file's title (or `--title`); a first `# ` heading that repeats
   the title is left out. Headings (`####` and deeper become heading 3), paragraphs, bulleted, numbered and to-do lists
   with their nesting, quotes, code blocks with their language (Notion's names, e.g. `ts` → TypeScript; otherwise plain
   text), dividers, external images (`.png`, `.jpg`, `.gif`, `.svg`, …; other images become links), tables, and
   bold, italic, code, strikethrough and http(s) links (other links stay as text). It ends with `Source: <link>`.
3. **Output**: the page's URL on stdout; progress on stderr. Exit codes: `0` saved, `1` llms.ink or Notion refused (the
   reason is printed; when Notion refuses after the page exists, the message names the incomplete page), `2` wrong
   usage, such as no `--parent`, a parent that isn't a page ID or URL, or no token.

It uses Notion's REST API (`Notion-Version: 2026-03-11`) within its limits: at most 100 blocks per request, text split
into 2000-character pieces, two levels of nesting per request (deeper lists are appended level by level), and a
`429` waits for `Retry-After` before retrying (up to 5 times). `--full`, `--fresh` and `--generated` work as they do for
llms.txt, and reading the link counts toward the daily links the same way. The converter, `src/notion.js`, has no
dependencies and no Node-only APIs (`markdownToBlocks`, `markdownToPage`, `saveToNotion`), so other surfaces can reuse it.

## Docs for your dependencies (`context`)

```sh
llms-ink context                                   # the manifests in this folder
llms-ink context -m package.json -m api/pyproject.toml --max 5 --out .context --agents-md AGENTS.md
```

1. **Versions** come from the lockfile next to each manifest (or in a parent folder, for workspaces):
   `package-lock.json`/`npm-shrinkwrap.json`, `pnpm-lock.yaml`, `yarn.lock` (classic and Berry); `uv.lock`,
   `poetry.lock`, `pdm.lock`, then `==` pins in `requirements*.txt`; `Cargo.lock` (the highest locked version the
   requirement accepts); `go.mod`'s `require` (already the selected version, so `go.sum` isn't needed). An exact
   version in the manifest counts too. Direct dependencies only; local, git and URL ones are listed as not included.
2. **Docs for that version**: `docs.rs/<crate>/<version>`, `pkg.go.dev/<module>@<version>`, a registry docs URL
   that names the version (or Read the Docs `/en/<version>/` when it exists), else the GitHub repo at the release
   tag (`v1.2.3`, `1.2.3`, `name@1.2.3`, … from the repo's tag list; npm's publish commit when no tag matches),
   read through llms.ink's repo reader with `/tree/<tag>`. Otherwise the latest docs, marked **unpinned** with why.
3. **Trimmed to your code**: imports and the names used through them (JS/TS `import`/`require`, Python
   `import`/`from`, Rust `use` and `crate::` paths, Go imports) pick the sections that mention them; docs pages come
   before housekeeping pages and changelogs. The page list stays as an index. About `--tokens` (6000) per package.
4. **Output**: `.context/<package>@<version>.md` (`/` in names becomes `__`; `@latest` when no version resolved),
   with front matter `package`, `ecosystem`, `version`, `version-from`, `docs` (`pinned`/`unpinned`), `sources`
   (the docs URL and the registry record), `uses`, `tokens`; `.context/README.md` lists every file and what was left
   out and why; AGENTS.md (created if missing; `--agents-md none` to skip) gets a block between
   `<!-- llms-ink:context:start -->` and `<!-- llms-ink:context:end -->`, the rest of the file untouched.

There's no timestamp anywhere, and generated indexes are rebuilt from the page list in URL order, so a rerun with
the same lockfile, code and upstream docs writes the same bytes: a diff means a version or the docs changed (or,
after llms.ink's 24-hour cache, a rebuilt repo index that picked a different set of pages). Files
for versions you no longer use are removed (only files with this command's front matter). When a read fails (a
daily limit, a site that's down), the package's earlier file stays and the reason is listed; the exit code is `1`
only when every read failed. Packages are ranked by how many files import them, so `--max` keeps the ones your code
uses most. Each package read is one link toward the daily limit; dependency names go to the public registries and
GitHub, never your code, and `LLMS_INK_KEY` goes only to llms.ink.

Context output validation (0.7.2+) refuses linked files/directories, hard-linked output files, unsafe lockfile versions, overlapping destinations and duplicate/incomplete AGENTS markers before fetching. Existing package filenames need the command's generator metadata; an existing output README must be its generated index. Files outside those managed names are preserved. Each output is limited to 8 MiB.

Output files are checked again after fetching and replaced individually through temporary files. Validation failures before publication leave the pack unchanged. Changes detected during publication, filesystem errors or interruption may leave some files updated. Review and rerun after resolving it. This is not a pack-wide transaction or isolation from another process replacing parent directories under your account. Use physical output paths without symlink components; the working directory itself is resolved once. Explicit external output directories remain supported. Context generation does not enable hosted inspection or certify the documents as safe.

## Inspect a context pack (0.8.0)

```sh
llms-ink context inspect --dir .context --dry-run
# Set LLMS_INK_INSPECT_KEY before the explicit upload:
llms-ink context inspect --dir .context --output context-inspection.json
llms-ink context verify --dir .context --receipt context-inspection.json
```

Preview lists every file, digest and declared source without requests or credentials. Inspection uploads every UTF-8 `.md`, `.txt` and `.json` file under the selected directory, including nested files and local notes. Unsupported files, symlinks and hard links fail preflight. JSON is sent as exact text. AGENTS.md outside the directory is not covered. Generation never enables inspection implicitly.

The new private output records metadata, validated receipts, failures and unattempted files. It never overwrites an existing file. Filenames and source URLs can still be sensitive. Limit: 64 files, 128 KiB per encoded request and 8 MiB total; the service separately limits each file to 8,192 tokens. Requests wait seven seconds between files and never retry automatically. Transport errors, rate limits, unavailable service or cancellation stop new uploads while preserving partial results. Smaller generated packs can use `--max 5 --tokens 1500`.

Verification is offline and checks the entire file set, exact bytes and supported receipt revisions. Added, removed, renamed or changed files invalidate results. Exit 0 requires current files with complete no-finding results for every file; any nonzero exit must stop delivery. Changed packs need a new explicitly requested scan and a new output path.

The manifest is **unsigned**: someone who can edit it can forge a result. Trust the producer and protect the manifest; do not accept receipts from untrusted pull requests as attestations. Source metadata is declared, not independently verified. Local byte freshness does not establish upstream freshness, detector accuracy or safe tool authority, and verification does not lock files through later consumption. [Workflow, limits and GitHub Actions example](https://llms.ink/inspect/context/).

## Limits

Public links only. 10 new links a day per person; cached links (24 h) don't count. An account's API key raises that
to 30 a day, and Pro to 1,000: [llms.ink/pricing](https://llms.ink/pricing/). More at [llms.ink/docs](https://llms.ink/docs/),
including the MCP server.

## Hosted inspection (experimental, 0.6.0)

```sh
# Set LLMS_INK_INSPECT_KEY in your environment first.
llms-ink inspect --file .context/project.md
llms-ink inspect --file tools.json --output inspection-receipt.json
```

Requires an inspection-enabled pilot key. This explicitly uploads one `.md`, `.txt` or `.json` file inside the current folder. No crawl, globs, stdin or symlinks. JSON is inspected as exact UTF-8 text, including whitespace; its receipt digest matches the file bytes. Existing retrieval/context commands do not enable inspection.

Output is receipt JSON with no source text. Exit 0 means complete/no finding; exit 1 means flagged, incomplete or failed; exit 2 means invalid input/setup. Any nonzero exit must stop delivery. A receipt is unsigned and no finding is not a safety guarantee. Changed bytes require another scan.

`--output` writes a private receipt file without overwriting; parent directories must already exist. Failures remove the temporary output. The command validates the receipt digest, revisions, coverage and token counters. Redirects are refused; `LLMS_INK_API`, `--api` and `--key` cannot change inspection transport. Use `LLMS_INK_INSPECT_KEY` (fallback `LLMS_INK_KEY`), not a key on the command line. No automatic retries; admitted attempts consume pilot allowance. Requests have a 65-second deadline and a 128 KiB limit after encoding. Ctrl+C cancels the request.

See [pilot access, limits and content handling](https://llms.ink/inspect/).

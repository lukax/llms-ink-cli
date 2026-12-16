# Changelog

## 0.14.0 — 2026-12-16

- `wake --listener <id> --workflow <id>` runs a Code Mode workflow you approved on the web for each match. Print the result or pass it and the event to a local command. Event workflows can use cached feeds, not arbitrary URLs.
- `wake --watch` supports weekly digests for Radar, outages and trends, and daily digests for trends. `--json` includes the digest and workflow result when present.

## 0.13.1 — 2026-12-01

The v0.13.0 tag failed release CI before publication: the workflow ran tests without installing the new `viem` dependency. The workflow now installs dependencies first. The old tag is unchanged.

## 0.13.0 — 2026-12-01 (not published)

- `wake` creates an inbox alert and waits for real matches before starting a local read-only Claude Code task or a configured command. No public receiver needed.
- `wake --topic <slug> --subscription <id>` and `wake --channel <ch_id>` read a topic subscription or room inbox. A batch is acknowledged only after the local command exits 0.
- `listen` now reports new transcript lines and sections from the reconnect snapshot instead of missing matches during a disconnect. `--keep` no longer skips early lines of the next session.
- Add `credits`, `buy` and `top-up`: read an account's credit, buy an account, or add credit, paid with x402 (USDC on Base) from the wallet key in `X402_WALLET_KEY`. `buy` and `top-up` pay only with `--yes`. Also exported as `getCredits`, `buyAccount` and `topUp`. Adds `viem` as a dependency.
- `--help` gave old limits (“a free API key raises that to 1000 a day”). It now says an account's key raises them to 300 a day and Pro to 1,000, as the README does.

## 0.12.0 — 2026-11-24

- Add `listen <live link>`: follow a YouTube live, Twitch or Kick stream and print one line per new section, finished summary, change in chat mood or status (`--json`: one object per line). `--match <re>` prints only matching events (transcript lines included) and status changes; `--until <re>` stops at the first match. `--lines` adds every transcript line; `--keep` starts a new session when one ends. Starting a session needs an API key; without one, `listen` follows a running session. Chat messages are never printed.

## 0.11.0 — 2026-11-21

- Breaking API change followed: `--fresh`, `--generated` and `check --links` now send `fresh=true`, `native=false` and `links=true`. The API rejects the `1`/`0` forms older versions send, so those three options need this version.

## 0.10.0 — 2026-11-18

- Add `--crawl <n>`: how many of a channel's or profile's newest items llms.ink opens and describes (the API's `crawl`, 0–10). A depth other than the site's default is cached apart and counts as ceil(n ÷ default) new links when built.
- `init --mcp` merges the `llms-ink` server into an existing `.mcp.json` and keeps the other servers. `--force` is needed only when a different `llms-ink` entry exists; an `.mcp.json` that isn't valid JSON is refused.
- `init` finds the repository root from the current directory up and writes there, so it works from a subdirectory.

## 0.9.1 — 2026-11-17

- The workflow `init` writes sets `LLMS_INK_SOURCE: init` on the Action step, so llms.ink can count runs from an install (Action 1.5.1+). Remove the line to opt out.

## 0.9.0 — 2026-11-17

- Add `init`: write a reviewed GitHub workflow (`--github --url`, the default) that runs `lukax/llms-txt-action@v1` in PR mode after a production deployment, or the hosted MCP server in `.mcp.json` (`--mcp`). It shows each file as a diff, `--dry-run` writes nothing, and a differing file is never replaced without `--force`.
- After writing, `init` sends one anonymous count of the surfaces it wrote (`github`, `mcp`); no site, repository or path. `--dry-run` sends nothing; `DO_NOT_TRACK=1` skips it. The written MCP URL carries `?source=init`.
- API requests send `User-Agent: llms-ink-cli/<version>`.

## 0.8.0 — 2026-11-15

- Add explicit `context inspect --dir --dry-run` previews and hosted whole-pack inspection with private, exclusive manifests. Record exact file bytes/digests, declared sources, validated receipts and partial failures; never upload during generation.
- Add offline `context verify --dir --receipt`: reject changed file sets, changed bytes, unsupported receipts and incomplete runs. Records remain unsigned and cannot grant tool authority or establish content safety.
- Bound the complete selected tree before uploads; refuse links and unsupported files. Pace requests without retries and preserve interrupted results on SIGINT/SIGTERM.

## 0.7.2 — 2026-11-15

- Validate context output paths, locked versions and AGENTS merge markers before fetching or writing. Refuse symlinks, hard links, unmanaged destination collisions and overlapping output paths.
- Check for output changes after fetching; replace individual files atomically and retain unrelated files. Pack-wide rollback and hostile concurrent directory replacement are outside this boundary.
- Add regression cases reproducing the prior redirected writes and partial updates. Context generation remains separate from hosted inspection.

The v0.7.1 tag was cancelled before publication after static checks identified a deprecated `process.umask()` getter. Version 0.7.2 lets file creation apply the mask atomically and preserves an existing file's permissions without reading the process-wide mask. The old tag is unchanged.

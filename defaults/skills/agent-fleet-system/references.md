# References

## Permission Modes

| Mode | Unblocked commands | Blocked (deny list) | Best for |
|---|---|---|---|
| bypassPermissions | Auto-runs everything | Hard-blocked | Trusted agents with a blacklist |
| dontAsk | Only allow-listed | Hard-blocked | Locked-down agents with a whitelist |
| acceptEdits | File edits auto-approved | Hard-blocked | Agents editing files only |
| auto | Classifier decides; asks only when risky | Hard-blocked | Adaptive interactive safety |
| plan | Read-only | Hard-blocked | Research/analysis |
| default | Prompts for permission | Hard-blocked | Not useful for headless |

These are the Claude Code permission modes. **Codex agents** use sandbox levels instead — `workspace-write` / `read-only` (and `bypassPermissions` maps to full access); values map to the nearest equivalent. `Bash(...)` allow/deny rules translate to Codex execpolicy where possible (command-prefix patterns only). **Pi agents** have no native sandbox or permission prompts: `plan` / `read-only` restrict tools to `read,grep,find,ls`, while translatable `Bash(...)` deny rules run through a generated gate extension. Pi allowlists are not closed and its deny gate is a guardrail, not a security boundary. See `tools.md` for details. The "Claude Code CLI Flags" section below applies only to `claude-code` agents.

## Claude Sandbox Settings (fleet-wide)

Two fleet-wide toggles in Settings → Agent Fleet project Claude Code's own sandbox settings into every `claude-code` agent run. Both are off by default and Claude-only:

| Setting | Projects | Use when |
|---|---|---|
| Strict Claude sandbox network allowlist | `sandbox.network.strictAllowlist: true` | Your Claude settings already define the allowed domains — otherwise runs lose network access |
| Disable Claude filesystem sandbox | `sandbox.filesystem.disabled: true` | Claude's filesystem sandbox conflicts with an external sandbox |

They are written to a temporary `settings.local.json` alongside the agent's permission rules for the duration of the run, then cleaned up. Existing files are restored. `permissions.json` allow/deny rules still apply; disabling the filesystem sandbox does not disable those rules.

## Cron Expression Format

Five fields: `minute hour day-of-month month day-of-week`

| Field | Values | Special |
|---|---|---|
| Minute | 0-59 | `*/N` = every N minutes |
| Hour | 0-23 | `*/N` = every N hours |
| Day of month | 1-31 | `*` = every day |
| Month | 1-12 | `*` = every month |
| Day of week | 0-7 (0,7=Sun) | `1-5` = weekdays |

Examples:
- `*/15 * * * *` — every 15 minutes
- `0 9 * * *` — daily at 9 AM
- `0 9 * * 1-5` — weekdays at 9 AM
- `30 18 * * 5` — Fridays at 6:30 PM
- `0 0 1 * *` — first of every month at midnight

## Claude Code CLI Flags

The plugin spawns Claude Code with:
```
claude -p --output-format stream-json --verbose [--model <model>] \
  [--max-budget-usd <n>] [--max-turns <n>] [--forward-subagent-text] \
  [--json-schema '<schema>']
```

The prompt is sent on stdin. Interactive chat also runs print/SDK mode with
`--input-format stream-json --include-partial-messages`. MCP load failures from
the init event are recorded in the run note and shown on both the run and MCP pages.

## CLI Versions

Agent Fleet detects CLI versions at startup and warns below the supported baselines: **Claude Code 2.1.219+**, **Codex 0.146.0+**, and **Pi 0.84.2+**.

Known-old builds gate version-sensitive behavior with an actionable error rather than silently dropping a safety or output contract. An unparseable version remains unknown and passes the requested flags: a loud CLI rejection is safer than silently ignoring a spend cap or schema.

Startup warnings are visible but non-blocking — an out-of-date CLI can still run where its supported feature set allows.

## Pi Backend

Install Pi with `npm install -g --ignore-scripts @earendil-works/pi-coding-agent`, then run `pi` and use `/login`. Set `adapter: pi`; the agent/task model may be any Pi-supported value, including provider-qualified IDs such as `openai-codex/gpt-5.6-terra`. The editor's model list comes from `pi --list-models`, so it only shows models exposed by connected providers.

Pi uses one persistent `--mode rpc` process per chat and steers a running turn when a follow-up arrives. Structured output, tasks, heartbeat, channels, memory, effort, and run logs follow the fleet contract. Pi cost is a catalog-priced estimate; `max_budget_usd` and `max_turns` are audit-only. For MCP, install `pi install npm:pi-mcp-adapter`; fleet registry entries are then projected through a temporary overlay.

**Billing:** Claude Pro/Max used through Pi is third-party harness traffic and draws per-token from Anthropic extra usage, not Claude plan limits. Keep subscription-funded Anthropic agents on `claude-code`; Pi is the normal choice here for OpenAI subscription models, API-key providers, or a mixed-provider roster.

On macOS/Linux, commands run through a login shell (`/bin/zsh -l -c` or `/bin/bash -l -c`) so shell profile environment variables are available. On Windows, commands spawn directly — Windows inherits environment variables from the system without a shell wrapper.

## Environment Variables

API tokens and secrets should be set in your shell profile:
- **macOS:** `~/.zshenv` or `~/.zprofile`
- **Linux:** `~/.bashrc` or `~/.profile`
- **Windows:** System Environment Variables (Settings → System → Advanced → Environment Variables)

These are inherited by all agent processes. Never store tokens in vault files.

## Channel Types

| Type | Transport | Status |
|---|---|---|
| slack | Socket Mode WebSocket + Assistants API | Supported |
| telegram | Long-poll via HTTPS (getUpdates) | Supported |
| discord | Gateway WebSocket + REST | Supported (since 0.14.0) |

**Slack requirements:** Slack app with Socket Mode enabled, bot token (xoxb-) + app-level token (xapp-), scopes: chat:write, im:history, im:read, im:write, app_mentions:read, assistant:write, commands.

**Telegram requirements:** Bot created via @BotFather, bot token. Optional: disable privacy mode for group access, enable threaded mode for forum topics.

**Discord requirements:** Bot created at the Discord Developer Portal with the **Message Content** privileged intent enabled (without it the bot receives empty message text), bot token. Invite with scopes `bot` + `applications.commands` and permissions Send Messages + Read Message History — or just DM the bot. Supports `@agent-name` routing, the `/agents` slash picker, and image attachments; the allowlist is enforced on the authenticated sender's numeric Discord user id.

**Channel constraints:**
- Agents with `approval_required` cannot be bound to channels (would deadlock)
- Credentials are stored in the OS keychain via Obsidian's SecretStorage API (macOS Keychain, Windows Credential Manager, Linux Secret Service)
- `allowed_users` is checked against the platform's verified sender field

## Heartbeat vs Tasks

| | Heartbeat | Task |
|---|---|---|
| Defined in | HEARTBEAT.md in agent folder | _fleet/tasks/<name>.md |
| Prompt source | Heartbeat body | Task body |
| "Run Now" button | Uses heartbeat instruction | Uses task prompt |
| Delivery | Run log + optional channel post (`channel` in HEARTBEAT.md) | Run log + optional channel post (`channel` in task frontmatter) |
| Scope | One per agent | Many per agent |
| Best for | Autonomous periodic monitoring | Specific scheduled work items |

## File Naming Conventions

- Agent folders: lowercase, kebab-case (`my-agent`)
- Skill folders: lowercase, kebab-case (`git-operations`)
- Task files: lowercase, kebab-case (`check-deploy.md`)
- Channel files: lowercase, kebab-case (`my-slack.md`)
- Run logs: auto-generated (`HHMMSS-agent-task.md`)

## Model Resolution

When a run happens, the model passed to the selected adapter is resolved in this order:

1. **`task.model`** — per-task override (if set and non-empty)
2. **`agent.model`** — per-agent setting (canonical home: `config.md` for folder agents)
3. **`settings.defaultModel`** — plugin-wide default
4. If all three are empty or one of the sentinels (`""`, `"default"`, `"subscription"`), `--model` is omitted → CLI picks its subscription default.

For Claude Code, aliases (`opus`, `sonnet`, `haiku`, `fable`) are future-proof across Anthropic deployment targets. Codex uses its own slugs, such as `gpt-5.6-sol`, `gpt-5.6-terra`, and `gpt-5.6-luna`. Pi accepts bare IDs, fuzzy patterns, provider-qualified IDs, and optional thinking suffixes; prefer provider-qualified values when two providers expose similar names. Use **Custom** for pinned IDs when reproducibility matters.

Run log frontmatter records both the requested value and `resolved_concrete_model` for audit traceability.

## Shared Subscription Rate Limits

All `claude-code` agents authenticate through the same Claude Pro/Max subscription. The rate-limit window (typically 5-hour rolling) is **shared across those agents**. A single context-full agent burning quota on retries will cause other agents to fail requests until the window resets.

Mitigations:
- Set `auto_compact_threshold` on chat-heavy agents so long sessions auto-summarize before they exhaust capacity.
- Use cheaper per-task overrides (`haiku` on Claude, `openai-codex/gpt-5.6-luna` on Pi) for routine work. Remember that Anthropic models reached through Pi use extra-usage billing rather than Claude plan quota.
- The chat stats strip shows the current quota window type and reset time — hover the `CONTEXT` pill for details.

## Error Handling in Chat

When the CLI returns an error result (context overflow, rate limit, auth issue), the session:
- Emits an `error` stream event with a human-readable reason drawn from `api_error_status` / `subtype` / `result`
- Renders a red error bubble in the chat: `Error: <reason>`
- Flips `isStreaming` back to false so the stop button clears and the user can send another message

A configurable watchdog (default 10 minutes; tunable via plugin Settings → "Chat watchdog timeout") additionally protects against CLI subprocess hangs: if no stream events arrive while streaming, the turn is auto-rejected, the process is killed, and a timeout error is surfaced in the chat. This guarantees the chat never gets permanently stuck.

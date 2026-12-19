# Session recap

## Commands

`/recap` and `/user-messages` are aliases.

```text
/recap                                  recap the current session in the browser
/recap --messages                       plain transcript: full answers, no tool lines, no summaries
/recap --full                           full answers, keep the recap chrome
/recap --limit 20                       only the last 20 exchanges
/recap --preview 600                    longer collapsed preview (default 320 chars)
/recap --text --no-open                 write a plain-text recap instead
/recap --summarize --yes                add model-written TL;DRs per exchange
/recap --summarize --model opencode-go/deepseek-v4-flash
/recap auto on | off | status           keep summaries fresh after every turn
/recap help                             show all options
```

| Flag | Meaning |
| --- | --- |
| `--limit <n>` | Keep only the last `n` exchanges |
| `--preview <chars>` | Collapsed answer preview length |
| `--full` | Disable answer truncation |
| `--messages` | Plain transcript: full answers, no tool lines, no summaries |
| `--text` | Write `.txt` instead of `.html` (does not open a browser) |
| `--no-open` | Do not launch the browser |
| `--summarize` | Add cached model-written TL;DRs |
| `--model <provider/id>` | Summarizer model for `--summarize` |
| `--yes` | Skip the summarize cost confirmation |
| `help`, `--help` | Show all options |
| `auto on\|off\|status` | Persist the background summarizer setting |

Recaps can contain private conversation data. Review files before sharing. Model summaries are optional and can incur costs. Configure `PI_RECAP_MODEL` to select a separate model.

## Configuration

| Setting | Env | Notes |
| --- | --- | --- |
| Output directory | `PI_RECAP_DIR` | Default `~/.pi/agent/recaps` |
| Summarizer model | `PI_RECAP_MODEL` | `provider/model-id` |
| Auto summaries | `PI_RECAP_AUTO` | `1`/`0`, overrides settings |
| Retention | `PI_RECAP_RETENTION_DAYS` | Default 14; `0` keeps recaps forever |
| Settings `dir` | — | Relative paths resolve against the recap dir |
| Settings `model` | — | Same format as `PI_RECAP_MODEL` |
| Settings `retentionDays` | — | Same as the env variable |

`PI_RECAP_DIR` also moves `settings.json`, which is handy for tests.

## Limitations

- Markdown support is a practical subset (headings, lists, tables, fenced and
  inline code, emphasis, links, blockquotes, rules); full CommonMark edge cases
  are out of scope. `--text` output stays plain Markdown source.
- Summaries depend on provider auth; without it, `--summarize` warns and the
  truncated recap is still written.
- Cross-session browsing/index is not part of this package.

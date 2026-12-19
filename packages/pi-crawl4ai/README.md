# Crawl

Use `crawl` to collect pages, then `crawl_read` for evidence. Run `/crawl-status` to check the service.

## Configure the service and register tools

Set `CRAWL4AI_BASE_URL` or configure `crawl4ai.json`. See [settings, limits and examples](REFERENCE.md) and [.env.example](.env.example). Enable interaction only on compatible services.

## File-first output and activation

General sessions discover tools on demand. Specialists pin `crawl` and `crawl_read`. Saving is on by default. With `save: false`, omitted text cannot be recovered locally.

## Saved source evidence and precise reads

Pass the exact path returned by the tool. Use `/crawl-sessions` to locate a manifest and `/crawl-cleanup dry-run` before applying cleanup. Defaults are 20 sessions, 7 days and a soft 512 MiB limit.

### Retry one page with DeepSeek Fetch

Use `fallback=true` only for a public URL you can share with DeepSeek. A blocked or challenged page can be retried as Markdown. Check the recorded provider before citing it.

See the [reference](REFERENCE.md) for PDF reads, interaction, BM25, Trafilatura, specialist roles and troubleshooting.

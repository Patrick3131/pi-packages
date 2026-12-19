# Discovery

Use `/tools list` to inspect the catalog and `/tools explain <name>` to check availability. Reddit and YouTube are available on demand. Search, answers, Ad Library, social and Amazon require opt-in.

Enable a provider with `/tools enable web_answer`, then `/reload`. Explicit denials take precedence.

| Task | Starting point |
| --- | --- |
| Cited answers or raw URLs | `web_answer` or `web_search_searxng` |
| Meta, Google or LinkedIn ads | `ad_library` |
| Instagram and TikTok | `social_profile`, `social_post`, `social_profile_posts` |
| Videos and transcripts | `youtube_search`, `youtube_channel`, `youtube_video`, `youtube_transcript` |
| Community research | `reddit` |

See the [provider reference](REFERENCE.md) for setup, limits, Amazon tools and examples. For Node applications use [Melon Data](../melon-data).

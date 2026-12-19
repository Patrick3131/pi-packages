# Skill mentions

## Syntax

| Written | Result |
| --- | --- |
| `$<name>` anywhere | expanded in place |
| `/skill:<name>` anywhere except the first token | expanded in place |
| `\$<name>` / `\/skill:<name>` | literal, no expansion |
| `/skill:<name>` as the first token | left alone; Pi expands it afterwards |

- Several mentions in one message are all expanded, in the order written.
- Mentioning the same skill twice expands it once; later mentions degrade to the
  bare skill name so the body is not duplicated in context.
- A `$` token only expands when it names a **loaded** skill. Anything else stays
  as literal text — including shell text like `$target`, `$HOME`, `$1`, `$(pwd)`
  and `${VAR}` — so prompts and code snippets are safe, and no warning is raised.
- The explicit `/skill:<name>` spelling *is* reported when the name is unknown,
  because that spelling is an unambiguously deliberate request.
- A known skill whose `SKILL.md` cannot be read is reported and left as written.

Expansion produces exactly what `/skill:<name>` produces:

```
<skill name="alpha" location="/abs/path/skills/alpha/SKILL.md">
References are relative to /abs/path/skills/alpha.

…SKILL.md body, frontmatter stripped…
</skill>
```

# Pi toolkit

Install the [root Git package](../../README.md#installation) once. Each feature has its own entry point under `src/features` so saved filters can select them independently.

- [Tools](src/features/tools) inspects availability and changes activation.
- [Presets](src/features/presets) selects a named session setup.
- [Inline actions](src/features/inline-actions) change settings from the draft.
- [Skill mentions](src/features/skill-mentions) expand loaded skills.
- `/overview` opens My Pi with runtime and cached Git information.

Use `/reload` after changing registration. An opt-in allows discovery. Explicit denials still apply.

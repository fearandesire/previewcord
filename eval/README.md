# Fresh-agent eval

Measures whether an agent that has only [`skills/previewcord/SKILL.md`](../skills/previewcord/SKILL.md) and the `previewcord` CLI builds a realistic bot UI correctly on its first run, with no human help.

- `tasks.ts`: 16 briefs (ticket panel, paginated embed, Components V2 settings card, modal form, poll select, role picker, leaderboard, V2 gallery announcement, ephemeral confirm, webhook welcome, discord.js builders module, V2 shop card, fixing a payload Discord rejects, isolated export of a modal, a V2 card with uploaded images, a before/after comparison) and a check per brief.
- `reference/`: a known-good solution per task, so a broken check or brief fails CI instead of the agents.
- `results/<run>/`: what each agent delivered, scored again on every CI run so a validator or CLI change that would have failed a recorded answer shows up.
- `score.ts`: a task succeeds when the deliverable loads, `validate` reports no errors, every check passes, and the agent rendered a PNG.

## Run

```bash
bun eval/seed.ts ~/eval-run            # one directory per task with TASK.md and seed files
# give each fresh agent: SKILL.md, the CLI on PATH, and one task directory; nothing else
bun --conditions=@previewcord/source eval/score.ts ~/eval-run
```

CI runs `score.ts eval/reference --no-png --all` and the same on every folder in `eval/results/`. A recorded run lists the tasks it failed in `run.json`.

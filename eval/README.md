# Fresh-agent eval

Measures whether an agent that has only [`skills/previewcord/SKILL.md`](../skills/previewcord/SKILL.md) and the `previewcord` CLI builds a realistic bot UI correctly on its first run, with no human help.

- `tasks.ts`: 16 briefs (ticket panel, paginated embed, Components V2 settings card, modal form, poll select, role picker, leaderboard, V2 gallery announcement, ephemeral confirm, webhook welcome, discord.js builders module, V2 shop card, fixing a payload Discord rejects, isolated export of a modal, a V2 card with uploaded images, a before/after comparison) and a check per brief. These were used to build the tool and its skill.
- `heldout.ts`: 8 held-out briefs added on 2026-12-25, after the tool and skill existed, for the no-tool vs previewcord benchmark: a V2 rules card, a modal form, a deployment embed, a native poll, a Collapsible FAQ, a 28-channel overview, a giveaway panel and a moderation select. None was used to build the tool; some cover areas also touched by development briefs with different details (see the benchmark notes below).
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

## Held-out benchmark: no-tool vs previewcord

`benchmark.ts` seeds one directory per held-out brief for an arm and scores what the agents deliver:

```bash
bun --conditions=@previewcord/source eval/benchmark.ts seed <runDir> --arm no-tool
bun --conditions=@previewcord/source eval/benchmark.ts seed <runDir> --arm previewcord
# give one fresh agent each brief directory (TASK.md says what the arm may use)
bun --conditions=@previewcord/source eval/benchmark.ts score <runDir> --json
bun --conditions=@previewcord/source eval/benchmark.ts table eval/results
```

- **no-tool arm**: the agent writes `payload.json` with no previewcord CLI or skill.
- **previewcord arm**: the same model and briefs, with the CLI on PATH and `SKILL.md` beside the task directory.

**Judge:** the local previewcord validator (141 rules, the same `validate` that agrees with 213 of 218 payloads posted to Discord's API on 2026-12-23, not a blind test) with zero errors, plus the brief's checks. The benchmark payloads were not posted to Discord, so the verdict is the local validator's, not Discord's. A task passes when both hold; whether the agent rendered a PNG is recorded but not required.

The briefs were written after the tool existed and none was used to build it; three cover areas also touched by development briefs with different details (modal form, channel list, game-night poll), so read "held-out" as new rather than topic-disjoint.

The table and raw payloads are in [`results/README.md`](results/README.md).

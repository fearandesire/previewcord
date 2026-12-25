# Working on previewcord

This guide is for coding agents (and people) changing this repository. If you only want to _use_ the tool in a bot project, read [skills/previewcord/SKILL.md](skills/previewcord/SKILL.md) instead.

previewcord draws Discord messages and modals from the JSON a bot sends, and checks that JSON against Discord's limits. `CLAUDE.md` imports this file, so edit only this one.

## Set up and check

You need [Bun](https://bun.sh).

```bash
bun install
bun run build                    # needed once: some checks and the playground read dist/
bun run render in.json -o out.png   # run the CLI's render command from source
```

Before you open a pull request, run the checks your change can affect. CI runs all of them.

| Check            | Command                                        |
| ---------------- | ---------------------------------------------- |
| Lint             | `bun run lint`                                 |
| Format           | `bun run format:check` (fix: `bun run format`) |
| Typecheck        | `bun run typecheck`                            |
| Unit tests       | `bun run test`                                 |
| Visual baselines | `bun run test:visual`                          |
| PNG output       | `bun run -F @previewcord/png test`             |
| Coverage matrix  | `bun run coverage --check`                     |
| First picture    | `bun run first-picture`                        |

The visual and PNG tests need Chromium: `bunx playwright install chromium`. The first-picture benchmark downloads Chromium for its without-browser runs; [docs/first-picture.md](docs/first-picture.md) explains it. Use `bun run test`, not `bun test`, which reads `dist/` instead of your source.

## Where things live

| Path                | What it does                                                                        |
| ------------------- | ----------------------------------------------------------------------------------- |
| `packages/core`     | React components that draw every message, component and modal. All drawing is here. |
| `packages/png`      | Screenshots the `core` components in Chromium, or writes standalone HTML.           |
| `packages/builders` | Turns discord.js builders and other input shapes into API JSON.                     |
| `packages/validate` | Checks payloads against Discord's limits. No dependencies.                          |
| `packages/cli`      | The `previewcord` command and the one-call API. Bundles the packages above.         |
| `packages/fidelity` | Private. Coverage matrix and the comparison with real Discord.                      |
| `apps/playground`   | Browser playground.                                                                 |
| `fixtures/`         | Example payloads used by tests. Good input for trying a change.                     |
| `skills/`           | The agent skill that users install.                                                 |
| `eval/`             | Tasks that measure whether a fresh agent can use the skill.                         |

## Read before you change code

1. [CONTEXT.md](CONTEXT.md): terms and design values.
2. [docs/decisions/](docs/decisions/README.md): the decision record for the area you're changing.
3. [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md): accepted trade-offs. Don't "fix" one without an issue first.

## Rules

- Draw only in `core`. `png` and `builders` never reimplement rendering.
- Use the `discord-api-types/v10` shapes directly. Don't wrap them in new types.
- Colors, sizes and radii match the values Discord's client uses.
- Render with `renderToStaticMarkup`, never `renderToString`.
- Keep dependencies where they are: `core` stays small, `playwright-core` belongs to `png` and `cli`, discord.js is an optional peer of `builders`, `validate` has none.
- Don't add Tailwind at runtime. The optional stylesheet is precompiled.
- Never edit generated files by hand: `packages/core/src/tokens/discord.generated.ts` (`bun run tokens:extract`), `packages/core/src/lib/emoji.generated.ts` (`bun run emoji:build`), `docs/coverage.md` (`bun run coverage`), `docs/previews/`, `docs/gallery/hero.gif` and `docs/gallery/hero.png` (`bun --conditions=@previewcord/source scripts/build-previews.ts`, needs ffmpeg).
- When you change a CLI option, exit code or JSON field, update `--help`, `packages/cli/README.md` and the skill in the same pull request.

## Tests

- Logic gets a `bun test` unit test beside its package.
- A new or changed component gets a Playwright baseline in `packages/core/tests-visual/`. Look at every image you update.
- Tests run real Chromium. Don't mock Playwright.

## Pull requests

- One change per pull request. Squash merge it: the title becomes the changelog line, so write a [Conventional Commits](https://www.conventionalcommits.org/) title that says what a user will notice, such as `fix(core): clip long embed titles`. Types and examples are in [CONTRIBUTING.md](CONTRIBUTING.md#write-a-title-the-changelog-can-use).
- Never edit `CHANGELOG.md`, a package version or `.release-please-manifest.json`. release-please writes them in its release pull request, and merging that pull request publishes to npm.
- Fill in the template. Show before and after pictures for anything visible.
- Work isn't finished until CI is green on the latest commit and someone other than the author has reviewed that commit. Then a maintainer merges it, or an agent a maintainer has told to. Never bypass branch protection.
- Publishing a release always needs a maintainer's separate go-ahead. See [docs/agents/release-checklist.md](docs/agents/release-checklist.md).
- Issues are on GitHub. [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md) explains the labels.

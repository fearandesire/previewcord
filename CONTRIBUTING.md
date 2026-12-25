# Contributing to previewcord

This guide covers setup, the checks to run before you open a pull request, and the rules that keep the renderer faithful to the Discord client.

## Set up

1. Install [Bun](https://bun.sh). CI uses Bun 1.4.3 on Linux.
2. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/fearandesire/previewcord.git previewcord
   cd previewcord
   bun install
   ```

3. Install the Chromium build that Playwright uses, unless Google Chrome is already installed (the PNG renderer falls back to it, see ADR 0010; the visual tests still need Playwright's build):

   ```bash
   bunx playwright install chromium
   ```

4. Build `core`. The visual tests and the playground import its `dist` output.

   ```bash
   bun run build
   ```

To run your build as the `previewcord` command anywhere on your machine, link it. `bun link` puts it in `~/.bun/bin`:

```bash
cd packages/cli && bun link
```

To check staged files on every commit, install the [lefthook](https://github.com/evilmartians/lefthook) pre-commit hook. It runs `oxfmt --check` and `oxlint` on your staged files.

```bash
bunx lefthook install
```

`bun run render in.json -o out.png` runs the CLI's `render` command from source; try it on a file in `fixtures/smoke/`. For another command, run `bun --conditions=@previewcord/source packages/cli/src/cli.ts validate in.json`.

If Playwright cannot launch its bundled Chromium, set `PLAYWRIGHT_EXECUTABLE_PATH` to a Chromium binary. The PNG renderer and the visual tests both read it.

## Read before you change code

- [CONTEXT.md](CONTEXT.md) defines the domain terms and lists the design token values.
- [docs/decisions/](docs/decisions/README.md) holds the architecture decision records. Read the one for the area you are changing.
- [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md) lists accepted trade-offs. Don't open a pull request that "fixes" one of them without discussing it in an issue first.

## Run the checks

Run these before you open a pull request:

| Check            | Command                            |
| ---------------- | ---------------------------------- |
| Lint             | `bun run lint`                     |
| Format           | `bun run format:check`             |
| Build            | `bun run build`                    |
| Typecheck        | `bun run typecheck`                |
| Unit tests       | `bun run test`                     |
| PNG output test  | `bun run -F @previewcord/png test` |
| Visual baselines | `bun run test:visual`              |
| First picture    | `bun run first-picture`            |

To fix formatting, run `bun run format`.

Packages import each other through the `@previewcord/source` export condition, which points at `src/` inside the workspace and is absent for published consumers (they get `dist/`). `bun run test` and the root `tsconfig.json` enable it; plain `bun test` resolves `dist/` and needs `bun run build` first. `bun scripts/smoke-package.ts` packs every package and checks it as an installed dependency on Node and Bun, with the size and cold-start budgets in `budgets.json`. `bun run first-picture` measures `npx -y previewcord demo` with and without a browser and enforces `firstPictureWithBrowserSec` and `firstPictureNoBrowserSec` in `budgets.json`; [docs/first-picture.md](docs/first-picture.md) explains the timing method and the local npm registry it uses.

CI runs every check in the table on each pull request. Visual baselines render with pinned open test fonts (`packages/core/tests-visual/support.ts`), so they match on any Linux machine; refresh them with `bun run test:visual -- --update-snapshots` when a rendering change is intended, and review the new images. Wrap test pages with `setVisualContent` from that file.

## Work with visual baselines

The visual tests in `packages/core/tests-visual/` render each message with the real components in Chromium. Playwright compares each screenshot with a committed baseline PNG in `packages/core/tests-visual/__snapshots__/`. A test fails when the pixels differ.

Baseline file names end in the platform, such as `-chromium-linux.png`. Playwright picks the file that matches your operating system. The Linux baselines are the reference set. Screenshots depend on the fonts installed on the machine, so a baseline made on a different system can differ by a pixel or two.

After an intended visual change, rebuild `core` and regenerate the baselines:

```bash
bun run -F @previewcord/core build
bunx playwright test --update-snapshots
```

Open each changed PNG and confirm that the difference is the one you meant to make. Commit the updated baselines with the change that caused them.

## Keep the rendering faithful

The goal is a preview that looks like the Discord client. These rules protect that goal:

- Components take `discord-api-types/v10` shapes directly, such as `APIEmbed` and `APIActionRowComponent`. Don't add wrapper types around them.
- Colors, sizes, and radii must match the values the Discord client uses. The token values live in `packages/core/src/tokens/discord.generated.ts`, which `bun run tokens:extract` writes, and [CONTEXT.md](CONTEXT.md) lists the ones that matter most.
- All rendering lives in `@previewcord/core`. `png` screenshots the `core` components and `builders` converts input. Neither package renders anything itself.
- The PNG pipeline uses `renderToStaticMarkup`. Don't switch it to `renderToString`.
- Each new component needs a Playwright visual baseline.

Keep dependencies where they belong. `core` depends only on `discord-api-types`, `highlight.js` and `tailwind-merge`. `playwright-core` belongs to `png` and `cli`, and discord.js is an optional peer of `builders`.

## Test the right way

- Pure logic, such as field layout, color conversion, and attachment URIs, gets `bun test` unit tests next to the package.
- Components get Playwright visual baselines.
- Don't mock Playwright. Tests run real Chromium.

## Commits and pull requests

- Keep one change per pull request.
- Write commit messages and the pull request title in [Conventional Commits](https://www.conventionalcommits.org/) form. Pull requests are squash merged, so **the title becomes the line in [CHANGELOG.md](CHANGELOG.md)** and the GitHub release notes. A CI check rejects a title in the wrong form.
- Fill in the pull request template. It asks for the outcome, before and after pictures for any visual change, and the checks you ran with their results.
- A maintainer reviews and merges.
- To report a bug or propose a feature, open an issue with the matching template.

## Write a title the changelog can use

The form is `type(scope): subject`. Write the subject for someone who uses previewcord and has not seen the code: say what they will notice.

| Type                                                | Changelog section | Use it for                                  |
| --------------------------------------------------- | ----------------- | ------------------------------------------- |
| `feat`                                              | Features          | Something a user can now do                 |
| `fix`                                               | Fixes             | Something that was wrong and now works      |
| `perf`                                              | Performance       | Faster or smaller                           |
| `revert`                                            | Reverts           | Undoing an earlier change                   |
| `docs`                                              | Documentation     | Documentation only, including docs fixes    |
| `refactor`, `test`, `build`, `ci`, `chore`, `style` | Not listed        | Work a user of the packages does not notice |

- The scope is the package or area: `cli`, `core`, `png`, `builders`, `validate`, `skill`.
- Good: `fix(core): clip long embed titles instead of overflowing the embed`. Unclear: `fix: title bug`.
- For a breaking change, add `!` to the title (`feat(cli)!: rename --out to --output`). It gets its own section. To say there what to do about it, use the block below with a `BREAKING CHANGE:` paragraph.
- To correct the line after a merge, add this to the merged pull request's description, and the next run of the release workflow uses it:

  ```text
  BEGIN_COMMIT_OVERRIDE
  feat(cli)!: rename --out to --output

  BREAKING CHANGE: replace --out with --output in your scripts.
  END_COMMIT_OVERRIDE
  ```

## Releases

[release-please](https://github.com/googleapis/release-please) keeps a release pull request open with the next version and its changelog entry. Merging it is the release: it tags `v<version>`, publishes the GitHub release and starts the npm publish. Only a maintainer decides when to merge it. While the version is below 1.0, `feat` and `fix` raise the patch number and a breaking change raises the minor number.

If you work with a coding agent, point it at [AGENTS.md](AGENTS.md).

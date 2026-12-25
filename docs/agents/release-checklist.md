# Public-release checklist

A maintainer gate, not permission to publish. Passing CI does not authorize a release.

## Decisions only the maintainer makes

- [ ] Package names: `previewcord` and the `@previewcord` scope. Neither was on the npm registry on 2026-12-24; check again and create the `previewcord` npm organization before the first publish.
- [ ] Font policy: gg sans and gg mono are proprietary and are not bundled; `previewcord fonts` fetches them at the user's request into a per-user cache.
- [ ] Version, changelog and publish timing.

## Review before the first publish

- [ ] Repository **and Git history** scanned for secrets, private message data, proprietary screenshots, fonts and copied code.
- [ ] Asset provenance: `THIRD_PARTY_NOTICES.md` still matches what each package bundles, and the maintainer has decided on the Discord material it lists.

- [ ] Wording implies no Discord endorsement and no pixel parity guarantee.
- [ ] A vulnerability reporting route is named in `SECURITY.md`. Turn on GitHub private reporting as soon as the repository is public.

## Reproduce on the release commit

- [ ] `bun install --frozen-lockfile`, `bun run lint`, `bun run format:check`, `bun run build`, `bun run typecheck`, `bun run test`, `bun run test:visual`.
- [ ] `bun scripts/smoke-package.ts`: publint, attw, packed consumers on Node and Bun, CLI, real PNG, and `budgets.json`.
- [ ] Inspect each tarball (`bun pm pack`): compiled JS and declarations only, `workspace:` ranges rewritten, correct `bin`.
- [ ] Publish only with `scripts/publish.sh`. It packs with `bun pm pack` (rewrites `workspace:` ranges) and publishes the tarballs; never run `npm publish` in a package folder.

## Order of the first release

The docs install from npm, so **the repository must not go public before the packages are live**.

1. Run `bash scripts/publish.sh` on a clean checkout of `origin/main`. It publishes `validate`, `core`, `builders`, `png`, then `cli`, and skips versions already on npm, so run it again after a partial failure.
2. Make the repository public straight after.
3. Run the README's commands logged out.

## Later releases

`.github/workflows/release.yml` publishes when a `v<version>` tag is pushed (a GitHub release creates one). It uses npm trusted publishing, which attaches provenance once the repository is public.

1. On npmjs.com, for each of the five packages: Settings, Trusted Publisher, GitHub Actions. Organization or user `fearandesire`, repository `previewcord`, workflow filename `release.yml`, environment name empty, and allow `npm publish`. A new entry expires unless it publishes within 2 days, so add it just before the release.
2. Bump the version in all five `package.json` files, run `bun install` so `bun.lock` records it, and merge.
3. Publish a GitHub release tagged `v<version>` on `main`.

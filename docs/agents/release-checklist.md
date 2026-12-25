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

`.github/workflows/release-please.yml` keeps a release pull request open. Merging it bumps all five versions and `bun.lock`, writes `CHANGELOG.md`, tags `v<version>` and publishes the GitHub release. The tag starts `.github/workflows/release.yml`, which publishes to npm. It uses npm trusted publishing, which attaches provenance once the repository is public.

Once, before the first automated release:

1. On npmjs.com, for each of the five packages: Settings, Trusted Publisher, GitHub Actions. Organization or user `fearandesire`, repository `previewcord`, workflow filename `release.yml`, environment name empty, and allow `npm publish`. A new entry expires unless it publishes within 2 days, so add it just before merging the release pull request.
2. Install the `fnx-cascade-bot` GitHub App on this repository, and add its `CASCADE_APP_ID` and `CASCADE_APP_PRIVATE_KEY` as Actions secrets. Without them the release workflow only warns.

Before merging the first release after 0.1.0, remove the "0.1.0" wording in its own pull request: `README.md`, `packages/cli/README.md`, `skills/README.md` and `skills/previewcord/SKILL.md`.

For each release, read the release pull request and merge it. Don't create tags or releases by hand. To choose the version yourself, put this block in a merged pull request's description. All three lines inside it are needed:

```text
BEGIN_COMMIT_OVERRIDE
chore: release 0.2.0

Release-As: 0.2.0
END_COMMIT_OVERRIDE
```

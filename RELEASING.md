# Releasing

`.github/workflows/release.yml` publishes to npm. It runs when a `v*.*.*` tag is pushed, or by hand from the Actions tab.

## One-time setup

1. On npmjs.com, open the package settings and add a trusted publisher for GitHub Actions: owner `ytahirkose`, repository `draggable-react-drawer`, workflow `release.yml`, environment `npm`.
2. In the GitHub repository, create an environment named `npm` (Settings → Environments). Add required reviewers and limit it to `main` and `v*` tags. Without reviewers, a pushed tag publishes right away.
3. Once trusted publishing works, set the npm package to "Require two-factor authentication and disallow tokens" and delete the `NPM_TOKEN` secret if there is one. The workflow does not use it.

## Each release

1. Run `npm version X.Y.Z --no-git-tag-version`. Update `CHANGELOG.md`, `llms.txt` and `demo/index.html`.
2. Run `npm run prepublishOnly`.
3. Push `main`. Then run `git tag vX.Y.Z && git push origin vX.Y.Z`.

To rehearse, start the workflow by hand. It does a dry run unless you clear the `dry_run` box.

## What the workflow checks

- The tag matches the version in `package.json`, and the commit is on `origin/main`.
- If the version is already on npm, the run ends without publishing.
- `latest` is used only for a stable version above the current one. For a prerelease or a backport, run it by hand and fill in `dist_tag`.
- The `verify` job has no credentials. It tests and packs the tarball, and the `publish` job uploads that file without running any package scripts.

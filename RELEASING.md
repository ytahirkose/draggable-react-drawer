# Releasing draggable-react-drawer

`.github/workflows/release.yml` publishes pushed `v*.*.*` tags using npm trusted publishing (OIDC) with SLSA provenance attestation.

## One-time setup

1. On npmjs.com (`https://www.npmjs.com/package/draggable-react-drawer/access`), register **Trusted Publisher → GitHub Actions**:
   - Owner: `ytahirkose`
   - Repository: `draggable-react-drawer`
   - Workflow filename: `release.yml`
   - Environment: `npm`
2. Ensure GitHub Environment `npm` exists (`Settings → Environments → npm`).

## Each release

1. Bump version (`npm version X.Y.Z --no-git-tag-version`), update `CHANGELOG.md`, `llms.txt`, and `demo/index.html`.
2. Run `npm run prepublishOnly`.
3. Push `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`.

# Contributing

Bug reports and pull requests are welcome.

## Setup

You need Node.js 22.18 or newer for development. The published package itself supports Node 18 and up.

```bash
git clone https://github.com/ytahirkose/draggable-react-drawer.git
cd draggable-react-drawer
npm ci --ignore-scripts
```

## Checks

```bash
npm run type-check
npm run lint
npm test
npm run build
npm run test:dist   # loads the built files, run it after the build
```

`npm run prepublishOnly` runs all of them in that order.

To try a change in a browser, build and serve the demo with your local bundle:

```bash
npm run build
mkdir -p _site && cp -r demo/. _site/ && cp -r dist _site/dist
npx serve _site
```

CI runs the full suite on Node 22, 24 and 26 with React 18 and 19. Node 18 and 20 are end-of-life and the build tools no longer run on them. For those two, CI type-checks, builds with Node 24, then loads and server-renders the bundles on the old version.

## Code changes

- Add a test that fails without your fix.
- jsdom has no layout, scrolling or real focus order. For drag, focus and scroll changes, also try the demo in a browser, with touch emulation if it matters.
- Run focus and effect tests under `<React.StrictMode>` as well. Its double mount has caused bugs before.
- Document new props in `docs/GUIDE.md` and `llms.txt`. A test fails if you forget.
- Do not rename props or change defaults. That needs a major version.
- Do not add runtime dependencies.
- Describe user-visible changes under `## [Unreleased]` in `CHANGELOG.md`.

[AGENTS.md](AGENTS.md) describes the source files and the rules the code has to keep.

## Bug reports

Please include the package and React versions, the browser and device, and a small example that shows the problem. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Releases

See [RELEASING.md](RELEASING.md).

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

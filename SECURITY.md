# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `2.7.x` | Yes |
| `< 2.7.0` | No (upgrade to the latest `2.7.x`) |

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately via GitHub private vulnerability reporting ([Security → Report a vulnerability](https://github.com/ytahirkose/draggable-react-drawer/security/advisories/new)) rather than opening a public issue.

Include:
- Affected version (`draggable-react-drawer@x.y.z`)
- Minimal reproduction (CodeSandbox, test snippet, or browser steps)
- Expected vs. actual impact

We aim to acknowledge reports within 72 hours and ship verified fixes promptly.

## Security Model

- **Zero runtime dependencies:** Only `react` and `react-dom` (`>=18`) are peer dependencies — minimal supply-chain surface.
- **No dynamic code or HTML injection:** The library never uses `eval`, `new Function`, `innerHTML`, `dangerouslySetInnerHTML`, network requests, cookies, or `localStorage`.
- **Selector safety:** `backgroundScaleTarget` is passed to `document.querySelectorAll` inside a `try/catch` block and filtered strictly to `HTMLElement` instances so malformed selectors cannot crash the application.
- **DOM & global state hygiene:** Body scroll locking, background wrapper inline styles, event listeners, timers, and `requestAnimationFrame` loops are ref-counted and restored cleanly on close and unmount. The lock count, open-drawer stack and background-scale registry are shared by every copy of the library on the page (ESM + CJS, or two installed versions from 2.7.1 on), so copies cannot restore each other's styles.
- **Input validation:** Numeric props (`animationDuration`, `dismissThreshold`, `zIndex`, `snapPoints`, `verticalRatio`, `setHeight`) guard against `NaN` / `Infinity` and clamp to safe ranges.
- **Browser-safe declarations:** Published bundles and `.d.ts` / `.d.cts` files contain zero Node-only APIs or types.

## Releases and supply chain

- From 2.7.1 on, for releases published via `.github/workflows/release.yml`: they come from the protected `npm-publish` environment with npm trusted publishing (OIDC) and provenance (2.7.0 and earlier were published manually and carry no provenance). Check `npm view draggable-react-drawer --json` / the npm page for the provenance attestation linking each version to its commit and workflow run.
- For those releases, the published tarball is the one built and tested by the credential-free `verify` job; `npm publish` runs with `--ignore-scripts`.
- GitHub Actions are pinned by commit SHA; Dependabot (with a release-age cooldown) proposes updates for npm dev dependencies and actions.

# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `2.5.x` | Yes |
| `< 2.5.0` | No (upgrade to latest `2.5.x`) |

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately via [GitHub Security Advisories](https://github.com/ytahirkose/draggable-react-drawer/security/advisories/new) or by contacting the maintainer directly through the repository profile rather than opening a public issue.

Include:
- Affected version (`draggable-react-drawer@x.y.z`)
- Minimal reproduction (CodeSandbox, test snippet, or browser steps)
- Expected vs. actual impact

We aim to acknowledge reports within 72 hours and ship verified fixes promptly.

## Security Model

- **Zero runtime dependencies:** Only `react` and `react-dom` (`>=18`) are peer dependencies — minimal supply-chain surface.
- **No dynamic code or HTML injection:** The library never uses `eval`, `new Function`, `innerHTML`, `dangerouslySetInnerHTML`, network requests, cookies, or `localStorage`.
- **Selector safety:** `backgroundScaleTarget` is passed to `document.querySelectorAll` inside a `try/catch` block and filtered strictly to `HTMLElement` instances so malformed selectors cannot crash the application.
- **DOM & global state hygiene:** Body scroll locking, background wrapper inline styles, event listeners, timers, and `requestAnimationFrame` loops are ref-counted and restored cleanly on close and unmount.
- **Input validation:** Numeric props (`animationDuration`, `dismissThreshold`, `zIndex`, `snapPoints`, `verticalRatio`, `setHeight`) guard against `NaN` / `Infinity` and clamp to safe ranges.
- **Browser-safe declarations:** Published bundles and `.d.ts` / `.d.cts` files contain zero Node-only APIs or types.

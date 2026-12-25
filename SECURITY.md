# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `2.7.x` | Yes |
| `< 2.7.0` | No. Upgrade to the latest `2.7.x`. |

## Reporting a vulnerability

Please report privately through GitHub: [Security → Report a vulnerability](https://github.com/ytahirkose/draggable-react-drawer/security/advisories/new). Do not open a public issue.

Include the version, a small reproduction, and what an attacker could do with it.

This project has one maintainer. Expect a first answer within a week. Confirmed problems are fixed in a new release and described in a GitHub advisory. How long a fix takes depends on the problem.

## What the library does and does not do

- It has no runtime dependencies. `react` and `react-dom` are peer dependencies.
- It makes no network requests and stores nothing (no cookies, no `localStorage`). There is no telemetry and no install script.
- It does not use `eval`, `new Function`, `innerHTML` or `dangerouslySetInnerHTML`, so it works under Trusted Types.
- Your `children` are rendered by React. If you put unsafe HTML into them yourself, the drawer does not sanitize it.
- `backgroundScaleTarget` is passed to `document.querySelectorAll`. An invalid selector is ignored. Do not build it from user input: a valid selector picks the element that gets scaled.
- While open it changes inline styles on `<body>`, on `<html>` when that element has its own overflow, and on the scaled background element. It restores them on close and unmount.
- Copies of the library on one page share a small state object on `globalThis` (scroll-lock count, open drawers). Any script on the page can read or change it. It holds no user data.

### Content Security Policy

In the browser, styles are set through the DOM, which a strict `style-src` allows. Server-rendered markup is different. A drawer that is rendered open on the server carries `style` attributes. A strict policy blocks them, and React does not set them again when it hydrates, so the drawer stays unstyled. With such a policy, start with `open={false}` and open the drawer in an effect. Closed drawers render nothing on the server.

## Releases

- Since 2.7.7, versions are published by `.github/workflows/release.yml` with npm trusted publishing (OIDC). They carry a provenance attestation that links them to a commit and a workflow run. You can check it on the npm page or with `npm audit signatures`. Older versions have no attestation.
- A job without credentials builds and tests the tarball. The publish job uploads that same file with `--ignore-scripts`.
- GitHub Actions are pinned by commit SHA.

# Contributing to Draggable React Drawer

Thank you for your interest in contributing to Draggable React Drawer! This document provides guidelines and information for contributors.

## 🚀 Getting Started

### Prerequisites

- Node.js 22.18 or higher for development (tsup 9, ESLint 10 and jest-dom 8 need it). The published package itself supports Node >= 18 (`engines`).
- npm or yarn
- Git

### Development Setup

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/your-username/draggable-react-drawer.git
   cd draggable-react-drawer
   ```

3. **Install dependencies**:
   ```bash
   npm install --legacy-peer-deps
   ```

4. **Start development**:
   ```bash
   npm run build:dev
   npm run demo
   ```

## 🧪 Testing

We use Jest and React Testing Library for testing. Please ensure all tests pass before submitting a PR.

```bash
# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm test -- --coverage
```

CI runs the full suite (type-check, lint, tests, build, dist smoke test, SSR of the bundles) on Node 22, 24 and 26 with React 18 and 19; on Node 18 and 20 it runs only type-check plus the dist smoke test, SSR and pack check of bundles built with Node 24, because the dev toolchain no longer supports them. Avoid Node-version-specific test tricks (for example, restore mocked `window` globals by deleting them rather than redefining them as `undefined`). Wrap new focus or effect tests in `<React.StrictMode>` too: development double-mounts are a common source of regressions. `npm test` also runs a docs-drift check, so document new props in `docs/GUIDE.md` and `llms.txt`.

## 📝 Code Style

We use ESLint for code linting. Please ensure your code follows our style guidelines:

```bash
# Check linting
npm run lint

# Fix linting issues (if possible)
npm run lint -- --fix
```

## 🔧 TypeScript

This project is written in TypeScript. Please ensure:

- All new code is properly typed
- No `any` types unless absolutely necessary
- Type definitions are exported when needed

```bash
# Type check
npm run type-check
```

## 📦 Building

Before submitting a PR, ensure the project builds correctly:

```bash
# Clean previous builds
npm run clean

# Build for production
npm run build
```

## 🚢 Releasing (maintainers)

Releases go through `.github/workflows/release.yml` (Actions → Release → Run workflow). It is manual only and dry-runs by default.

One-time setup by the repository owner:

1. **Environment:** create an environment named `npm-publish` (Settings → Environments) with **required reviewers** and **deployment branches and tags** limited to `main` and `v*` tags. The publish job runs in it, so every real publish waits for a reviewer.
2. **Credentials:** add a trusted publisher for the package on npmjs.com (Settings → Trusted publishing → GitHub Actions: owner `ytahirkose`, repository `draggable-react-drawer`, workflow `release.yml`, environment `npm-publish`). This is the documented path: no token is stored, the publish job authenticates with a short-lived OIDC token (npm ≥ 11.5.1, checked by the job) and npm adds provenance. Then set the package to "Require two-factor authentication and disallow tokens". Only if trusted publishing cannot be used, add an `NPM_TOKEN` secret (granular, publish-only, short expiry) to the `npm-publish` environment; the job falls back to it.

Each release:

1. Bump `version` in `package.json`, update `CHANGELOG.md` and the version strings checked by `docsDrift.test.ts`, merge to `main`, and optionally push a `v<version>` tag.
2. Run the workflow on `main` (or the tag) with `dry_run` checked and read the `npm publish --dry-run` output.
3. Run it again with `dry_run` unchecked. `latest` is used only when the version is a stable release greater than the current npm `latest`; for a prerelease or a backport set the `dist_tag` input (for example `next` or `v2-latest`).

The `verify` job builds and packs the tarball without any credentials, refuses a commit that is not on `origin/main` (for `main` and tag runs), and ends the run successfully without publishing when the version is already on npm. The `publish` job only downloads that tarball and runs `npm publish <tgz> --ignore-scripts --provenance`, so no project dependency or lifecycle script runs with publish rights.

Supported Node.js lines (December 2026): 22, 24 and 26 are tested as supported (full suite). 18 and 20 are end-of-life upstream; because `engines` is `>=18` (narrowing it would be a breaking change for a major release), CI still loads and server-renders the published bundles on them, but the test suite and linters do not run there.

## 🐛 Bug Reports

When reporting bugs, please include:

1. **Clear description** of the issue
2. **Steps to reproduce** the problem
3. **Expected behavior** vs actual behavior
4. **Environment details** (OS, Node version, browser)
5. **Code example** if applicable

## ✨ Feature Requests

For feature requests, please:

1. **Check existing issues** to avoid duplicates
2. **Describe the use case** clearly
3. **Provide examples** of how it would be used
4. **Consider backwards compatibility**

## 🔄 Pull Request Process

1. **Create a feature branch** from `main`:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** following our coding standards

3. **Add tests** for new functionality

4. **Update documentation** if needed

5. **Run all checks**:
   ```bash
   npm run type-check
   npm run lint
   npm test
   npm run build
   ```

6. **Commit your changes**:
   ```bash
   git add .
   git commit -m "feat: add your feature description"
   ```

7. **Push to your fork**:
   ```bash
   git push origin feature/your-feature-name
   ```

8. **Create a Pull Request** on GitHub

## 📋 Pull Request Guidelines

### Title Format
Use conventional commits format:
- `feat:` for new features
- `fix:` for bug fixes
- `docs:` for documentation changes
- `style:` for formatting changes
- `refactor:` for code refactoring
- `test:` for test additions/changes
- `chore:` for maintenance tasks

### Description Template
```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Tests pass locally
- [ ] New tests added for new functionality
- [ ] Manual testing completed

## Checklist
- [ ] Code follows project style guidelines
- [ ] Self-review completed
- [ ] Documentation updated
- [ ] No breaking changes (or clearly documented)
```

## 🏷️ Issue Labels

We use the following labels for issues:

- `bug` - Something isn't working
- `enhancement` - New feature or request
- `documentation` - Improvements or additions to documentation
- `good first issue` - Good for newcomers
- `help wanted` - Extra attention is needed
- `question` - Further information is requested
- `wontfix` - This will not be worked on

## 🤝 Code of Conduct

### Our Pledge

We are committed to providing a welcoming and inspiring community for all. Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).

### Expected Behavior

- Use welcoming and inclusive language
- Be respectful of differing viewpoints and experiences
- Gracefully accept constructive criticism
- Focus on what is best for the community
- Show empathy towards other community members

## 📞 Getting Help

If you need help or have questions:

1. **Check the documentation** in the README
2. **Search existing issues** for similar problems
3. **Create a new issue** with the `question` label
4. **Join discussions** in existing issues

## 🎉 Recognition

Contributors will be recognized in:

- README contributors section
- Release notes
- GitHub contributors page

Thank you for contributing to Draggable React Drawer! 🎯

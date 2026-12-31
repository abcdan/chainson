# Working on Chainson

Use Node.js 22 and run `npm ci`. Run `npm run prepare-for-release` to format, lint, compile and test. Run `npm run bench -- --quick` for the CI benchmark smoke test. See the [benchmark guide](benchmarks/) for full runs.

## Coverage

Run `npm run build && npm run test:coverage` on Node.js 24. CI runs the normal suite on Node.js 22 and checks coverage on 24. The built-in test runner measures the compiled library in `lib/`. The minimums are 99% lines, 95% branches and 99% functions. Look at the uncovered branches and add assertions for the behavior a user would observe. Keep file operations inside each test's temporary directory.

## Documentation

Edit the guides and reference in `website/pages/`, the landing page in `website/home.mjs` and shared navigation in `website/ui.mjs`. Fonts, artwork, CSS and client-side JavaScript live in `website/static/`.

```sh
npm run docs
python3 -m http.server 8000 --directory docs
```

Open [localhost:8000](http://localhost:8000/). Rebuild after edits. Check both desktop and mobile layouts, search, clipboard buttons and the example switcher.

The build runs code fences marked `js demo` or `cjs demo` against the compiled library in temporary working directories. These are executable programs with the permissions of the build process. Review them as code. The build also compares the reference headings with public declarations and checks internal links.

The generated `docs/` directory is ignored. A push to `master` builds the site and publishes it to `gh-pages` with the custom domain `chainson.js.org`. Keep old bookmarks working when moving pages.

## Publishing to npm

Configure a GitHub Actions trusted publisher in the npm settings for `chainson`.
Use owner `abcdan`, repository `chainson` and workflow filename `publish.yml`.
Leave the environment blank. The workflow uses OIDC and requires no npm token.

Update the package and lockfile version together. Publish a GitHub Release from
the tested commit with a matching tag such as `v1.0.0`. The workflow runs lint,
build and tests before publishing the verified tarball with provenance. Prerelease
versions and releases marked as prereleases use `next`. Stable versions use
`latest`. Merging a PR alone does not publish to npm.

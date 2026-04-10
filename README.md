# npm-pkg-audit

A CLI tool to check all `dependencies` and `devDependencies` in a `package.json`, fetch the latest versions from npm, compare them to declared ranges, and output a CSV report.

## Installation and usage

### Run with npx (no install required)

```sh
npx npm-pkg-audit /path/to/package.json
```

### Run as a global CLI

```sh
npm install -g npm-pkg-audit
npm-pkg-audit /path/to/package.json
```

### Run from a local checkout (development)

```sh
npx /path/to/npm-pkg-audit /path/to/package.json
```

If no path is provided, it defaults to `./package.json` in the current directory.

## Output options

By default, the tool prints a copyable CSV report to the terminal:

```sh
npm-pkg-audit /path/to/package.json
# or
npx npm-pkg-audit /path/to/package.json
```

To write the CSV report directly to a file, use the `--out` option:

```sh
npm-pkg-audit /path/to/package.json --out report.csv
# or
npx npm-pkg-audit /path/to/package.json --out report.csv
```

## Output format

The output is a CSV with the following columns:

```
Package,Declared Range,Latest Version,Status,Score
```

`Status` is one of:
- `In range` when the latest npm version satisfies the declared range
- `major`, `minor`, `patch` (or pre-release equivalents) when an update is available outside the declared range
- `Unsupported range` for non-semver-compatible declarations
- `Error` when package metadata cannot be fetched

`Score` is currently:
- `1` for major-level updates
- `2` for minor-level updates
- `3` for patch-level, pre-release, or in-range results

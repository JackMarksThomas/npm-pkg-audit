
# npm-pkg-audit

A CLI tool to check all dependencies and devDependencies in a package.json file, fetch the latest version from npm, compare versions, and output a CSV report.

## Usage

### Run with npx (no install required)

```sh
npx /path/to/npm-pkg-audit /path/to/package.json
```

### Run as a global CLI

```sh
npm install -g /path/to/npm-pkg-audit
npm-pkg-audit /path/to/package.json
```

If no path is provided, it defaults to ./package.json in the current directory.

### Output options

By default, the tool prints a copyable CSV report to the terminal:

```sh
npm-pkg-audit /path/to/package.json
# or
npx /path/to/npm-pkg-audit /path/to/package.json
```

To write the CSV report directly to a file, use the `--out` option:

```sh
npm-pkg-audit /path/to/package.json --out report.csv
# or
npx /path/to/npm-pkg-audit /path/to/package.json --out report.csv
```

## Output format

The output is a CSV with the following columns:

```
Package,Current Version,Latest Version,Status
```

Where `Status` is one of: Major, Minor, Patch, Up-to-date, or Error.

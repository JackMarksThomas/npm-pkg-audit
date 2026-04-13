#!/usr/bin/env node
// npm-pkg-audit CLI
// Usage: npm-pkg-audit [path/to/package.json] [--out report.csv]
// Outputs CSV: Package,Installed Version,Latest Version,Status,Score

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  auditDependencies,
  buildCsvOutput,
  loadLockfile,
  summarizeResults,
} from './lib/audit-core.js';

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    out: { type: 'string', short: 'o' },
  },
  allowPositionals: true,
});

const pkgPath = positionals[0]
  ? resolve(positionals[0])
  : resolve(process.cwd(), 'package.json');

let pkg;
try {
  pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
} catch (error) {
  console.error(`Failed to read package.json: ${error.message}`);
  process.exit(1);
}

const allDeps = {
  ...(pkg.dependencies ?? {}),
  ...(pkg.devDependencies ?? {}),
};

const pkgDir = dirname(pkgPath);

const npmLock = loadLockfile(pkgDir);

const deps = Object.keys(allDeps).sort((a, b) => a.localeCompare(b));

const results = await auditDependencies(deps, {
  pkgDir,
  npmLock,
  fetchImpl: fetch,
  onError: (message) => console.error(message),
});

const output = buildCsvOutput(results);
const { summaryLines } = summarizeResults(results);

if (values.out) {
  writeFileSync(values.out, output, 'utf8');
  console.log(`CSV report written to ${values.out}`);
  console.log(summaryLines.join('\n'));
} else {
  console.log(output);
  console.log('');
  console.log(summaryLines.join('\n'));
}

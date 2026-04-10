#!/usr/bin/env node
// npm-pkg-audit CLI
// Usage: npm-pkg-audit [path/to/package.json] [--out report.csv]
// Outputs CSV: Package,Declared Range,Latest Version,Status,Score

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import semver from 'semver';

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

async function getLatestVersion(pkgName) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(pkgName)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { latest: null, error: `HTTP ${res.status}` };

    const info = await res.json();
    const latest = info['dist-tags']?.latest ?? null;
    return { latest, error: latest ? null : 'Missing latest dist-tag' };
  } catch (error) {
    return { latest: null, error: error.message ?? 'Network error' };
  }
}

function getStatus(declaredRange, latest) {
  const validRange = semver.validRange(declaredRange);
  const latestValid = semver.valid(latest);

  if (!validRange) return 'Unsupported range';
  if (!latestValid) return 'Error';
  if (semver.satisfies(latestValid, validRange)) return 'In range';

  const minDeclared = semver.minVersion(validRange);
  if (!minDeclared) return 'Unsupported range';

  return semver.diff(minDeclared.version, latestValid) ?? 'Up-to-date';
}

function getScore(status) {
  const scores = {
    major: 1,
    minor: 2,
    patch: 3,
    premajor: 1,
    preminor: 2,
    prepatch: 3,
    prerelease: 3,
    'in range': 3,
    'up-to-date': 3,
  };

  return scores[String(status).toLowerCase()] ?? '';
}

function csvEscape(value) {
  const str = String(value ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

const deps = Object.entries(allDeps).sort(([a], [b]) => a.localeCompare(b));

const results = await Promise.all(
  deps.map(async ([name, declaredRange]) => {
    const { latest, error } = await getLatestVersion(name);
    if (error) console.error(`Error fetching ${name}: ${error}`);
    const status = latest ? getStatus(declaredRange, latest) : 'Error';
    const score = getScore(status);
    return { name, declaredRange, latest, status, score };
  })
);

const csvLines = [
  'Package,Declared Range,Latest Version,Status,Score',
  ...results.map(({ name, declaredRange, latest, status, score }) =>
    [name, declaredRange, latest ?? '', status, score].map(csvEscape).join(',')
  ),
];

const output = csvLines.join('\n');

if (values.out) {
  writeFileSync(values.out, output, 'utf8');
  console.log(`CSV report written to ${values.out}`);
} else {
  console.log(output);
}

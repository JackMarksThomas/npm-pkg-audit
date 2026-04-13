#!/usr/bin/env node
// npm-pkg-audit CLI
// Usage: npm-pkg-audit [path/to/package.json] [--out report.csv]
// Outputs CSV: Package,Installed Version,Latest Version,Status,Score

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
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

const pkgDir = dirname(pkgPath);

function readJsonIfExists(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

const npmLock =
  readJsonIfExists(resolve(pkgDir, 'package-lock.json')) ??
  readJsonIfExists(resolve(pkgDir, 'npm-shrinkwrap.json'));

function getInstalledVersion(pkgName) {
  const installedPkgPath = resolve(
    pkgDir,
    'node_modules',
    ...pkgName.split('/'),
    'package.json'
  );
  const installedPkg = readJsonIfExists(installedPkgPath);
  if (installedPkg?.version) return installedPkg.version;

  if (!npmLock) return null;

  const v2Path = `node_modules/${pkgName}`;
  const v2Version = npmLock.packages?.[v2Path]?.version;
  if (v2Version) return v2Version;

  const v1Version = npmLock.dependencies?.[pkgName]?.version;
  if (v1Version) return v1Version;

  return null;
}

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

function getStatus(installedVersion, latest) {
  const installedValid = semver.valid(installedVersion);
  const latestValid = semver.valid(latest);

  if (!installedValid) return 'Error';
  if (!latestValid) return 'Error';

  return semver.diff(installedValid, latestValid) ?? 'up-to-date';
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

  return scores[String(status).toLowerCase()] ?? null;
}

function csvEscape(value) {
  const str = String(value ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

const deps = Object.keys(allDeps).sort((a, b) => a.localeCompare(b));

const results = await Promise.all(
  deps.map(async (name) => {
    const { latest, error } = await getLatestVersion(name);
    const installedVersion = getInstalledVersion(name);
    if (error) console.error(`Error fetching ${name}: ${error}`);
    const status = latest && installedVersion ? getStatus(installedVersion, latest) : 'Error';
    const score = getScore(status);
    return { name, installedVersion, latest, status, score };
  })
);

const csvLines = [
  'Package,Installed Version,Latest Version,Status,Score',
  ...results.map(({ name, installedVersion, latest, status, score }) =>
    [name, installedVersion ?? '', latest ?? '', status, score ?? ''].map(csvEscape).join(',')
  ),
];

const output = csvLines.join('\n');

const scoredResults = results.filter(({ score }) => Number.isFinite(score));
const scoredCount = scoredResults.length;
const totalCount = results.length;
const totalScore = scoredResults.reduce((sum, { score }) => sum + score, 0);
const maxScore = scoredCount * 3;
const overallOutOf3 = scoredCount > 0 ? totalScore / scoredCount : 0;
const overallPercent = maxScore > 0 ? (totalScore / maxScore) * 100 : 0;
const summaryLines = [
  `Overall score: ${overallOutOf3.toFixed(2)}/3 (${overallPercent.toFixed(2)}%)`,
  `Scored packages: ${scoredCount}/${totalCount} (errors/skipped ignored)`,
];

if (values.out) {
  writeFileSync(values.out, output, 'utf8');
  console.log(`CSV report written to ${values.out}`);
  console.log(summaryLines.join('\n'));
} else {
  console.log(output);
  console.log('');
  console.log(summaryLines.join('\n'));
}

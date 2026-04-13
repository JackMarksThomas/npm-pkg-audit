import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import semver from 'semver';

const SCORE_BY_STATUS = {
  major: 1,
  minor: 2,
  patch: 3,
  premajor: 1,
  preminor: 2,
  prepatch: 3,
  prerelease: 3,
  'up-to-date': 3,
};

function readJsonIfExists(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function loadLockfile(pkgDir) {
  return (
    readJsonIfExists(resolve(pkgDir, 'package-lock.json')) ??
    readJsonIfExists(resolve(pkgDir, 'npm-shrinkwrap.json'))
  );
}

function getInstalledVersion(pkgName, { pkgDir, npmLock }) {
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

async function getLatestVersion(pkgName, fetchImpl) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(pkgName)}`;

  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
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
  return SCORE_BY_STATUS[String(status).toLowerCase()] ?? null;
}

function csvEscape(value) {
  const str = String(value ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function buildCsvOutput(results) {
  const csvLines = [
    'Package,Installed Version,Latest Version,Status,Score',
    ...results.map(({ name, installedVersion, latest, status, score }) =>
      [name, installedVersion ?? '', latest ?? '', status, score ?? ''].map(csvEscape).join(',')
    ),
  ];

  return csvLines.join('\n');
}

function summarizeResults(results) {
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

  return {
    scoredCount,
    totalCount,
    totalScore,
    overallOutOf3,
    overallPercent,
    summaryLines,
  };
}

async function auditDependency(name, { pkgDir, npmLock, fetchImpl, onError }) {
  const installedVersion = getInstalledVersion(name, { pkgDir, npmLock });
  if (!installedVersion) {
    return { name, installedVersion: null, latest: null, status: 'Error', score: null };
  }

  const { latest, error } = await getLatestVersion(name, fetchImpl);
  if (error) onError(`Error fetching ${name}: ${error}`);

  const status = latest ? getStatus(installedVersion, latest) : 'Error';
  const score = getScore(status);

  return { name, installedVersion, latest, status, score };
}

async function auditDependencies(depNames, { pkgDir, npmLock, fetchImpl, onError }) {
  return Promise.all(depNames.map((name) => auditDependency(name, {
    pkgDir,
    npmLock,
    fetchImpl,
    onError,
  })));
}

export {
  auditDependencies,
  buildCsvOutput,
  csvEscape,
  getInstalledVersion,
  getScore,
  getStatus,
  loadLockfile,
  summarizeResults,
};

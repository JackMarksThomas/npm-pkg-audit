import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = resolve(__dirname, '..');
const cliPath = join(repoRoot, 'index.js');
const mockFetchPath = join(repoRoot, 'test', 'helpers', 'mock-fetch.mjs');

function makeProject(structureName, packageJson, installedVersions) {
  const dir = mkdtempSync(join(tmpdir(), `npm-pkg-audit-${structureName}-`));
  const pkgPath = join(dir, 'package.json');

  writeFileSync(pkgPath, JSON.stringify(packageJson, null, 2), 'utf8');

  for (const [name, version] of Object.entries(installedVersions)) {
    const modDir = join(dir, 'node_modules', ...name.split('/'));
    mkdirSync(modDir, { recursive: true });
    writeFileSync(
      join(modDir, 'package.json'),
      JSON.stringify({ name, version }, null, 2),
      'utf8'
    );
  }

  return { dir, pkgPath };
}

function runCli(pkgPath, latestMap) {
  return spawnSync('node', ['--import', mockFetchPath, cliPath, pkgPath], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      MOCK_NPM_LATEST_MAP: JSON.stringify(latestMap),
    },
  });
}

test('CLI prints CSV rows and summary with out-of-3 and percentage', () => {
  const { dir, pkgPath } = makeProject(
    'happy',
    {
      name: 'fixture-app',
      version: '1.0.0',
      dependencies: {
        alpha: '^1.0.0',
        beta: '^2.0.0',
      },
    },
    {
      alpha: '1.0.0',
      beta: '2.0.0',
    }
  );

  try {
    const result = runCli(pkgPath, {
      alpha: { latest: '1.1.0' },
      beta: { latest: '2.0.0' },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Package,Installed Version,Latest Version,Status,Score/);
    assert.match(result.stdout, /alpha,1\.0\.0,1\.1\.0,minor,2/);
    assert.match(result.stdout, /beta,2\.0\.0,2\.0\.0,up-to-date,3/);
    assert.match(result.stdout, /Overall score: 2\.50\/3 \(83\.33%\)/);
    assert.match(result.stdout, /Scored packages: 2\/2 \(errors\/skipped ignored\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI excludes Error rows from aggregate score', () => {
  const { dir, pkgPath } = makeProject(
    'error-excluded',
    {
      name: 'fixture-app',
      version: '1.0.0',
      dependencies: {
        alpha: '^1.0.0',
        missing: '^1.0.0',
      },
    },
    {
      alpha: '1.0.0',
    }
  );

  try {
    const result = runCli(pkgPath, {
      alpha: { latest: '1.0.1' },
      missing: { latest: '1.0.1' },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /alpha,1\.0\.0,1\.0\.1,patch,3/);
    assert.match(result.stdout, /missing,,,Error,/);
    assert.match(result.stdout, /Overall score: 3\.00\/3 \(100\.00%\)/);
    assert.match(result.stdout, /Scored packages: 1\/2 \(errors\/skipped ignored\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

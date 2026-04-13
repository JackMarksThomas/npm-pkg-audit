import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  csvEscape,
  getInstalledVersion,
  getScore,
  getStatus,
  summarizeResults,
} from '../lib/audit-core.js';

function makeTempDir() {
  return mkdtempSync(join(tmpdir(), 'npm-pkg-audit-test-'));
}

test('getStatus returns expected semver deltas and errors', () => {
  assert.equal(getStatus('1.2.3', '2.0.0'), 'major');
  assert.equal(getStatus('1.2.3', '1.3.0'), 'minor');
  assert.equal(getStatus('1.2.3', '1.2.4'), 'patch');
  assert.equal(getStatus('1.2.3', '1.2.3'), 'up-to-date');
  assert.equal(getStatus('not-semver', '1.2.3'), 'Error');
  assert.equal(getStatus('1.2.3', 'not-semver'), 'Error');
});

test('getScore maps statuses correctly', () => {
  assert.equal(getScore('major'), 1);
  assert.equal(getScore('minor'), 2);
  assert.equal(getScore('patch'), 3);
  assert.equal(getScore('premajor'), 1);
  assert.equal(getScore('preminor'), 2);
  assert.equal(getScore('prepatch'), 3);
  assert.equal(getScore('prerelease'), 3);
  assert.equal(getScore('up-to-date'), 3);
  assert.equal(getScore('Error'), null);
});

test('csvEscape handles commas, quotes, and newlines', () => {
  assert.equal(csvEscape('simple'), 'simple');
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('a"b'), '"a""b"');
  assert.equal(csvEscape('a\nb'), '"a\nb"');
});

test('getInstalledVersion prefers node_modules over lockfile', () => {
  const dir = makeTempDir();

  try {
    mkdirSync(join(dir, 'node_modules', 'left-pad'), { recursive: true });
    writeFileSync(
      join(dir, 'node_modules', 'left-pad', 'package.json'),
      JSON.stringify({ name: 'left-pad', version: '1.0.0' }),
      'utf8'
    );

    const npmLock = {
      packages: {
        'node_modules/left-pad': { version: '2.0.0' },
      },
    };

    assert.equal(
      getInstalledVersion('left-pad', { pkgDir: dir, npmLock }),
      '1.0.0'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('getInstalledVersion falls back to lockfile v2 and v1 entries', () => {
  const dir = makeTempDir();

  try {
    const lockV2 = {
      packages: {
        'node_modules/chalk': { version: '5.0.1' },
      },
    };

    const lockV1 = {
      dependencies: {
        minimist: { version: '1.2.8' },
      },
    };

    assert.equal(
      getInstalledVersion('chalk', { pkgDir: dir, npmLock: lockV2 }),
      '5.0.1'
    );

    assert.equal(
      getInstalledVersion('minimist', { pkgDir: dir, npmLock: lockV1 }),
      '1.2.8'
    );

    assert.equal(
      getInstalledVersion('missing', { pkgDir: dir, npmLock: lockV2 }),
      null
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('summarizeResults excludes Error rows and returns out-of-3 plus percentage', () => {
  const summary = summarizeResults([
    { score: 1 },
    { score: 3 },
    { score: null },
    { score: 2 },
  ]);

  assert.equal(summary.scoredCount, 3);
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.totalScore, 6);
  assert.equal(summary.overallOutOf3, 2);
  assert.equal(summary.overallPercent, (6 / 9) * 100);
  assert.match(summary.summaryLines[0], /Overall score: 2\.00\/3 \(66\.67%\)/);
  assert.match(summary.summaryLines[1], /Scored packages: 3\/4/);
});

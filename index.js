#!/usr/bin/env node
// npm-pkg-audit CLI
// Usage: npm-pkg-audit [path/to/package.json]
// Outputs CSV: Package,Current Version,Latest Version,Status

const fs = require('fs');
const path = require('path');
const https = require('https');


// Parse CLI arguments
let pkgArg = process.argv[2];
let outFile = null;
if (process.argv.includes('--out')) {
  const outIdx = process.argv.indexOf('--out');
  outFile = process.argv[outIdx + 1];
  
  // Remove --out and filename from args
  const args = process.argv.slice(2).filter((a, i, arr) => {
    if (a === '--out' || arr[i - 1] === '--out') return false;
    return true;
  });
  pkgArg = args[0];
}
const pkgPath = pkgArg
  ? path.resolve(pkgArg)
  : path.resolve(process.cwd(), 'package.json');

if (!fs.existsSync(pkgPath)) {
  console.error(`package.json not found at: ${pkgPath}`);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

function getLatestVersion(pkgName) {
  const url = `https://registry.npmjs.org/${pkgName.replace('/', '%2F')}`;
  return new Promise((resolve) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const info = JSON.parse(data);
          resolve(info['dist-tags']?.latest || null);
        } catch {
          resolve(null);
        }
      });
    }).on('error', () => resolve(null));
  });
}

function parseVersion(v) {
  v = v.replace(/^[^\d]*/, ''); // Remove ^, ~, etc.
  const [major, minor, patch] = v.split('.').map(Number);
  return { major, minor, patch };
}

function getStatus(current, latest) {
  const c = parseVersion(current);
  const l = parseVersion(latest);
  if (c.major !== l.major) return 'Major';
  if (c.minor !== l.minor) return 'Minor';
  if (c.patch !== l.patch) return 'Patch';
  return 'Up-to-date';
}



function getScore(status) {
  if (status === 'Major') return 1;
  if (status === 'Minor') return 2;
  if (status === 'Patch' || status === 'Up-to-date') return 3;
  return '';
}

(async () => {
  const results = [];
  for (const [name, current] of Object.entries(allDeps)) {
    const latest = await getLatestVersion(name);
    const status = latest ? getStatus(current, latest) : 'Error';
    const score = getScore(status);
    results.push({ name, current, latest, status, score });
  }
  const csvLines = [
    'Package,Current Version,Latest Version,Status,Score',
    ...results.map(r => `${r.name},${r.current},${r.latest || ''},${r.status},${r.score}`)
  ];
  if (outFile) {
    fs.writeFileSync(outFile, csvLines.join('\n'), 'utf8');
    console.log(`CSV report written to ${outFile}`);
  } else {
    for (const line of csvLines) {
      console.log(line);
    }
  }
})();

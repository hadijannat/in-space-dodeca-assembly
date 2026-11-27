#!/usr/bin/env node
/*
 * verify-links.js - check all relative documentation/demo links, BibTeX keys,
 * and ensure no local machine paths or local-file scheme URLs leak into the repository.
 * No dependencies. Run: node proofs/verify-links.js
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FORBIDDEN_FILE_SCHEME = 'file:' + '//';
const FORBIDDEN_USERS_PREFIX = '/' + 'Users/';

let failures = 0;
function fail(msg) {
  console.error('  FAIL  ' + msg);
  failures++;
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(md|html|js|py|bib|csv|json|yml|yaml|cff)$/i.test(entry.name) || entry.name === 'LICENSE') {
      out.push(full);
    }
  }
  return out;
}

// 1. Check BibTeX keys
const bibPath = path.join(ROOT, 'citations', 'references.bib');
const bib = fs.readFileSync(bibPath, 'utf8');
const bibKeys = new Set([...bib.matchAll(/@\w+\{([^,]+),/g)].map((m) => m[1].trim()));

const matrixLines = fs.readFileSync(path.join(ROOT, 'citations', 'evidence-matrix.csv'), 'utf8').trim().split('\n').slice(1);
for (const line of matrixLines) {
  const cols = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  for (const k of cols[2].split(';').map((s) => s.trim()).filter(Boolean)) {
    if (!bibKeys.has(k)) fail('Unknown BibTeX key in citations/evidence-matrix.csv: ' + k);
  }
}

// 2. Check relative markdown links and cited BibTeX keys
const docs = fs.readdirSync(path.join(ROOT, 'docs')).map((f) => path.join(ROOT, 'docs', f));
const mdFiles = [path.join(ROOT, 'README.md'), path.join(ROOT, 'CONTRIBUTING.md'), ...docs];

for (const file of mdFiles) {
  if (!fs.existsSync(file)) { fail('Missing markdown file: ' + path.relative(ROOT, file)); continue; }
  const text = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);

  // Strip fenced code blocks before checking markdown links and bibkeys
  const prose = text.replace(/```[\s\S]*?```/g, '');
  for (const m of prose.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
    const rawTarget = m[1].trim().split(/\s+/)[0];
    if (/^(https?:|mailto:|#)/i.test(rawTarget)) continue;
    const targetNoHash = rawTarget.split('#')[0];
    if (!targetNoHash) continue;
    const resolved = path.resolve(path.dirname(file), targetNoHash);
    if (!fs.existsSync(resolved)) fail('Broken link in ' + rel + ': ' + rawTarget + ' -> ' + resolved);
  }

  for (const m of prose.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const rawTarget = m[1].trim();
    if (/^(https?:|mailto:|#)/i.test(rawTarget)) continue;
    const targetNoHash = rawTarget.split('#')[0];
    if (!targetNoHash) continue;
    const resolved = path.resolve(path.dirname(file), targetNoHash);
    if (!fs.existsSync(resolved)) fail('Broken HTML asset/link in ' + rel + ': ' + rawTarget + ' -> ' + resolved);
  }

  for (const m of prose.matchAll(/`([a-z]+\d{4}[a-z0-9]+)`/g)) {
    if (!bibKeys.has(m[1])) fail('Unknown BibTeX key in ' + rel + ': ' + m[1]);
  }
}

// 3. Check demos/index.html local links
const demosIndex = fs.readFileSync(path.join(ROOT, 'demos', 'index.html'), 'utf8');
for (const m of demosIndex.matchAll(/href="\.\/([^"]+)"/g)) {
  const resolved = path.join(ROOT, 'demos', m[1].split('#')[0]);
  if (!fs.existsSync(resolved)) fail('Broken link in demos/index.html: ./' + m[1]);
}

// 4. Ensure no local file-scheme URLs or local home paths exist anywhere in tracked text files
for (const file of walkFiles(ROOT)) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);
  if (content.includes(FORBIDDEN_FILE_SCHEME)) fail('Forbidden file-scheme URL found in ' + rel);
  if (content.includes(FORBIDDEN_USERS_PREFIX)) fail('Forbidden local home path found in ' + rel);
}

if (failures > 0) {
  console.error('\n' + failures + ' link/hygiene check failure(s).');
  process.exit(1);
}
console.log('  PASS  All relative links, ' + bibKeys.size + ' BibTeX keys, and repository path hygiene checks passed.');

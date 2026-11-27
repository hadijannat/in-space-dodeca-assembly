#!/usr/bin/env node
/*
 * check-citations.js - look every DOI in citations/references.bib up on Crossref (needs network).
 * Compares the registered title and first author with the entry and reports OK / CHECK / NOT FOUND.
 * Also checks that every key used in citations/evidence-matrix.csv exists in references.bib.
 * Run: node proofs/check-citations.js        (exit code 1 on NOT FOUND, unknown key, or malformed DOI)
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const bib = fs.readFileSync(path.join(ROOT, 'citations', 'references.bib'), 'utf8');

const entries = [];
for (const m of bib.matchAll(/@(\w+)\{([^,]+),([\s\S]*?)\n\}\n/g)) {
  const body = m[3], get = (k) => { const r = body.match(new RegExp('\\b' + k + '\\s*=\\s*\\{([\\s\\S]*?)\\}\\s*(,|$)', 'm')); return r ? r[1].trim() : null; };
  entries.push({ type: m[1], key: m[2].trim(), title: get('title'), author: get('author'), doi: get('doi'), note: get('note') });
}
const keys = new Set(entries.map((e) => e.key));
const norm = (s) => (s || '').toLowerCase().replace(/\\[a-z]+|[{}$\\'^"`~]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 3));
function similar(a, b) { const A = words(a), B = words(b); if (!A.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / A.size; }

let bad = 0;
const matrix = fs.readFileSync(path.join(ROOT, 'citations', 'evidence-matrix.csv'), 'utf8').trim().split('\n').slice(1);
for (const line of matrix) {
  const cols = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  for (const k of cols[2].split(';').map((s) => s.trim()).filter(Boolean)) if (!keys.has(k)) { console.log('UNKNOWN KEY in evidence matrix: ' + k); bad++; }
}
console.log(entries.length + ' bib entries; ' + entries.filter((e) => e.doi).length + ' with DOI\n');

(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function get(url, headers) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const r = await fetch(url, { headers: Object.assign({ 'User-Agent': 'in-space-dodeca-assembly citation check' }, headers || {}) });
      if (r.status !== 429 && r.status !== 503) return r;
      await sleep(2000 * (attempt + 1));
    }
    return fetch(url, { headers: headers || {} });
  }
  for (const e of entries) {
    if (!e.doi) { console.log('NO DOI   ' + e.key + (e.note && e.note.startsWith('UNVERIFIED') ? '  (flagged UNVERIFIED in bib)' : '')); continue; }
    if (!/^10\.\d{4,9}\/\S+$/.test(e.doi)) { console.log('BAD DOI  ' + e.key + ' ' + e.doi); bad++; continue; }
    try {
      await sleep(400);
      let r = await get('https://api.crossref.org/works/' + encodeURIComponent(e.doi)), title = '', fam = '';
      if (r.ok) { const w = (await r.json()).message; title = (w.title || [''])[0]; fam = ((w.author || [])[0] || {}).family || ''; }
      if (!title) {   // not a Crossref DOI (e.g. CORDIS grant DOIs are registered with DataCite)
        r = await get('https://api.datacite.org/dois/' + encodeURIComponent(e.doi));
        if (r.ok) { const a = (await r.json()).data.attributes; title = ((a.titles || [])[0] || {}).title || ''; fam = ((a.creators || [])[0] || {}).familyName || ''; }
      }
      if (!title) {   // fallback: doi.org content negotiation (CSL JSON)
        r = await get('https://doi.org/' + encodeURIComponent(e.doi), { Accept: 'application/vnd.citationstyles.csl+json' });
        const ct = r.headers.get('content-type') || '';
        if (r.ok && ct.includes('json')) {
          const csl = await r.json();
          title = csl.title || '';
          fam = ((csl.author || [])[0] || {}).family || ((csl.author || [])[0] || {}).literal || '';
        }
      }
      if (!title) {   // fallback: Handle API (non-Crossref/DataCite registrars such as EU 10.3030)
        r = await get('https://doi.org/api/handles/' + encodeURIComponent(e.doi));
        if (r.ok) {
          const h = await r.json();
          const urlVal = (h.values || []).find((v) => v.type === 'URL');
          if (h.responseCode === 1 && urlVal) {
            console.log('HANDLE   ' + e.key + ' ' + e.doi + '\n           resolves to: ' + urlVal.data.value + ' (no Crossref/DataCite metadata; check title at URL)');
            continue;
          }
        }
      }
      if (!title) { console.log('NOT FOUND ' + e.key + ' ' + e.doi + ' (HTTP ' + r.status + ')'); bad++; continue; }
      const ts = similar(e.title, title), authorOk = !e.author || !fam || norm(e.author).includes(norm(fam));
      console.log((ts > 0.6 && authorOk ? 'OK       ' : 'CHECK    ') + e.key + ' ' + e.doi + '\n           registered: "' + title + '" / first author ' + (fam || 'n/a') + ' (title overlap ' + ts.toFixed(2) + ')');
    } catch (err) { console.log('ERROR    ' + e.key + ' ' + e.doi + ' ' + err.message); bad++; }
  }
  console.log(bad ? '\n' + bad + ' problem(s).' : '\nNo hard failures. Review any CHECK lines by hand.');
  process.exit(bad ? 1 : 0);
})();

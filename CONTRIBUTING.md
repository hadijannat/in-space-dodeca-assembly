# Contributing

Contributions, mathematical critiques, mechanism trade analyses, and planner extensions are welcome.

## Verification Requirements

Before opening a pull request, run the offline verification suite locally (requires Node.js 18+ and Python 3.10+, zero external packages):

```bash
npm run verify
```

This executes:
1. `node proofs/verify-all.js` — all 8 geometry, swept-collision, interlock, and demo parity suites.
2. `python3 proofs/dynamics_analysis.py` — closed-form dodecahedron inertia checks and dynamics scaling.
3. `node proofs/verify-links.js` — relative link integrity, BibTeX key consistency, and path hygiene.

If you add or modify entries in [citations/references.bib](citations/references.bib) or [citations/evidence-matrix.csv](citations/evidence-matrix.csv), also run the live DOI check:

```bash
npm run verify:citations
```

Any non-DOI entry whose metadata has not been independently checked against a primary PDF or official standards document must retain an `UNVERIFIED:` prefix in its `note` field.

## Preserving Demo Integrity

`proofs/verify-all.js` loads and checks the exact move payloads embedded inside:
- [demos/self-assembling-golden-frame.html](demos/self-assembling-golden-frame.html)
- [demos/rolling-dodecahedra.html](demos/rolling-dodecahedra.html)

Do not alter the embedded geometry engine or move arrays inside those demos unless you are intentionally updating and re-proving the kinematic plans.

## Pull Request Workflow

1. Fork or create a topic branch from `main`.
2. Keep changes focused, preserve existing scientific caveats, and update [docs/](docs/01-concept-and-architecture.md) when introducing new theorems or mechanisms.
3. Ensure `Verify Proofs` passes on your PR.

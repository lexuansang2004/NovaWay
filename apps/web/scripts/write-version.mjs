// R3-3 (docs/roadmap/SPRINT_R3_VERIFICATION_CD_HARDENING.md) — writes
// public/version.json before `vite build` copies public/ into dist/, so the
// deployed bundle exposes which commit it was built from at
// <site>/version.json. Railway and Vercel provide the source commit to
// their Git-based builds. Local builds may have no commit reference.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outPath = fileURLToPath(new URL('../public/version.json', import.meta.url));
const commitSha = process.env.RAILWAY_GIT_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || 'unknown';
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

writeFileSync(outPath, JSON.stringify({ version, commit_sha: commitSha }));
console.log(`Wrote ${outPath} for NovaWay ${version}`);

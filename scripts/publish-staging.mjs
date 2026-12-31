#!/usr/bin/env node
// Publishes the newest READY production deploy on Netlify.
// Netlify auto-publishing is off for this site, so pushes build a deploy but
// leave the live URL on the previous one until it is promoted.
//
// Local-first: run `npm run verify && npm run smoke` (and test in the browser)
// before promoting. This script refuses to run without --yes so publishing is
// always a deliberate step.
//
// Usage: npm run deploy:publish -- --yes
// Token: NETLIFY_AUTH_TOKEN, or the token `netlify login` stored locally.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

if (!process.argv.includes('--yes')) {
  console.error(
    [
      'Refusing to publish without confirmation.',
      '',
      'Test locally first:',
      '  npm run verify      # typecheck + lint + unit tests + build',
      '  npm run smoke       # boots next start, checks routes',
      '',
      'Then:',
      '  npm run deploy:publish -- --yes',
    ].join('\n')
  );
  process.exit(1);
}

const SITE_ID = process.env.NETLIFY_SITE_ID ?? '640eb38d-5202-46b6-8673-45455501e0ae';

function token() {
  if (process.env.NETLIFY_AUTH_TOKEN) return process.env.NETLIFY_AUTH_TOKEN;
  const cfgPath = join(homedir(), '.config', 'netlify', 'config.json');
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    const user = Object.values(cfg.users ?? {})[0];
    if (user?.auth?.token) return user.auth.token;
  } catch {
    // fall through to the error below
  }
  throw new Error('No Netlify token: run `netlify login` or set NETLIFY_AUTH_TOKEN');
}

const headers = { Authorization: `Bearer ${token()}` };
const api = `https://api.netlify.com/api/v1/sites/${SITE_ID}`;

const deploysRes = await fetch(`${api}/deploys?per_page=10`, { headers });
if (!deploysRes.ok) {
  console.error('Could not list deploys:', deploysRes.status, await deploysRes.text());
  process.exit(1);
}
const deploys = await deploysRes.json();
const latest = deploys.find((d) => d.state === 'ready' && d.context === 'production');
if (!latest) {
  console.error('No ready production deploy found. Wait for the build to finish, then retry.');
  process.exit(1);
}

const siteRes = await fetch(api, { headers });
const site = await siteRes.json();
if (site.published_deploy?.id === latest.id) {
  console.log(`Already published: ${latest.id} (${latest.commit_ref?.slice(0, 7)})`);
  process.exit(0);
}

const res = await fetch(`${api}/deploys/${latest.id}/restore`, { method: 'POST', headers });
if (!res.ok) {
  console.error('Publish failed:', res.status, await res.text());
  process.exit(1);
}
const deploy = await res.json();
console.log(
  `Published ${deploy.id} (${deploy.commit_ref?.slice(0, 7)}) → ${deploy.ssl_url ?? deploy.url}`
);

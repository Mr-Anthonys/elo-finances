#!/usr/bin/env node
// Gera apps/api/.dev.vars e apps/web/.env.local a partir do Supabase LOCAL.
// Uso: pnpm env:local   (requer `pnpm db:start` antes). Funciona em PowerShell e bash.
// Os arquivos gerados são ignorados pelo Git.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const raw = execSync('npx supabase status -o json', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const s = JSON.parse(raw.slice(raw.indexOf('{')));
for (const k of ['API_URL', 'PUBLISHABLE_KEY', 'SECRET_KEY']) {
  if (!s[k]) throw new Error(`supabase status sem ${k}. O Supabase local está rodando?`);
}

// Reaproveita o CRON_SECRET existente para não invalidar testes em andamento.
const apiFile = resolve(root, 'apps/api/.dev.vars');
const prevCron = existsSync(apiFile) ? /CRON_SECRET=(\S+)/.exec(readFileSync(apiFile, 'utf8'))?.[1] : undefined;

writeFileSync(apiFile, [
  'APP_ENV=development',
  'APP_TIMEZONE=America/Sao_Paulo',
  'WEB_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173',
  `SUPABASE_URL=${s.API_URL}`,
  `SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}`,
  `SUPABASE_SECRET_KEY=${s.SECRET_KEY}`,
  `CRON_SECRET=${prevCron ?? randomBytes(32).toString('hex')}`,
  'MARKET_SYNC_ENABLED=true',
  '',
].join('\n'));

writeFileSync(resolve(root, 'apps/web/.env.local'), [
  'VITE_APP_ENV=development',
  'VITE_APP_URL=http://localhost:5173',
  'VITE_API_URL=http://127.0.0.1:4000',
  `VITE_SUPABASE_URL=${s.API_URL}`,
  `VITE_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}`,
  'VITE_ENABLE_DEMO=true',
  '',
].join('\n'));

console.log('OK: apps/api/.dev.vars e apps/web/.env.local gerados para o Supabase local.');
console.log(`Mailpit (e-mails de confirmação): ${s.MAILPIT_URL ?? s.INBUCKET_URL}`);

#!/usr/bin/env node
// Falha se o bundle do frontend contiver chave secreta, service_role ou segredos de deploy.
// Uso: node scripts/check-bundle-secrets.mjs apps/web/dist
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'apps/web/dist';
const patterns = [
  [/sb_secret_[A-Za-z0-9_-]+/, 'chave secreta do Supabase (sb_secret_)'],
  [/"role"\s*:\s*"service_role"|service_role/, 'referência a service_role'],
  [/SUPABASE_SECRET_KEY|CRON_SECRET|CLOUDFLARE_API_TOKEN|SUPABASE_ACCESS_TOKEN|SUPABASE_DB_PASSWORD/, 'nome de variável secreta'],
];
const extra = (process.env.FORBIDDEN_VALUES ?? '').split(',').map((s) => s.trim()).filter((s) => s.length >= 12);
let failures = 0;
const walk = (d) => readdirSync(d).forEach((n) => {
  const p = join(d, n);
  if (statSync(p).isDirectory()) return walk(p);
  const text = readFileSync(p, 'utf8');
  for (const [re, label] of patterns) if (re.test(text)) { console.error(`✗ ${p}: ${label}`); failures++; }
  for (const v of extra) if (text.includes(v)) { console.error(`✗ ${p}: valor secreto conhecido encontrado`); failures++; }
});
walk(dir);
if (failures) process.exit(1);
console.log(`OK: nenhum segredo encontrado em ${dir}`);

import { Hono } from 'hono';
import type { AppEnv } from './lib/env.js';
import { ApiError, errorResponse } from './lib/errors.js';
import { correlation, corsByEnv, noStore, rateLimit, requireAuth } from './middleware/index.js';
import { household } from './routes/household.js';
import { transactions } from './routes/transactions.js';
import { accounts } from './routes/accounts.js';
import { dashboard } from './routes/dashboard.js';
import { bills } from './routes/bills.js';
import { payroll } from './routes/payroll.js';
import { goals } from './routes/goals.js';
import { market } from './routes/market.js';
import { cards } from './routes/cards.js';
import { internalJobs } from './jobs/market-refresh.js';

export const API_VERSION = '1.0.0';

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use('*', correlation);
  app.use('/api/v1/*', corsByEnv);
  app.use('/health', corsByEnv);

  app.get('/health', (c) => c.json({ status: 'ok', version: API_VERSION, env: c.env.APP_ENV, time: new Date().toISOString() }));

  const v1 = new Hono<AppEnv>();
  v1.use('*', requireAuth, rateLimit, noStore);
  v1.route('/', household);
  v1.route('/', transactions);
  v1.route('/', accounts);
  v1.route('/', dashboard);
  v1.route('/', bills);
  v1.route('/', payroll);
  v1.route('/', goals);
  v1.route('/', market);
  v1.route('/', cards);
  app.route('/api/v1', v1);

  app.route('/api/internal/jobs', internalJobs);

  app.notFound((c) => errorResponse(c, new ApiError(404, 'not_found', 'Rota não encontrada.')));
  app.onError((err, c) => errorResponse(c, err));
  return app;
}

import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import { salaryContractSchema, payrollPreviewSchema, payrollSaveSchema, payrollReceiveSchema, yearMonth } from '@elo/shared/schemas';
import { calculatePayroll } from '@elo/shared/payroll';
import { addMonths, clampDay, defaultSalaryDueDate, monthOf, NATIONAL_CALENDAR_SOURCE } from '@elo/shared/dates';
import type { SalaryContractDTO } from '@elo/shared/types';
import type { AppEnv } from '../lib/env.js';
import { ApiError } from '../lib/errors.js';
import { idempotency, parseBody, parseQuery, unwrap, unwrapMaybe, uuidParam } from '../lib/util.js';
import { toContract, toPayroll } from '../repositories/mappers.js';
import { householdCtx, localHolidays } from '../services/context.js';

export const payroll = new Hono<AppEnv>();

payroll.get('/salary-contracts', async (c) => {
  const rows = unwrap(await c.get('db').from('v_salary_contracts').select('*').eq('active', true));
  return c.json(rows.map(toContract));
});

payroll.post('/salary-contracts', async (c) => {
  const body = await parseBody(c, salaryContractSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('save_salary_contract', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

payroll.get('/payrolls', async (c) => {
  const q = parseQuery(c, z.object({ competence: yearMonth.optional(), from: yearMonth.optional(), to: yearMonth.optional() }));
  let query = c.get('db').from('v_payrolls').select('*').neq('status', 'canceled').order('competence', { ascending: false });
  if (q.competence) query = query.eq('competence', q.competence);
  if (q.from) query = query.gte('competence', q.from);
  if (q.to) query = query.lte('competence', q.to);
  return c.json(unwrap(await query.limit(60)).map(toPayroll));
});

type PreviewInput = z.infer<typeof payrollPreviewSchema>;

/** Calcula a prévia: data prevista (5º dia útil com sábado e feriados) + folha. */
async function buildPreview(c: Context<AppEnv>, body: PreviewInput) {
  const ctx = await householdCtx(c);
  if (!ctx.people.some((p) => p.id === body.personId)) throw new ApiError(422, 'validation_error', 'Pessoa não pertence a este casal.');
  const row = unwrapMaybe(await c.get('db').from('v_salary_contracts').select('*').eq('active', true).eq('person_id', body.personId).maybeSingle());
  const contract: SalaryContractDTO | null = row ? toContract(row) : null;
  const o = body.overrides;
  if (!contract && o.gross === undefined) throw new ApiError(422, 'contract_required', 'Configure o salário desta pessoa antes de gerar a folha.');

  const holidays = await localHolidays(c);
  const defaultDue = defaultSalaryDueDate(body.competence, holidays);
  const ruleDate = contract?.payRule === 'fixed_day' && contract.payDay ? clampDay(addMonths(body.competence, 1), contract.payDay) : defaultDue;
  const expectedPayDate = body.expectedPayDate ?? ruleDate;

  const mode = o.mode ?? contract?.mode ?? 'auto';
  const result = calculatePayroll({
    kind: contract?.kind ?? 'clt',
    competence: body.competence,
    paymentMonth: monthOf(expectedPayDate),
    gross: o.gross ?? contract!.gross,
    earnings: o.earnings ?? contract?.earnings ?? [],
    healthPlan: o.healthPlan ?? contract?.healthPlan ?? '0',
    transportVoucher: o.transportVoucher ?? contract?.transportVoucher ?? '0',
    otherDeductions: o.otherDeductions ?? contract?.otherDeductions ?? [],
    dependents: o.dependents ?? contract?.dependents ?? 0,
    fgtsRate: contract?.kind === 'other' ? '0' : contract?.fgtsRate ?? '0.08',
    mode,
    manualInss: o.manualInss ?? null,
    manualIrrf: o.manualIrrf ?? null,
  });
  return {
    contract,
    expectedPayDate,
    defaultDueDate: defaultDue,
    ruleDate,
    calendar: { source: NATIONAL_CALENDAR_SOURCE, localHolidays: holidays, state: ctx.state, city: ctx.city },
    result,
  };
}

payroll.post('/payrolls/preview', async (c) => {
  const body = await parseBody(c, payrollPreviewSchema);
  return c.json(await buildPreview(c, body));
});

payroll.post('/payrolls', async (c) => {
  const body = await parseBody(c, payrollSaveSchema);
  const preview = await buildPreview(c, body);
  const r = preview.result;
  if (r.status !== 'ok') throw new ApiError(422, 'manual_values_required', r.warnings[0] ?? 'Informe os valores do holerite.');
  if ((body.overrides.mode ?? preview.contract?.mode) === 'manual' && !body.adjustmentReason) {
    throw new ApiError(422, 'validation_error', 'Explique a origem dos valores informados manualmente.', { adjustmentReason: 'Obrigatório no modo manual.' });
  }
  const snapshot = {
    personId: body.personId,
    competence: body.competence,
    expectedPayDate: preview.expectedPayDate,
    payDateReason: body.expectedPayDate ? body.payDateReason : null,
    totalEarnings: r.totalEarnings,
    inss: r.inss,
    irrf: r.irrf,
    totalDeductions: r.totalDeductions,
    net: r.net,
    fgts: r.fgts,
    lines: r.lines,
    warnings: r.warnings,
    params: { ...r.params, tables: r.tables, calendar: preview.calendar, defaultDueDate: preview.defaultDueDate },
    adjustmentReason: body.adjustmentReason ?? null,
    createdByPersonId: body.createdByPersonId,
  };
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('save_payroll', { p: snapshot, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

payroll.post('/payrolls/:id/receive', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, payrollReceiveSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('receive_payroll', { p_id: id, p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

payroll.post('/payrolls/:id/cancel', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, z.object({ createdByPersonId: z.uuid() }));
  return c.json(unwrap(await c.get('db').rpc('cancel_payroll', { p_id: id, p_person: body.createdByPersonId })));
});

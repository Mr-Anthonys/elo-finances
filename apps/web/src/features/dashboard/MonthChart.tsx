import { useId, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyPoint } from '@elo/shared/types';
import { formatDate, monthLabel } from '@elo/shared/dates';
import { usePrefs } from '../../app/prefs';
import { Icon } from '../../components/Icon';
import { useMoneyText } from '../../components/ui';

/** Receitas e despesas REAIS acumuladas no mês (eventos confirmados). */
export function MonthChart({ daily, month, onAdd }: { daily: DailyPoint[]; month: string; onAdd: () => void }) {
  const [mode, setMode] = useState<'daily' | 'weekly'>('daily');
  const [show, setShow] = useState({ income: true, expense: true });
  const { animations, hideValues } = usePrefs();
  const fmt = useMoneyText();
  const gid = useId().replace(/:/g, '');
  const hasData = daily.some((d) => Number(d.income) !== 0 || Number(d.expense) !== 0);

  const data = useMemo(() => {
    const pts = daily.map((d, i) => ({ day: i + 1, date: d.date, income: Number(d.incomeCum), expense: Number(d.expenseCum), incomeS: d.incomeCum, expenseS: d.expenseCum }));
    if (mode === 'daily') return pts;
    const last = pts.length;
    return pts.filter((p) => [1, 7, 14, 21, 28, last].includes(p.day));
  }, [daily, mode]);

  return (
    <section className="card section-card chart-card">
      <div className="card-head">
        <div><h2>O ritmo do nosso mês</h2><p>Entradas e saídas, um dia de cada vez.</p></div>
        <button type="button" className="small-control" onClick={() => setMode((m) => (m === 'daily' ? 'weekly' : 'daily'))} aria-label={`Agrupamento: ${mode === 'daily' ? 'diário' : 'semanal'}. Alternar`}>
          {mode === 'daily' ? 'Diário' : 'Semanal'}<Icon name="down" />
        </button>
      </div>
      <div className="chart-legend">
        <button type="button" className="legend-item" aria-pressed={show.income} onClick={() => setShow((s) => ({ ...s, income: !s.income }))}><span className="legend-dot" style={{ background: '#92bda9' }} />Receitas</button>
        <button type="button" className="legend-item" aria-pressed={show.expense} onClick={() => setShow((s) => ({ ...s, expense: !s.expense }))}><span className="legend-dot" />Despesas</button>
        <span className="chart-subvalue">Valores acumulados</span>
      </div>
      {!hasData ? (
        <div className="chart-empty"><Icon name="chart" />Ainda há espaço para o primeiro movimento.<button type="button" className="text-button" onClick={onAdd}>Adicionar lançamento</button></div>
      ) : (
        <div className="chart-area" role="img" aria-label={`Gráfico de receitas e despesas acumuladas de ${monthLabel(month)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={`fill-${gid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#c9bfeb" stopOpacity={0.28} />
                  <stop offset="1" stopColor="#e5def7" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#efedf5" strokeDasharray="4 5" vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} ticks={[1, 5, 10, 15, 20, 25, data.at(-1)?.day ?? 30]} tickFormatter={(d: number) => String(d).padStart(2, '0')} />
              <YAxis tickLine={false} axisLine={false} width={hideValues ? 8 : 46} tick={!hideValues} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)} mil` : String(Math.round(v)))} />
              <Tooltip
                cursor={{ stroke: '#d9d0f0' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className="chart-tooltip visible">
                      <b>{formatDate(p.date, 'long')}</b>
                      {show.income && <strong>Entradas: {fmt(p.incomeS)}</strong>}
                      {show.expense && <span>Saídas: {fmt(p.expenseS)}</span>}
                    </div>
                  );
                }}
              />
              {show.expense && <Area type="monotone" dataKey="expense" stroke="#a191cf" strokeWidth={2.7} fill={`url(#fill-${gid})`} isAnimationActive={animations} animationDuration={900} />}
              {show.income && <Area type="monotone" dataKey="income" stroke="#91baa7" strokeWidth={2.7} fill="none" isAnimationActive={animations} animationDuration={900} />}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

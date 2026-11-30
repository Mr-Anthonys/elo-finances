import { describe, expect, it } from 'vitest';
import { fetchSgs, parseSgs, safeEqual } from '../../src/services/market.js';
import { csvCell, toCsv } from '../../src/services/csv.js';

describe('SGS', () => {
  it('converte datas brasileiras e valida formato', () => {
    expect(parseSgs([{ data: '25/11/2026', valor: '13.75' }])).toEqual([{ refDate: '2026-11-25', value: '13.75' }]);
    expect(() => parseSgs([{ data: '2026-11-25', valor: '13.75' }])).toThrow();
    expect(() => parseSgs([{ data: '25/11/2026', valor: 'abc' }])).toThrow();
    expect(() => parseSgs({ erro: true })).toThrow();
  });

  it('tenta novamente com limite e trata corpo vazio como falha temporária', async () => {
    let calls = 0;
    const fake = async () => {
      calls++;
      return calls < 3 ? new Response('', { status: 200 }) : new Response(JSON.stringify([{ data: '01/10/2026', valor: '0.14' }]));
    };
    const r = await fetchSgs(433, { from: '2026-07-01', to: '2026-11-26' }, fake);
    expect(calls).toBe(3);
    expect(r[0]!.value).toBe('0.14');
  });

  it('desiste após o número máximo de tentativas', async () => {
    let calls = 0;
    const fake = async () => { calls++; return new Response('erro', { status: 503 }); };
    await expect(fetchSgs(432, { from: '2026-11-01', to: '2026-11-26' }, fake, 2)).rejects.toThrow('HTTP 503');
    expect(calls).toBe(2);
  });

  it('URL é fixa e o código da série é validado', async () => {
    let url = '';
    await fetchSgs(432, { from: '2026-11-06', to: '2026-11-26' }, async (u) => { url = u; return new Response('[]'); });
    expect(url).toBe('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json&dataInicial=06/11/2026&dataFinal=26/11/2026');
    await expect(fetchSgs(-1, { from: '2026-11-01', to: '2026-11-26' })).rejects.toThrow();
  });

  it('comparação de segredo', () => {
    expect(safeEqual('Bearer abc', 'Bearer abc')).toBe(true);
    expect(safeEqual('Bearer abd', 'Bearer abc')).toBe(false);
    expect(safeEqual('Bearer ab', 'Bearer abc')).toBe(false);
  });
});

describe('CSV', () => {
  it('neutraliza fórmulas mas preserva números negativos', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`);
    expect(csvCell('+55 11')).toBe(`"'+55 11"`);
    expect(csvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(csvCell('-10,05')).toBe('"-10,05"');
    expect(csvCell('-cmd')).toBe(`"'-cmd"`);
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""');
  });
  it('BOM, separador ; e CRLF', () => {
    expect(toCsv([['a', 'b'], ['1', '2']])).toBe('﻿"a";"b"\r\n"1";"2"\r\n');
  });
});

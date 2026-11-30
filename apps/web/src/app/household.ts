import { useMemo } from 'react';
import type { HouseholdDTO } from '@elo/shared/types';
import { useMe } from '../hooks/queries';

/** Casal carregado (o layout protegido garante que existe). */
export function useHousehold() {
  const me = useMe();
  const household = me.data?.household as HouseholdDTO;
  const today = me.data?.today ?? new Date().toISOString().slice(0, 10);
  return useMemo(() => {
    const people = household?.people ?? [];
    const byId = new Map(people.map((p) => [p.id, p]));
    return {
      household,
      people,
      today,
      email: me.data?.email ?? null,
      personName: (id: string | null | undefined) => (id ? byId.get(id)?.name ?? 'Pessoa' : ''),
      personPos: (id: string | null | undefined) => (id ? byId.get(id)?.position ?? 1 : 1),
      coupleLabel: people.map((p) => p.name).join(' e '),
    };
  }, [household, today, me.data?.email]);
}

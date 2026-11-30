import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatBRL } from '@elo/shared/money';
import { addMonths, monthLabel } from '@elo/shared/dates';
import { usePrefs } from '../app/prefs';
import { useHousehold } from '../app/household';
import { Icon } from './Icon';

/* ---------- Dinheiro (respeita a privacidade dos valores em todo o app) ---------- */
export function Money({ value, big = false, sign }: { value: string | null | undefined; big?: boolean; sign?: '+' | '−' | '↔' }) {
  const { hideValues } = usePrefs();
  if (hideValues) return <span aria-label="valor oculto">••••••</span>;
  const text = formatBRL(value ?? '0');
  if (big) {
    const [cur, ...rest] = text.split(/\s/);
    return <>{sign ? `${sign} ` : ''}<small>{cur}</small>{' '}{rest.join(' ')}</>;
  }
  return <>{sign ? `${sign} ` : ''}{text}</>;
}

/** Formata para textos/tooltips/aria, respeitando a privacidade. */
export function useMoneyText() {
  const { hideValues } = usePrefs();
  return (v: string | null | undefined) => (hideValues ? '••••••' : formatBRL(v ?? '0'));
}

/* ---------- Pessoas ---------- */
export function Avatar({ personId, className = '' }: { personId: string; className?: string }) {
  const { personName, personPos } = useHousehold();
  return <span className={`avatar ${personPos(personId) === 2 ? 'lucas' : ''} ${className}`}>{personName(personId).slice(0, 1).toUpperCase()}</span>;
}

export function Duo() {
  const { people } = useHousehold();
  return <span className="avatar-stack">{people.map((p) => <Avatar key={p.id} personId={p.id} />)}</span>;
}

export function PersonTag({ personId }: { personId: string }) {
  const { personName } = useHousehold();
  return <span className="person-tag"><Avatar personId={personId} />{personName(personId)}</span>;
}

/* ---------- Modal acessível ---------- */
export function Modal({ title, description, onClose, children, large = false }: { title: string; description?: string; onClose: () => void; children: ReactNode; large?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea,button:not([data-close])')?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && ref.current) {
        const all = [...ref.current.querySelectorAll<HTMLElement>('a[href],button,input:not([type=hidden]),select,textarea')].filter((x) => !x.hasAttribute('disabled'));
        const first = all[0];
        const last = all[all.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section ref={ref} className={`modal ${large ? 'large' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="icon-button" data-close onClick={onClose} aria-label="Fechar janela"><Icon name="close" /></button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

export function FormFooter({ onCancel, label, pending, error }: { onCancel: () => void; label: string; pending?: boolean; error?: string | null }) {
  return (
    <>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-footer">
        <button type="button" className="button secondary" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="button primary" disabled={pending}>{pending ? 'Salvando…' : label}</button>
      </div>
    </>
  );
}

/* ---------- Campos ---------- */
export function Field({ label, error, hint, full, children, htmlFor }: { label: string; error?: string; hint?: ReactNode; full?: boolean; children: ReactNode; htmlFor: string }) {
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <small className="field-error" id={`${htmlFor}-error`} role="alert">{error}</small> : hint ? <small>{hint}</small> : null}
    </div>
  );
}

/** Ajuda a ligar aria-invalid/aria-describedby aos inputs. */
export const errProps = (id: string, error?: string) => (error ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-error` } : {});

export function PersonChoice({ value, onChange, error, label = 'Quem está incluindo?' }: { value: string | undefined; onChange: (id: string) => void; error?: string; label?: string }) {
  const { people } = useHousehold();
  const id = useId();
  return (
    <div className="field full" role="group" aria-labelledby={id}>
      <label id={id}>{label}</label>
      <div className="person-choice">
        {people.map((p) => (
          <button key={p.id} type="button" className={value === p.id ? 'chosen' : ''} aria-pressed={value === p.id} onClick={() => onChange(p.id)}>
            <Avatar personId={p.id} />{p.name}{value === p.id && <Icon name="check" />}
          </button>
        ))}
      </div>
      {error ? <small className="field-error" role="alert">{error}</small> : <small>Escolha uma pessoa para identificar este registro. O acesso é compartilhado: é uma informação declarada.</small>}
    </div>
  );
}

/* ---------- Controles de contexto ---------- */
export function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { today, household } = useHousehold();
  const id = useId();
  const current = today.slice(0, 7);
  const start = (household?.startDate ?? today).slice(0, 7);
  const first = start < addMonths(current, -24) ? addMonths(current, -24) : start;
  const options: string[] = [];
  for (let m = addMonths(current, 12); m >= first; m = addMonths(m, -1)) options.push(m);
  if (!options.includes(value)) options.push(value);
  return (
    <div className="month-control">
      <Icon name="calendar" />
      <label className="screen-reader" htmlFor={id}>Mês de referência</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((m) => <option key={m} value={m}>{monthLabel(m)}{m === current ? ' · atual' : ''}</option>)}
      </select>
    </div>
  );
}

export function CoupleFilter({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { people } = useHousehold();
  return (
    <div className="segmented" role="group" aria-label="Filtrar por quem incluiu">
      <button type="button" className={value === null ? 'active' : ''} aria-pressed={value === null} onClick={() => onChange(null)}><Icon name="people" />Nós dois</button>
      {people.map((p) => (
        <button type="button" key={p.id} className={value === p.id ? 'active' : ''} aria-pressed={value === p.id} onClick={() => onChange(p.id)}>{p.name}</button>
      ))}
    </div>
  );
}

/* ---------- Estados ---------- */
export function LoadingState({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="screen-reader">{label}</span>
      <div className="skeleton skeleton-line" style={{ width: '60%' }} />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line" style={{ width: '80%' }} />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'Não foi possível carregar.';
  return (
    <div className="state-box error" role="alert">
      <Icon name="alert" />
      <span>{msg}</span>
      {onRetry && <button type="button" className="button secondary" onClick={onRetry}><Icon name="refresh" />Tentar novamente</button>}
    </div>
  );
}

export function EmptyState({ icon = 'list', children, action }: { icon?: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty"><Icon name={icon} />{children}{action && <div style={{ marginTop: 15 }}>{action}</div>}</div>;
}

export function StatCard({ label, value, note, color }: { label: string; value: string | null; note?: ReactNode; color?: string }) {
  return (
    <section className="card stat-card">
      <small>{label}</small>
      <strong style={color ? { color } : undefined}><Money value={value} /></strong>
      {note && <p>{note}</p>}
    </section>
  );
}

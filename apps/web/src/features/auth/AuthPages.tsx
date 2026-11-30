import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { UF } from '@elo/shared/schemas';
import { parseUserMoney } from '@elo/shared/money';
import { isISODate, todayIn } from '@elo/shared/dates';
import { supabase } from '../../lib/supabase';
import { config } from '../../lib/env';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../app/auth';
import { useMe } from '../../hooks/queries';
import { AnimatedWallet, Brand } from '../../components/Brand';
import { Field, LoadingState, errProps } from '../../components/ui';

function AuthLayout({ eyebrow, title, intro, children, wide = false }: { eyebrow: string; title: string; intro: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <main className="login-page">
      <section className="login-visual">
        <Link className="brand" to="/entrar"><Brand /></Link>
        <AnimatedWallet />
        <h1>Uma vida a dois.<br />Um futuro<br />em equilíbrio.</h1>
        <p>Mais conversa, menos preocupação.<br />O dinheiro encontra um novo jeito de fazer parte dos planos de vocês.</p>
      </section>
      <section className="login-form-area">
        <div className={`login-box ${wide ? 'onboarding-box' : ''}`}>
          <div className="eyebrow">{eyebrow}</div>
          <h2>{title}</h2>
          <p>{intro}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

const passwordRule = (v: string) => (v.length >= 8 && /\d/.test(v) && /[A-Za-z]/.test(v)) || 'Use pelo menos 8 caracteres, com letras e números.';

export function LoginPage() {
  const { session } = useAuth();
  const location = useLocation() as { state?: { from?: string } };
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ defaultValues: { email: '', password: '' } });
  if (session) return <Navigate to={location.state?.from ?? '/'} replace />;
  return (
    <AuthLayout eyebrow="BEM-VINDOS AO NOSSO ESPAÇO" title="Bom ter vocês por aqui." intro={<>Um único acesso para cuidar do dinheiro<br />e dos planos do casal.</>}>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        const { error: e } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
        if (e) setError(e.message.includes('Email not confirmed') ? 'Confirme o e-mail antes de entrar. Procure a mensagem na caixa de entrada.' : 'E-mail ou senha incorretos.');
      })}>
        <Field label="E-mail do casal" htmlFor="l-email" error={errors.email?.message}><input id="l-email" type="email" autoComplete="email" placeholder="nosso@email.com" {...register('email', { required: 'Informe o e-mail.' })} {...errProps('l-email', errors.email?.message)} /></Field>
        <Field label="Senha compartilhada" htmlFor="l-pw" error={errors.password?.message}><input id="l-pw" type="password" autoComplete="current-password" {...register('password', { required: 'Informe a senha.' })} {...errProps('l-pw', errors.password?.message)} /></Field>
        <button className="button primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Entrando…' : 'Entrar no nosso espaço'}</button>
        {error && <p className="auth-message err" role="alert">{error}</p>}
      </form>
      <div className="login-links"><Link to="/cadastro">Criar a conta do casal</Link><Link to="/recuperar-senha">Esqueci a senha</Link></div>
      <p className="login-note">Um acesso para os dois. Em cada registro, vocês escolhem quem está incluindo — é uma informação declarada, não uma prova de identidade individual.</p>
    </AuthLayout>
  );
}

export function SignupPage() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ defaultValues: { email: '', password: '', confirm: '' } });
  return (
    <AuthLayout eyebrow="UMA CONTA PARA O CASAL" title="Vamos começar juntos." intro="Usem um e-mail que os dois acessem. Depois da confirmação, vocês cadastram os dois perfis.">
      {done ? <p className="auth-message ok" role="status">Enviamos um link de confirmação para <strong>{done}</strong>. Abram o e-mail para ativar a conta.</p> : (
        <form noValidate onSubmit={handleSubmit(async (f) => {
          setError(null);
          if (f.password !== f.confirm) return setError('As senhas não conferem.');
          const { error: e } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { emailRedirectTo: `${config.appUrl}/auth/callback` } });
          if (e) return setError(e.message.toLowerCase().includes('password') ? 'Senha fraca: use letras e números, com pelo menos 8 caracteres.' : 'Não foi possível criar a conta agora.');
          setDone(f.email.trim());
        })}>
          <Field label="E-mail do casal" htmlFor="s-email" error={errors.email?.message}><input id="s-email" type="email" autoComplete="email" {...register('email', { required: 'Informe o e-mail.' })} {...errProps('s-email', errors.email?.message)} /></Field>
          <Field label="Senha compartilhada" htmlFor="s-pw" error={errors.password?.message} hint="Mínimo de 8 caracteres, com letras e números."><input id="s-pw" type="password" autoComplete="new-password" {...register('password', { validate: passwordRule })} {...errProps('s-pw', errors.password?.message)} /></Field>
          <Field label="Confirme a senha" htmlFor="s-pw2"><input id="s-pw2" type="password" autoComplete="new-password" {...register('confirm', { required: true })} /></Field>
          <button className="button primary" type="submit" disabled={isSubmitting}>Criar conta</button>
          {error && <p className="auth-message err" role="alert">{error}</p>}
        </form>
      )}
      <div className="login-links"><Link to="/entrar">Já temos conta</Link></div>
    </AuthLayout>
  );
}

export function RecoverPage() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({ defaultValues: { email: '' } });
  return (
    <AuthLayout eyebrow="RECUPERAR ACESSO" title="Sem problema." intro="Enviaremos um link para criar uma nova senha.">
      {sent ? <p className="auth-message ok" role="status">Se houver uma conta com esse e-mail, o link de redefinição chegará em instantes.</p> : (
        <form noValidate onSubmit={handleSubmit(async (f) => {
          await supabase.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${config.appUrl}/redefinir-senha` });
          setSent(true); // mesma resposta exista ou não a conta
        })}>
          <Field label="E-mail do casal" htmlFor="r-email"><input id="r-email" type="email" autoComplete="email" {...register('email', { required: true })} /></Field>
          <button className="button primary" type="submit" disabled={isSubmitting}>Enviar link</button>
        </form>
      )}
      <div className="login-links"><Link to="/entrar">Voltar para o login</Link></div>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const { session, ready } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ defaultValues: { password: '', confirm: '' } });
  if (!ready) return <div className="page-loading"><LoadingState /></div>;
  return (
    <AuthLayout eyebrow="NOVA SENHA" title="Uma senha nova para os dois." intro="Escolham uma senha que ambos lembrem.">
      {!session ? <p className="auth-message err" role="alert">O link expirou ou já foi usado. <Link to="/recuperar-senha">Peça um novo link.</Link></p> : (
        <form noValidate onSubmit={handleSubmit(async (f) => {
          setError(null);
          if (f.password !== f.confirm) return setError('As senhas não conferem.');
          const { error: e } = await supabase.auth.updateUser({ password: f.password });
          if (e) return setError('Não foi possível salvar a nova senha. Peça um novo link.');
          navigate('/', { replace: true });
        })}>
          <Field label="Nova senha" htmlFor="n-pw" error={errors.password?.message}><input id="n-pw" type="password" autoComplete="new-password" {...register('password', { validate: passwordRule })} /></Field>
          <Field label="Confirme" htmlFor="n-pw2"><input id="n-pw2" type="password" autoComplete="new-password" {...register('confirm', { required: true })} /></Field>
          <button className="button primary" type="submit" disabled={isSubmitting}>Salvar nova senha</button>
          {error && <p className="auth-message err" role="alert">{error}</p>}
        </form>
      )}
    </AuthLayout>
  );
}

/** Retorno dos links de e-mail (PKCE): o SDK troca o `code` pela sessão. */
export function AuthCallbackPage() {
  const { session, ready } = useAuth();
  const [params] = useSearchParams();
  const errorDesc = params.get('error_description');
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => { const t = setTimeout(() => setTimedOut(true), 8000); return () => clearTimeout(t); }, []);
  if (session) return <Navigate to="/" replace />;
  if (errorDesc || (ready && timedOut)) {
    return (
      <AuthLayout eyebrow="CONFIRMAÇÃO" title="Não deu certo desta vez." intro="O link pode ter expirado ou já ter sido usado.">
        <p className="auth-message err" role="alert">Entrem com e-mail e senha; se a conta ainda não estiver confirmada, peçam um novo cadastro.</p>
        <div className="login-links"><Link to="/entrar">Ir para o login</Link></div>
      </AuthLayout>
    );
  }
  return <div className="page-loading"><LoadingState label="Confirmando o acesso…" /></div>;
}

interface OnboardingForm { coupleName: string; person1: string; person2: string; city: string; state: string; accountName: string; openingBalance: string; startDate: string }

export function OnboardingPage() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const today = todayIn();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<OnboardingForm>({
    defaultValues: { coupleName: '', person1: '', person2: '', city: '', state: 'SP', accountName: 'Conta do casal', openingBalance: '0,00', startDate: today },
  });
  if (me.isLoading) return <div className="page-loading"><LoadingState /></div>;
  if (me.data?.household) return <Navigate to="/" replace />;
  return (
    <AuthLayout wide eyebrow="PRIMEIROS PASSOS" title="Quem faz parte deste elo?" intro="Duas pessoas, um acesso. Esses nomes identificam quem registra cada movimento.">
      <div className="steps" aria-hidden="true"><span className="on" /><span className="on" /><span /></div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        const opening = parseUserMoney(f.openingBalance || '0');
        if (opening === null || Number(opening) < 0) return setError('Informe um saldo inicial válido (pode ser zero).');
        try {
          await api('POST', '/household/onboarding', { ...f, coupleName: f.coupleName || null, openingBalance: opening });
          await qc.invalidateQueries({ queryKey: ['me'] });
          navigate('/', { replace: true });
        } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível concluir agora.'); }
      })}>
        <div className="form-grid">
          <Field label="Pessoa 1" htmlFor="o-p1" error={errors.person1?.message}><input id="o-p1" maxLength={24} autoComplete="off" {...register('person1', { required: 'Informe o nome.' })} {...errProps('o-p1', errors.person1?.message)} /></Field>
          <Field label="Pessoa 2" htmlFor="o-p2" error={errors.person2?.message}><input id="o-p2" maxLength={24} autoComplete="off" {...register('person2', { required: 'Informe o nome.', validate: (v, all) => v.trim().toLowerCase() !== all.person1.trim().toLowerCase() || 'Escolham dois nomes diferentes.' })} {...errProps('o-p2', errors.person2?.message)} /></Field>
          <Field label="Nome do casal (opcional)" htmlFor="o-cn" full><input id="o-cn" maxLength={60} {...register('coupleName')} /></Field>
          <Field label="Cidade" htmlFor="o-city" error={errors.city?.message}><input id="o-city" maxLength={80} autoComplete="address-level2" {...register('city', { required: 'Informe a cidade.' })} /></Field>
          <Field label="UF" htmlFor="o-uf"><select id="o-uf" {...register('state')}>{UF.map((u) => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Conta principal" htmlFor="o-acc" full hint="A conta onde o dinheiro do dia a dia fica. Vocês podem cadastrar outras depois."><input id="o-acc" maxLength={60} {...register('accountName', { required: true })} /></Field>
          <Field label="Saldo disponível hoje (R$)" htmlFor="o-open" hint="Pode ser zero. Fica datado e registrado — não conta como receita."><input id="o-open" inputMode="decimal" {...register('openingBalance')} /></Field>
          <Field label="Data do saldo" htmlFor="o-date" error={errors.startDate?.message}><input id="o-date" type="date" max={today} {...register('startDate', { validate: (v) => (isISODate(v) && v <= today) || 'Data inválida.' })} /></Field>
        </div>
        <button className="button primary" type="submit" disabled={isSubmitting}>Criar nosso espaço</button>
        {error && <p className="auth-message err" role="alert">{error}</p>}
      </form>
    </AuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import { TolisoLogo } from './TolisoLogo';

interface LoginViewProps {
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

export function LoginView({ onGoogleSignIn, signingIn, authError }: LoginViewProps) {
  const [email, setEmail] = useState('mariana.costa@email.com');
  const [password, setPassword] = useState('••••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(
      'Este aplicativo utiliza acesso seguro via Google. Clique em "Continuar com Google" para entrar na sua planilha.',
    );
  };

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-light-surface animate-screen-enter">
      {/* Painel esquerdo: apresentação calma em azul bebê */}
      <section className="hidden lg:flex lg:col-span-6 bg-baby-blue-tint border-r border-baby-blue-soft p-gutter-xl flex-col justify-between">
        <header className="flex items-center gap-gutter-sm">
          <TolisoLogo className="w-12 h-12" />
          <span className="font-headline text-headline-lg text-light-on-primary-container">
            Toliso
          </span>
        </header>

        <div className="max-w-md flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <h1 className="font-headline text-display-lg text-light-on-primary-container text-balance">
              Seus gastos do dia direto na planilha.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
              Conte o que você gastou em uma mensagem simples e acompanhe tudo organizado por
              categoria, sem fórmulas manuais.
            </p>
          </div>

          {/* Prévia realista do fluxo */}
          <div className="bg-light-surface-container-lowest border border-baby-blue-soft rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div className="bg-baby-blue-tint rounded-md px-gutter-md py-gutter-sm">
                <p className="font-body text-body-md text-light-on-primary-container">
                  &ldquo;Mercado Pão de Açúcar deu R$ 248,90 hoje&rdquo;
                </p>
              </div>
              <span className="font-label text-label-sm text-light-on-surface-variant shrink-0 tabular-nums">
                14:08
              </span>
            </div>

            <div className="border-t border-light-outline-variant pt-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-light-tertiary"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span className="font-label text-label-lg text-light-on-surface">Alimentação</span>
              </div>
              <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                R$ 248,90
              </span>
            </div>
          </div>
        </div>

        <footer className="flex items-center gap-gutter-md">
          <span className="font-label text-label-sm text-light-on-primary-container">
            Controle pessoal e familiar
          </span>
        </footer>
      </section>

      {/* Painel direito: formulário de login */}
      <section className="lg:col-span-6 flex items-center justify-center p-gutter-lg lg:p-gutter-xl">
        <div className="w-full max-w-sm flex flex-col gap-gutter-lg">
          <div className="flex lg:hidden items-center gap-gutter-sm">
            <TolisoLogo className="w-10 h-10" />
            <span className="font-headline text-headline-md text-light-on-surface">Toliso</span>
          </div>

          <header className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-lg text-light-on-surface">
              Acesse sua conta
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Entre para continuar registrando seus gastos e visualizar sua planilha de dezembro.
            </p>
          </header>

          {(authError || notice) && (
            <div
              role="status"
              className={`rounded-md border px-gutter-md py-gutter-sm text-body-md ${
                authError
                  ? 'bg-light-error-container border-light-error/30 text-light-on-error-container'
                  : 'bg-baby-blue-tint border-baby-blue-soft text-light-on-primary-container'
              }`}
            >
              {authError || notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-light-on-surface">E-mail</span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  inputMode="email"
                  className="w-full rounded pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-baby-blue-soft focus:outline-none transition-colors duration-state-change"
                />
              </div>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-lg text-light-on-surface">Senha</span>
                <button
                  type="button"
                  onClick={() =>
                    setNotice(
                      'A recuperação de senha é feita diretamente pela sua conta Google. Use "Continuar com Google" abaixo.',
                    )
                  }
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  className="w-full rounded pl-10 pr-10 py-gutter-sm bg-light-surface-container-lowest border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-2 focus:ring-baby-blue-soft focus:outline-none transition-colors duration-state-change"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Mostrar ou ocultar senha"
                  className="absolute right-2.5 text-light-on-surface-variant hover:text-light-on-surface p-1 rounded transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[44px] rounded bg-light-primary text-light-on-primary font-body transition-colors duration-state-change ease-state-change hover:bg-light-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 active:scale-[0.98]"
            >
              <span className="font-label text-label-lg">Entrar na conta</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <div className="flex items-center gap-gutter-md">
            <div className="h-px flex-1 bg-light-outline-variant" />
            <span className="font-label text-label-sm text-light-on-surface-variant">ou</span>
            <div className="h-px flex-1 bg-light-outline-variant" />
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void onGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm min-h-[44px] rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface transition-colors duration-state-change hover:bg-baby-blue-tint hover:border-baby-blue-soft disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span
              className="material-symbols-outlined text-[18px] text-light-primary"
              aria-hidden="true"
            >
              account_circle
            </span>
            <span className="font-label text-label-lg">
              {signingIn ? 'Conectando...' : 'Continuar com Google'}
            </span>
          </button>

          <p className="font-body text-body-md text-light-on-surface-variant text-center">
            Ainda não tem conta?{' '}
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void onGoogleSignIn()}
              className="text-light-primary font-label text-label-lg hover:underline disabled:opacity-60"
            >
              Criar conta gratuita
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}

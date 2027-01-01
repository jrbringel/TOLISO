import type { AppRoute, UserProfile } from '../types';
import { getInitials } from '../types';
import { TolisoLogo } from './TolisoLogo';

interface SidebarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  profile: UserProfile | null;
  fallbackName: string;
  onLogout: () => void;
  mobileOpen: boolean;
  onSetMobileOpen: (open: boolean) => void;
  assistantProcessing?: boolean;
}

const NAV_ITEMS: { id: AppRoute; label: string; icon: string }[] = [
  { id: 'assistente', label: 'Assistente', icon: 'chat_bubble' },
  { id: 'planilha', label: 'Planilha', icon: 'table_chart' },
  { id: 'dashboard', label: 'Dashboard', icon: 'bar_chart' },
];

export function Sidebar({
  route,
  onNavigate,
  profile,
  fallbackName,
  onLogout,
  mobileOpen,
  onSetMobileOpen,
  assistantProcessing = false,
}: SidebarProps) {
  const displayName = profile?.displayName || fallbackName || 'Mariana Costa';
  const planLabel = profile?.planLabel || 'Plano Familiar';
  const initials = getInitials(displayName);

  const handleSelect = (next: AppRoute) => {
    onNavigate(next);
    onSetMobileOpen(false);
  };

  return (
    <>
      {/* Barra superior mobile */}
      <header className="lg:hidden flex items-center justify-between px-gutter-md py-gutter-sm bg-light-surface-container-lowest border-b border-light-outline-variant sticky top-0 z-20">
        <div className="flex items-center gap-gutter-sm">
          <TolisoLogo className="w-9 h-9" />
          <span className="font-title text-title-lg text-light-on-surface whitespace-nowrap shrink-0">
            Toliso
          </span>
        </div>
        <button
          type="button"
          onClick={() => onSetMobileOpen(true)}
          aria-label="Abrir menu"
          className="inline-flex items-center justify-center w-10 h-10 rounded text-light-on-surface hover:bg-baby-blue-tint transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            menu
          </span>
        </button>
      </header>

      {/* Backdrop mobile */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/30 z-20"
          onClick={() => onSetMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navegação lateral compartilhada */}
      <aside
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 flex' : 'hidden'
        } lg:flex lg:sticky lg:top-0 lg:h-screen w-[248px] shrink-0 bg-light-surface-container-lowest border-r border-light-outline-variant p-gutter-lg flex-col justify-between z-30`}
      >
        <div className="flex flex-col gap-gutter-xl">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <TolisoLogo className="w-10 h-10" />
              <span className="font-headline text-headline-md text-light-on-surface whitespace-nowrap shrink-0">
                Toliso
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSetMobileOpen(false)}
              aria-label="Fechar menu"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <nav aria-label="Navegação principal" className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const active = route === item.id;
              const showSpinner = item.id === 'assistente' && assistantProcessing;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded text-left transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-baby-blue-tint text-light-on-primary-container border border-baby-blue-soft'
                      : 'text-light-on-surface-variant border border-transparent hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="font-label text-label-lg">{item.label}</span>
                  </span>
                  {showSpinner && (
                    <span
                      className="material-symbols-outlined text-[16px] text-light-primary animate-spin shrink-0"
                      aria-label="Processando em segundo plano"
                    >
                      progress_activity
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <footer className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-9 h-9 rounded-full bg-baby-blue-soft text-light-on-primary-container flex items-center justify-center shrink-0">
              <span className="font-label text-label-lg">{initials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-light-on-surface truncate">
                {displayName}
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant truncate">
                {planLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sair da conta"
            title="Sair da conta"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
          </button>
        </footer>
      </aside>
    </>
  );
}

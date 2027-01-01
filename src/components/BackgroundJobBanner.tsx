import type { AppRoute, AssistantJobBanner } from '../types';

interface BackgroundJobBannerProps {
  banner: AssistantJobBanner;
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onDismiss: () => void;
}

export function BackgroundJobBanner({
  banner,
  currentRoute,
  onNavigate,
  onDismiss,
}: BackgroundJobBannerProps) {
  if (banner.status === 'idle') return null;
  // When on the Assistant view, the chat already shows the inline spinner/alerts
  if (currentRoute === 'assistente' && banner.status === 'processing') return null;

  let toneClasses = 'bg-baby-blue-tint border-baby-blue-soft text-light-on-primary-container';
  let iconName = 'progress_activity';
  let spin = true;

  if (banner.status === 'success') {
    toneClasses =
      'bg-light-tertiary-container/30 border-light-tertiary-container text-light-on-tertiary-container';
    iconName = 'check_circle';
    spin = false;
  } else if (banner.status === 'error') {
    toneClasses =
      'bg-light-error-container border-light-error/30 text-light-on-error-container';
    iconName = 'error';
    spin = false;
  } else if (banner.status === 'duplicate') {
    toneClasses =
      'bg-light-secondary-container/25 border-light-secondary-container text-light-on-secondary-container';
    iconName = 'warning';
    spin = false;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`max-w-[1160px] mx-auto mb-gutter-md rounded-md border px-gutter-md py-gutter-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm animate-screen-enter ${toneClasses}`}
    >
      <div className="flex items-center gap-gutter-sm min-w-0">
        <span
          className={`material-symbols-outlined text-[18px] shrink-0 ${spin ? 'animate-spin' : ''}`}
          aria-hidden="true"
        >
          {iconName}
        </span>
        <span className="font-body text-body-md truncate sm:whitespace-normal">
          {banner.message}
        </span>
      </div>

      <div className="flex items-center gap-gutter-sm shrink-0">
        {banner.status === 'success' && currentRoute !== 'planilha' && (
          <button
            type="button"
            onClick={() => onNavigate('planilha')}
            className="font-label text-label-sm underline whitespace-nowrap hover:opacity-80"
          >
            Ver planilha
          </button>
        )}
        {(banner.status === 'duplicate' || banner.status === 'error') &&
          currentRoute !== 'assistente' && (
            <button
              type="button"
              onClick={() => onNavigate('assistente')}
              className="font-label text-label-sm underline whitespace-nowrap hover:opacity-80"
            >
              Abrir assistente
            </button>
          )}
        {banner.status !== 'processing' && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar notificação"
            className="hover:opacity-75"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';

const TOLISO_ICON_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrDzfIVnE3yNoNFu694HLDF5FzKRkcC4ZECQCSfvJmF35CTxqoGd5F6jJmieMXOu-0r4yD6XnfaHdst8Cpi0pasmx_RXMH2TwDAscdqO01yJc_SpizoTp4Q7bCU65nlWWwK5SdP9hzxGQ_M77JwfecC8qqFTCSky37QJp0V-H22o0dlUFgIhZS4LAWdnXjgNtmueo1NmBQe6TrxFOjsAO3Fyo6m788Il4suVi1vG-DbDWkjdjs4';

export function TolisoLogo({ className = 'w-10 h-10' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0`}
        aria-label="Toliso"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="2" />
          <path d="M7 9H17M7 13H13M7 17H11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={TOLISO_ICON_URL}
      alt="Toliso"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-contain shrink-0`}
    />
  );
}

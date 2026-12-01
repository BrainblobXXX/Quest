'use client';

export function HeaderIcon({ kind }: { kind: 'inventory' | 'rules' }) {
  return (
    <svg
      className="btn-icon"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'inventory' && (
        <>
          <path d="M5.5 8.5h13l-1 11h-11l-1-11Z" />
          <path d="M9 8.5V6a3 3 0 0 1 6 0v2.5" />
        </>
      )}
      {kind === 'rules' && (
        <>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
          <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
          <path d="M8 7h8M8 10h5" />
        </>
      )}
    </svg>
  );
}

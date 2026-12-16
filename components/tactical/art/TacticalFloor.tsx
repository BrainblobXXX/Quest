'use client';

/** Векторный каменный пол: мелкие неровные плиты, трещины и пыль. */
export function TacticalFloor() {
  return (
    <svg
      className="tactical-floor"
      viewBox="0 0 600 600"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <pattern id="tomb-floor-pattern" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill="#3c3325" />
          <path d="M0 0H9L12 6L7 12L0 10Z" fill="#463b2a" />
          <path d="M9 0H20V7L13 11L12 6Z" fill="#3b3122" />
          <path d="M0 12L7 12L13 11L18 16L20 20H0Z" fill="#403625" />
          <path d="M13 11L20 7V20H18Z" fill="#4a3d2b" />
          <path d="M0 10L7 12L13 11L18 16L20 20" fill="none" stroke="#211b12" strokeWidth=".75" opacity=".8" />
          <path d="M9 0L12 6L7 12M20 7L13 11" fill="none" stroke="#5b4b33" strokeWidth=".5" opacity=".7" />
          <path d="M3 3L5 7L4 9M15 3L17 6M9 14L11 17M16 18L18 16" fill="none" stroke="#1b160f" strokeWidth=".55" opacity=".7" />
          <circle cx="4" cy="16" r=".8" fill="#1b160f" opacity=".6" />
          <circle cx="17" cy="5" r=".7" fill="#1b160f" opacity=".5" />
        </pattern>
        <radialGradient id="tomb-floor-shade" cx="50%" cy="48%" r="66%">
          <stop offset="0%" stopColor="#0a0b07" stopOpacity=".12" />
          <stop offset="70%" stopColor="#080704" stopOpacity=".45" />
          <stop offset="100%" stopColor="#050403" stopOpacity=".8" />
        </radialGradient>
      </defs>

      <rect width="600" height="600" fill="url(#tomb-floor-pattern)" />
      <rect width="600" height="600" fill="url(#tomb-floor-shade)" />
    </svg>
  );
}

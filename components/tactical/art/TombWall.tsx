'use client';

/** Векторная стена склепа: только кладка и чадящие факелы. */
export function TombWall() {
  return (
    <svg
      className="tomb-wall-svg"
      viewBox="0 0 800 200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="tomb-torch-glow" cx="50%" cy="45%" r="52%">
          <stop offset="0%" stopColor="#ffc45e" stopOpacity=".31" />
          <stop offset="38%" stopColor="#d17b25" stopOpacity=".11" />
          <stop offset="100%" stopColor="#3a210b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tomb-wall-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17130d" />
          <stop offset="42%" stopColor="#2e2519" />
          <stop offset="100%" stopColor="#090705" />
        </linearGradient>
        <pattern id="tomb-brick-pattern" width="104" height="34" patternUnits="userSpaceOnUse">
          <rect width="104" height="34" fill="none" />
          <path d="M0 0H104M0 17H104M0 34H104M26 0V17M78 0V17M0 17V34M52 17V34M104 17V34"
                stroke="#6b5434" strokeWidth="1.4" opacity=".24" />
          <path d="M8 9H18M61 6H69M87 25H99M30 28H40" stroke="#8b6c3e" strokeWidth="1.2" opacity=".16" />
        </pattern>
      </defs>

      <rect width="800" height="200" fill="#090705" />
      <rect width="800" height="200" fill="url(#tomb-wall-shade)" />
      <rect width="800" height="200" fill="url(#tomb-brick-pattern)" opacity=".9" />

      {/* трещины и паутина */}
      <g fill="none" stroke="#160f09" strokeWidth="1.8" opacity=".75">
        <path d="M92 38L88 49L96 58M188 34L180 43L185 52M286 36L294 44M509 35L501 45L506 55M612 33L620 42M707 37L698 48" />
        <path d="M212 160L218 151L215 142M548 158L541 149L545 137M322 40L330 48M478 38L470 47M120 62L128 72M684 60L676 71" />
      </g>
      <g fill="none" stroke="#8a744d" strokeWidth="1" opacity=".3">
        <path d="M120 30L128 36M360 28L368 35M660 30L650 38M258 166L270 160M540 166L530 158" />
      </g>
      <g fill="none" stroke="#a99a7a" strokeWidth="1" opacity=".24">
        <path d="M24 30C37 32 40 43 33 52C26 61 40 64 46 58M776 30C763 32 760 43 767 52C774 61 760 64 754 58" />
      </g>

      {/* факелы */}
      {[196, 604].map((x) => (
        <g key={x} transform={`translate(${x} 145) scale(0.5) translate(${-x} -145)`}>
          <circle cx={x} cy="96" r="88" fill="url(#tomb-torch-glow)" className="tomb-torch-glow" />

          {/* дым над пламенем */}
          <g className="tomb-smoke">
            <path d={`M${x - 7} 88C${x - 13} 77 ${x - 2} 69 ${x - 8} 57C${x - 13} 47 ${x - 4} 40 ${x - 9} 30C${x - 12} 24 ${x - 8} 19 ${x - 6} 15`} fill="none" stroke="#57534a" strokeWidth="5" strokeLinecap="round" opacity=".18" />
            <path d={`M${x + 4} 84C${x + 9} 73 ${x + 1} 64 ${x + 8} 53C${x + 13} 44 ${x + 5} 36 ${x + 10} 27`} fill="none" stroke="#4a463e" strokeWidth="3.5" strokeLinecap="round" opacity=".14" />
            <path d={`M${x - 1} 92C${x - 4} 82 ${x - 10} 75 ${x - 6} 65`} fill="none" stroke="#6a655a" strokeWidth="2" strokeLinecap="round" opacity=".12" />
          </g>

          <path d={`M${x - 8} 132L${x + 8} 132L${x + 5} 145H${x - 5}Z`} fill="#2b1c10" stroke="#8a6030" strokeWidth="2" />
          <path d={`M${x - 15} 130H${x + 15}M${x} 145V165M${x - 9} 165H${x + 9}`} stroke="#7c572b" strokeWidth="3" />
          <path d={`M${x - 22} 74C${x - 20} 64 ${x - 10} 60 ${x} 60C${x + 10} 60 ${x + 20} 64 ${x + 22} 74`}
                fill="none" stroke="#624525" strokeWidth="3" />
          <g className="tomb-flame">
            <path d={`M${x} 131C${x - 10} 119 ${x - 7} 106 ${x} 95C${x + 8} 107 ${x + 9} 119 ${x} 131Z`} fill="#e77d24" />
            <path d={`M${x} 126C${x - 5} 117 ${x - 3} 108 ${x} 101C${x + 5} 110 ${x + 5} 118 ${x} 126Z`} fill="#ffd37a" />
            <path d={`M${x} 121C${x - 2} 115 ${x - 1} 109 ${x} 105C${x + 2} 110 ${x + 2} 116 ${x} 121Z`} fill="#fff1bd" />
          </g>
        </g>
      ))}
    </svg>
  );
}

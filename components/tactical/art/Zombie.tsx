'use client';

/** Векторный зомби для тактической арены. */
export function ZombieSvg({ state = 'idle' }: { state?: 'idle' | 'walk' }) {
  return (
    <svg className={`zombie-svg is-${state}`} viewBox="0 0 180 240" role="img" aria-label="Зомби">
      <ellipse className="zombie-shadow" cx="92" cy="226" rx="42" ry="9" />
      <g className="zombie-leg-left">
        <path d="M72 176L66 218L80 222L86 180Z" fill="#3b382d" stroke="#17160f" strokeWidth="4" />
        <path d="M63 219L81 222L80 229L60 227Z" fill="#1c1a13" stroke="#0d0c08" strokeWidth="3" />
      </g>
      <g className="zombie-leg-right">
        <path d="M104 178L110 220L124 218L116 176Z" fill="#343126" stroke="#17160f" strokeWidth="4" />
        <path d="M109 220L127 218L129 226L108 229Z" fill="#1c1a13" stroke="#0d0c08" strokeWidth="3" />
      </g>
      <g className="zombie-body">
        <path d="M69 91C57 111 55 145 61 180C72 193 111 193 121 178C126 143 122 111 111 91Z" fill="#4c5940" stroke="#171b11" strokeWidth="4" />
        <path d="M76 98C72 129 73 155 77 178L92 186L107 177C110 151 108 124 104 98Z" fill="#647352" opacity=".8" />
        <path d="M66 150L60 163L76 170L82 158Z" fill="#3a3327" stroke="#171b11" strokeWidth="3" />
        <path d="M114 149L122 164L107 170L101 158Z" fill="#3a3327" stroke="#171b11" strokeWidth="3" />
        <path d="M61 179C73 187 108 188 121 177L124 192C110 201 72 202 58 191Z" fill="#303629" stroke="#171b11" strokeWidth="3" />
      </g>
      <g className="zombie-arm-left">
        <path d="M70 103C57 115 48 134 52 153L65 151C63 136 69 121 80 113Z" fill="#556347" stroke="#171b11" strokeWidth="4" />
        <path d="M50 151L68 150L69 165L51 167Z" fill="#8e8c6d" stroke="#171b11" strokeWidth="3" />
        <path d="M52 159L44 154M54 164L45 163M58 154L51 147" stroke="#c0b78d" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <g className="zombie-arm-right">
        <path d="M111 103C123 114 132 132 130 151L117 151C119 137 113 122 102 113Z" fill="#556347" stroke="#171b11" strokeWidth="4" />
        <path d="M116 150L133 152L132 166L114 165Z" fill="#8e8c6d" stroke="#171b11" strokeWidth="3" />
        <path d="M130 158L139 153M129 163L139 164M124 153L132 146" stroke="#c0b78d" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <g className="zombie-head">
        <path d="M81 64C81 51 88 45 96 45C105 45 112 52 111 65L108 85C103 93 87 94 82 85Z" fill="#8e9b76" stroke="#171b11" strokeWidth="4" />
        <path d="M83 48C87 39 96 36 105 41C111 44 114 51 111 57C104 54 96 54 90 57C87 54 85 51 83 48Z" fill="#4b4432" stroke="#171b11" strokeWidth="3" />
        <circle cx="87" cy="68" r="3" fill="#d9b24c" />
        <circle cx="103" cy="68" r="3" fill="#d9b24c" />
        <path d="M83 80C88 86 99 86 104 79C101 92 88 93 83 80Z" fill="#38241e" stroke="#171b11" strokeWidth="2.5" />
        <path d="M87 82V88M94 83V89M101 82V87" stroke="#ddd0a5" strokeWidth="1.8" />
        <path d="M77 71L84 69M106 69L113 71" stroke="#171b11" strokeWidth="2" strokeLinecap="round" />
        <path d="M91 90L88 100M100 90L103 99" stroke="#2a2017" strokeWidth="2" opacity=".6" />
      </g>
    </svg>
  );
}

/** Тело поверженного зомби. */
export function ZombieCorpse() {
  return (
    <svg className="zombie-corpse" viewBox="0 0 180 120" aria-hidden="true">
      <ellipse cx="92" cy="94" rx="54" ry="12" fill="#080706" opacity=".55" />
      <path d="M38 88C50 72 72 66 95 70C115 72 132 79 141 91C130 102 105 108 78 106C58 105 45 98 38 88Z" fill="#4c5940" stroke="#171b11" strokeWidth="4" />
      <path d="M55 86C64 78 79 76 92 80C102 82 107 89 102 95C90 99 70 98 59 94Z" fill="#637252" opacity=".8" />
      <circle cx="142" cy="87" r="15" fill="#8e9b76" stroke="#171b11" strokeWidth="3" />
      <path d="M139 80L145 80M150 83L155 80" stroke="#d9b24c" strokeWidth="2" />
      <path d="M58 93L122 93M68 84L68 100M87 82L87 101M107 84L107 99" stroke="#303a2a" strokeWidth="2" opacity=".8" />
      <path d="M42 99L51 92M131 100L122 92M80 102L73 95" stroke="#8e8c6d" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

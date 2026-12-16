'use client';

/**
 * Векторный маг для тактической сцены.
 * Группы оставлены отдельными, чтобы CSS мог анимировать плащ, руки и посох
 * без покадровых PNG.
 */
export function MageSvg({
  state = 'idle',
}: {
  state?: 'idle' | 'walk' | 'cast';
}) {
  return (
    <svg
      className={`mage-svg is-${state}`}
      viewBox="0 0 180 240"
      role="img"
      aria-label="Маг"
    >
      <ellipse className="mage-shadow" cx="92" cy="226" rx="42" ry="10" />

      <g className="mage-cloak-back">
        <path
          d="M64 85 C47 106 39 153 46 194 C55 211 80 218 94 214 C111 218 132 208 138 191 C142 151 133 108 116 84 Z"
          fill="#2d1c4c"
          stroke="#160d28"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </g>

      <g className="mage-body">
        <path
          d="M67 91 C56 111 51 148 55 185 C58 203 76 213 92 212 C109 213 126 203 129 185 C132 148 127 111 116 91 Z"
          fill="#4a2d76"
          stroke="#1c102f"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M72 102 C69 135 70 167 77 195 L92 204 L107 195 C113 164 113 132 109 102 Z"
          fill="#5e3a91"
          opacity=".72"
        />
        <path
          d="M67 101 C61 113 58 127 58 141 L66 137 C67 125 70 114 76 106 Z"
          fill="#6f4aa4"
          opacity=".8"
        />
        <path
          d="M111 102 C118 114 122 129 122 144 L114 138 C112 126 109 115 104 106 Z"
          fill="#6f4aa4"
          opacity=".65"
        />
        <path
          d="M57 188 C65 196 78 202 92 203 C106 202 119 196 127 188 L130 207 C116 216 68 216 54 207 Z"
          fill="#3b235f"
          stroke="#1c102f"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </g>

      <g className="mage-leg-left">
        <path d="M71 207L68 224L79 224L81 209Z" fill="#2a1843" stroke="#1c102f" strokeWidth="2" />
      </g>
      <g className="mage-leg-right">
        <path d="M103 207L106 224L117 224L113 209Z" fill="#2a1843" stroke="#1c102f" strokeWidth="2" />
      </g>

      <g className="mage-arm-left">
        <path
          d="M70 105 C60 122 55 145 59 163 L69 160 C68 146 72 130 79 116 Z"
          fill="#543483"
          stroke="#1c102f"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <circle cx="64" cy="164" r="6" fill="#c9a07a" stroke="#1c102f" strokeWidth="3" />
      </g>

      <g className="mage-arm-right">
        <path
          d="M111 105 C121 118 128 140 126 158 L116 156 C115 141 110 126 103 115 Z"
          fill="#543483"
          stroke="#1c102f"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <circle cx="120" cy="159" r="6" fill="#c9a07a" stroke="#1c102f" strokeWidth="3" />
      </g>

      <g className="mage-staff">
        <path d="M123 62 L116 214" stroke="#4a2c17" strokeWidth="7" strokeLinecap="round" />
        <path d="M123 62 L116 214" stroke="#9a6a36" strokeWidth="2.5" strokeLinecap="round" opacity=".75" />
        <path d="M116 59 C104 51 100 38 108 29 C115 21 128 24 132 34 C136 44 129 55 116 59 Z" fill="#d5a348" stroke="#5a3413" strokeWidth="3" />
        <path d="M116 59 C110 49 112 39 121 35 C127 33 132 39 130 46 C128 53 122 58 116 59 Z" fill="#ffe0a0" opacity=".75" />
      </g>

      <g className="mage-head">
        <path d="M79 72 C79 61 85 55 93 55 C102 55 108 62 107 73 L105 87 C101 94 86 94 81 87 Z" fill="#c9a07a" stroke="#1c102f" strokeWidth="3.5" />
        <path d="M83 55 C85 44 93 39 102 41 C111 43 116 52 112 62 C105 59 98 59 93 61 C89 59 86 57 83 55 Z" fill="#4a2d76" stroke="#1c102f" strokeWidth="3.5" />
        <path d="M76 60 C72 55 76 45 86 41 L99 38 C112 38 120 47 118 58 C109 62 92 64 76 60 Z" fill="#3b235f" stroke="#1c102f" strokeWidth="3.5" />
        <path d="M84 72 L84 70 M101 70 L101 72" stroke="#1c102f" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="85" cy="74" r="1.7" fill="#1c102f" />
        <circle cx="101" cy="74" r="1.7" fill="#1c102f" />
        <path d="M84 82 C87 90 96 92 102 84 C101 96 89 102 84 82 Z" fill="#d5cec2" stroke="#3a3530" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M87 84 C91 88 95 90 99 87" stroke="#f0ece5" strokeWidth="1.5" opacity=".8" />
      </g>

      <g className="mage-cast-glow" aria-hidden="true">
        <circle cx="116" cy="36" r="14" />
        <circle cx="116" cy="36" r="24" opacity=".35" />
      </g>
    </svg>
  );
}

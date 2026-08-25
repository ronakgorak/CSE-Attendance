// src/components/RollCallIllustration.jsx
// An original flat-style illustration: a figure standing on a stack of
// books, marking a giant checklist with a pencil, cap floating alongside.
// Not a copy of any reference image — same friendly spirit, drawn fresh.
export default function RollCallIllustration({ width = 340 }) {
  return (
    <svg
      width={width}
      viewBox="0 0 340 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* ground shadow */}
      <ellipse cx="150" cy="272" rx="120" ry="10" fill="#DCD5C2" />

      {/* book stack */}
      <rect x="60" y="230" width="200" height="26" rx="4" fill="#3E7057" />
      <rect x="75" y="204" width="170" height="26" rx="4" fill="#EDE6D4" stroke="#C9B98F" strokeWidth="2" />
      <rect x="90" y="178" width="140" height="26" rx="4" fill="#3E7057" />

      {/* checklist card the pencil is "marking" */}
      <g transform="translate(150 40)">
        <rect x="0" y="0" width="150" height="120" rx="10" fill="#FFFFFF" stroke="#DCD5C2" strokeWidth="2" />
        <rect x="18" y="20" width="18" height="18" rx="4" fill="#3E7057" />
        <path d="M22 29 L27 34 L34 24" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="46" y="24" width="86" height="10" rx="4" fill="#E4DCC5" />

        <rect x="18" y="52" width="18" height="18" rx="4" fill="#3E7057" />
        <path d="M22 61 L27 66 L34 56" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="46" y="56" width="70" height="10" rx="4" fill="#E4DCC5" />

        <rect x="18" y="84" width="18" height="18" rx="4" fill="none" stroke="#C9B98F" strokeWidth="2.4" />
        <rect x="46" y="88" width="60" height="10" rx="4" fill="#E4DCC5" />
      </g>

      {/* figure */}
      <g transform="translate(58 96)">
        {/* legs */}
        <rect x="18" y="86" width="14" height="52" rx="6" fill="#2B2A28" />
        <rect x="40" y="86" width="14" height="52" rx="6" fill="#2B2A28" />
        {/* torso */}
        <rect x="10" y="30" width="52" height="62" rx="18" fill="#F2E9D8" />
        {/* arm reaching up holding pencil */}
        <rect x="52" y="10" width="12" height="58" rx="6" fill="#F2E9D8" transform="rotate(18 58 10)" />
        {/* head */}
        <circle cx="36" cy="14" r="16" fill="#F2C79E" />
        <path d="M20 10 a16 16 0 0 1 32 0 q-16 -10 -32 0 z" fill="#2B2A28" />
      </g>

      {/* giant pencil */}
      <g transform="translate(150 20) rotate(28)">
        <rect x="0" y="0" width="14" height="90" rx="3" fill="#3E7057" />
        <polygon points="0,90 14,90 7,106" fill="#C9B98F" />
        <rect x="0" y="-10" width="14" height="12" rx="2" fill="#8C1D2B" />
      </g>

      {/* graduation cap, floating */}
      <g transform="translate(214 26)">
        <polygon points="0,10 34,0 68,10 34,20" fill="#2B2A28" />
        <rect x="30" y="10" width="8" height="16" fill="#2B2A28" />
        <circle cx="34" cy="30" r="4" fill="#D4AF37" />
      </g>
    </svg>
  );
}

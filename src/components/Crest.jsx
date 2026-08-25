// src/components/Crest.jsx
// A small shield/seal motif used across the app wherever something gets
// officially "stamped" — posting attendance, confirming a PIN, branding
// the login screen. Keep it to one accent color via `color` prop so it
// reads as gold on dark surfaces or dark-on-gold when inverted.
export default function Crest({ size = 40, color = "var(--forest)", style }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 54"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={style}
    >
      <path
        d="M24 2 L44 9 V25 C44 38 36 47 24 52 C12 47 4 38 4 25 V9 Z"
        stroke={color}
        strokeWidth="2.5"
        fill="none"
      />
      <path
        d="M24 8 L38 13 V25 C38 35 32 42 24 46 C16 42 10 35 10 25 V13 Z"
        stroke={color}
        strokeWidth="1"
        fill="none"
        opacity="0.55"
      />
      <path
        d="M16 25 L21.5 30.5 L33 18"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

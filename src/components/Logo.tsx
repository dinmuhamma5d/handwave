export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="logo">
      <defs>
        <linearGradient id="hw-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e0f2ff" />
          <stop offset="0.55" stopColor="#8ec5ff" />
          <stop offset="1" stopColor="#b9a4ff" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="none" stroke="url(#hw-logo)" strokeOpacity="0.35" strokeWidth="1.5" />
      <path
        d="M10 26c3-7 6-7 8 0s5 7 7 0 5-7 7 0 5 7 6 2"
        fill="none"
        stroke="url(#hw-logo)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

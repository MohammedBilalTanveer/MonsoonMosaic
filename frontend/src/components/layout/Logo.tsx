/** MonsoonMosaic mark: a droplet made of mosaic tiles (independent reports) joined into one signal. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <defs>
        <linearGradient id="mm-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#0376b0" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill="#0a2536" stroke="#23364d" />
      <path d="M16 5 C 16 5, 8 14.5, 8 19.5 A 8 8 0 0 0 24 19.5 C 24 14.5, 16 5, 16 5 Z" fill="url(#mm-logo)" />
      <path d="M12 18 L16 13.5 L20 18 L16 22.5 Z" fill="#0a2536" opacity="0.55" />
      <circle cx="12" cy="18" r="1.4" fill="#e6edf5" />
      <circle cx="20" cy="18" r="1.4" fill="#e6edf5" />
      <circle cx="16" cy="22.5" r="1.4" fill="#fcd369" />
    </svg>
  );
}

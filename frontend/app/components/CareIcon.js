const paths = {
  id: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="3" />
      <circle cx="8" cy="11" r="2" />
      <path d="M5 16c.5-2.8 5.5-2.8 6 0m3-6h4m-4 4h4" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1" />
    </>
  ),
  map: (
    <>
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15" />
    </>
  ),
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  call: (
    <path d="m7 3 3 5-2.3 2a14 14 0 0 0 6.3 6.3l2-2.3 5 3c-.7 3-2 4.3-4.5 3.7C10 19.2 4.8 14 3.3 7.5 2.7 5 4 3.7 7 3Z" />
  ),
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  northeast: <path d="M6 18 18 6M7 6h11v11" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3" />
    </>
  ),
  home: (
    <>
      <path d="m3 10 9-7 9 7v10H3Z" />
      <path d="M9 20v-7h6v7" />
    </>
  ),
  pulse: <path d="M2 12h5l3-7 4 14 3-7h5" />,
  notes: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6m-6 4h6m-6 4h4" />
    </>
  ),
  guide: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 2m0 3h.01" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
    </>
  ),
  theme: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" />
    </>
  ),
  exit: (
    <>
      <path d="M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  back: <path d="M20 12H5m6-6-6 6 6 6" />,
  shield: <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6Z" />,
  spark: <path d="M12 3v5m0 8v5M3 12h5m8 0h5M6 6l3 3m6 6 3 3M6 18l3-3m6-6 3-3" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16Zm10-14 4 4" />,
  trash: <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  pause: <path d="M8 5v14m8-14v14" />,
  play: <path d="m8 5 11 7-11 7Z" />,
};
export function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <svg width="34" height="34" aria-hidden="true" viewBox="0 0 40 40">
        <defs><linearGradient id="ayu-g" x1="0" y1="0" x2="40" y2="40"><stop offset="0" stopColor="#e11d48" /><stop offset="1" stopColor="#881337" /></linearGradient></defs>
        <rect width="40" height="40" rx="12" fill="url(#ayu-g)" />
        <g fill="none" stroke="#fff1f2" strokeWidth="2.1">
          <ellipse
            cx="20"
            cy="20"
            rx="7"
            ry="14"
            transform="rotate(44 20 20)"
          />
          <ellipse
            cx="20"
            cy="20"
            rx="7"
            ry="14"
            transform="rotate(-44 20 20)"
          />
        </g>
        <circle cx="20" cy="20" r="2.45" fill="#f6d3c2" />
      </svg>
      AyuSphere
    </span>
  );
}

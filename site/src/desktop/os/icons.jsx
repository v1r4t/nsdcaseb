const shapes = {
  computer: (
    <>
      <rect x="3" y="4" width="26" height="20" fill="#808080" />
      <rect x="4" y="5" width="24" height="18" fill="#d6cfbd" />
      <rect x="6" y="7" width="20" height="13" fill="#2b6ca3" />
      <rect x="7" y="8" width="18" height="10" fill="#6aa9d8" />
      <rect x="8" y="9" width="16" height="7" fill="#b9dcf3" />
      <rect x="7" y="8" width="18" height="1" fill="#ffffff" opacity="0.5" />
      <rect x="13" y="24" width="6" height="3" fill="#b8b0a0" />
      <rect x="9" y="27" width="14" height="2" fill="#c0c0c0" />
      <rect x="9" y="27" width="14" height="1" fill="#ffffff" />
      <rect x="24" y="22" width="2" height="2" fill="#33cc33" />
    </>
  ),
  folder: (
    <>
      <rect x="3" y="7" width="13" height="4" fill="#c9a227" />
      <rect x="3" y="9" width="26" height="19" fill="#ffd75e" />
      <rect x="3" y="9" width="26" height="2" fill="#ffe89a" />
      <rect x="3" y="26" width="26" height="2" fill="#c9a227" />
      <rect x="4" y="11" width="24" height="14" fill="#ffdf76" />
      <rect x="4" y="24" width="24" height="1" fill="#e6b83f" />
    </>
  ),
  text: (
    <>
      <rect x="7" y="3" width="18" height="26" fill="#ffffff" />
      <rect x="7" y="3" width="18" height="1" fill="#808080" />
      <rect x="7" y="3" width="1" height="26" fill="#808080" />
      <rect x="24" y="3" width="1" height="26" fill="#000000" />
      <rect x="7" y="28" width="18" height="1" fill="#000000" />
      <path d="M20 3h5v5h-5z" fill="#c0c0c0" />
      <path d="M20 3v5h5" fill="none" stroke="#808080" strokeWidth="1" />
      <rect x="10" y="10" width="12" height="1" fill="#808080" />
      <rect x="10" y="13" width="12" height="1" fill="#808080" />
      <rect x="10" y="16" width="12" height="1" fill="#808080" />
      <rect x="10" y="19" width="8" height="1" fill="#808080" />
    </>
  ),
  notepad: (
    <>
      <rect x="5" y="4" width="22" height="24" fill="#ffffff" />
      <rect x="5" y="4" width="22" height="4" fill="#000080" />
      <rect x="5" y="4" width="22" height="1" fill="#4d4dbf" />
      <rect x="5" y="27" width="22" height="1" fill="#000000" />
      <rect x="5" y="4" width="1" height="24" fill="#808080" />
      <rect x="26" y="4" width="1" height="24" fill="#808080" />
      <g fill="#a8a8a8">
        <rect x="9" y="6" width="3" height="1" />
        <rect x="14" y="6" width="3" height="1" />
        <rect x="19" y="6" width="3" height="1" />
      </g>
      <g fill="#808080">
        <rect x="9" y="12" width="14" height="1" />
        <rect x="9" y="15" width="14" height="1" />
        <rect x="9" y="18" width="14" height="1" />
        <rect x="9" y="21" width="10" height="1" />
      </g>
    </>
  ),
  image: (
    <>
      <rect x="3" y="6" width="26" height="21" fill="#808080" />
      <rect x="4" y="7" width="24" height="19" fill="#dfdfdf" />
      <rect x="6" y="9" width="20" height="15" fill="#6aa9d8" />
      <rect x="7" y="10" width="18" height="9" fill="#b9dcf3" />
      <rect x="21" y="11" width="4" height="4" fill="#ffe066" />
      <path d="M6 24l6-6 4 3 3-4 7 7z" fill="#5f9c45" />
      <path d="M6 24l6-6 4 3 3-4 7 7z" fill="none" stroke="#3f6f3a" strokeWidth="1" />
      <rect x="4" y="7" width="24" height="1" fill="#ffffff" />
    </>
  ),
  chart: (
    <>
      <rect x="6" y="3" width="20" height="26" fill="#ffffff" />
      <rect x="6" y="3" width="20" height="1" fill="#808080" />
      <rect x="6" y="3" width="1" height="26" fill="#808080" />
      <rect x="25" y="3" width="1" height="26" fill="#000000" />
      <rect x="6" y="28" width="20" height="1" fill="#000000" />
      <rect x="9" y="8" width="14" height="1" fill="#000080" />
      <rect x="9" y="11" width="9" height="1" fill="#808080" />
      <rect x="10" y="19" width="3" height="7" fill="#005eb8" />
      <rect x="15" y="15" width="3" height="11" fill="#4cd964" />
      <rect x="20" y="21" width="3" height="5" fill="#ff6b5e" />
      <rect x="9" y="26" width="14" height="1" fill="#808080" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="8" width="26" height="18" fill="#ffffff" />
      <rect x="3" y="8" width="26" height="1" fill="#000000" />
      <rect x="3" y="25" width="26" height="1" fill="#000000" />
      <rect x="3" y="8" width="1" height="18" fill="#000000" />
      <rect x="28" y="8" width="1" height="18" fill="#000000" />
      <path d="M4 9l12 8 12-8" fill="none" stroke="#000080" strokeWidth="2" />
      <rect x="22" y="10" width="5" height="5" fill="#d00000" />
      <rect x="23" y="11" width="3" height="3" fill="#ff8a80" />
    </>
  ),
  bin: (
    <>
      <rect x="7" y="6" width="18" height="3" fill="#808080" />
      <rect x="8" y="5" width="16" height="2" fill="#c0c0c0" />
      <path d="M8 9h16l-2 19H10z" fill="#c0c0c0" />
      <path d="M8 9h16l-2 19H10z" fill="none" stroke="#000000" strokeWidth="1" />
      <g fill="#808080">
        <rect x="12" y="12" width="1" height="13" />
        <rect x="16" y="12" width="1" height="13" />
        <rect x="20" y="12" width="1" height="13" />
      </g>
      <rect x="10" y="8" width="12" height="1" fill="#ffffff" />
      <path d="M14 9h4l1 3h-4z" fill="#005eb8" />
    </>
  ),
  control: (
    <>
      <rect x="3" y="5" width="26" height="22" fill="#c0c0c0" />
      <rect x="3" y="5" width="26" height="1" fill="#ffffff" />
      <rect x="3" y="5" width="1" height="22" fill="#ffffff" />
      <rect x="28" y="5" width="1" height="22" fill="#000000" />
      <rect x="3" y="26" width="26" height="1" fill="#000000" />
      <rect x="5" y="7" width="22" height="4" fill="#000080" />
      <rect x="6" y="14" width="20" height="2" fill="#808080" />
      <rect x="10" y="12" width="3" height="6" fill="#c0c0c0" />
      <rect x="6" y="19" width="20" height="2" fill="#808080" />
      <rect x="19" y="17" width="3" height="6" fill="#c0c0c0" />
      <rect x="14" y="22" width="8" height="2" fill="#005eb8" />
    </>
  ),
  error: (
    <>
      <circle cx="16" cy="16" r="12" fill="#d00000" />
      <circle cx="16" cy="16" r="11" fill="none" stroke="#ff8a80" strokeWidth="1" />
      <path d="M10 10l12 12M22 10L10 22" stroke="#ffffff" strokeWidth="4" strokeLinecap="square" />
    </>
  ),
  help: (
    <>
      <rect x="5" y="4" width="22" height="24" fill="#000080" />
      <rect x="5" y="4" width="22" height="1" fill="#4d4dbf" />
      <rect x="8" y="6" width="16" height="20" fill="#ffffff" />
      <rect x="8" y="6" width="16" height="1" fill="#808080" />
      <rect x="12" y="24" width="12" height="2" fill="#dfdfdf" />
      <text x="16" y="21" textAnchor="middle" fontFamily="Tahoma, sans-serif" fontSize="15" fontWeight="700" fill="#000080">
        ?
      </text>
    </>
  ),
  user: (
    <>
      <circle cx="16" cy="11" r="6" fill="#ffd75e" />
      <circle cx="16" cy="11" r="6" fill="none" stroke="#808080" strokeWidth="1" />
      <path d="M6 28c1-6 5-9 10-9s9 3 10 9z" fill="#005eb8" />
      <path d="M6 28c1-6 5-9 10-9s9 3 10 9z" fill="none" stroke="#000080" strokeWidth="1" />
      <rect x="12" y="9" width="1" height="2" fill="#000000" />
      <rect x="19" y="9" width="1" height="2" fill="#000000" />
      <rect x="14" y="14" width="4" height="1" fill="#a05a00" />
    </>
  ),
  ie: (
    <>
      <circle cx="16" cy="16" r="11" fill="#1e90ff" />
      <circle cx="16" cy="16" r="10" fill="none" stroke="#ffffff" strokeWidth="1" />
      <path d="M5 16h22M16 5v22" stroke="#ffffff" strokeWidth="1" opacity="0.8" />
      <ellipse cx="16" cy="16" rx="10" ry="4.5" fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.8" />
      <ellipse cx="16" cy="16" rx="12" ry="5" fill="none" stroke="#e0a800" strokeWidth="2" transform="rotate(-24 16 16)" />
      <path d="M9 9c4-3 10-3 14 0" fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.7" />
    </>
  ),
  floppy: (
    <>
      <rect x="4" y="4" width="24" height="24" fill="#404040" />
      <rect x="4" y="4" width="24" height="1" fill="#808080" />
      <rect x="9" y="4" width="14" height="9" fill="#c0c0c0" />
      <rect x="12" y="5" width="8" height="6" fill="#404040" />
      <rect x="7" y="16" width="18" height="10" fill="#ffffff" />
      <rect x="9" y="18" width="14" height="1" fill="#808080" />
      <rect x="9" y="21" width="14" height="1" fill="#808080" />
      <rect x="9" y="24" width="9" height="1" fill="#808080" />
      <rect x="7" y="16" width="18" height="1" fill="#000000" />
    </>
  ),
  drive: (
    <>
      <rect x="3" y="10" width="26" height="13" fill="#808080" />
      <rect x="4" y="11" width="24" height="11" fill="#c0c0c0" />
      <rect x="4" y="11" width="24" height="1" fill="#ffffff" />
      <rect x="5" y="14" width="18" height="2" fill="#404040" />
      <rect x="5" y="18" width="10" height="1" fill="#808080" />
      <rect x="23" y="18" width="2" height="2" fill="#33cc33" />
      <rect x="3" y="10" width="26" height="1" fill="#ffffff" />
    </>
  ),
  speaker: (
    <>
      <rect x="4" y="13" width="5" height="7" fill="#808080" />
      <path d="M9 13l7-5v17l-7-5z" fill="#c0c0c0" />
      <path d="M9 13l7-5v17l-7-5z" fill="none" stroke="#000000" strokeWidth="1" />
      <path d="M19 11c2 2 2 8 0 10" fill="none" stroke="#000000" strokeWidth="1.5" />
      <path d="M22 8c4 4 4 12 0 16" fill="none" stroke="#000000" strokeWidth="1.5" />
    </>
  ),
  back: (
    <>
      <path d="M4 16l10-8v5h14v6H14v5z" fill="#0a8a0a" />
      <path d="M4 16l10-8v5h14v6H14v5z" fill="none" stroke="#054d05" strokeWidth="1" />
    </>
  ),
  forward: (
    <>
      <path d="M28 16L18 8v5H4v6h14v5z" fill="#0a8a0a" />
      <path d="M28 16L18 8v5H4v6h14v5z" fill="none" stroke="#054d05" strokeWidth="1" />
    </>
  ),
  up: (
    <>
      <rect x="4" y="9" width="24" height="18" fill="#ffd75e" />
      <path d="M4 9h9l2-3h13v3z" fill="#c9a227" />
      <path d="M16 25V14M11 19l5-5 5 5" fill="none" stroke="#0a8a0a" strokeWidth="3" />
    </>
  ),
  home: (
    <>
      <path d="M3 16L16 4l13 12v2H3z" fill="#005eb8" />
      <path d="M6 17h20v11H6z" fill="#ffd75e" />
      <path d="M13 21h6v7h-6z" fill="#805000" />
      <path d="M3 16L16 4l13 12" fill="none" stroke="#000000" strokeWidth="2" />
    </>
  ),
  search: (
    <>
      <circle cx="14" cy="13" r="8" fill="#6aa9d8" stroke="#000080" strokeWidth="2" />
      <circle cx="14" cy="13" r="5" fill="#b9dcf3" />
      <rect x="20" y="19" width="9" height="4" fill="#000080" transform="rotate(45 20 19)" />
      <rect x="11" y="10" width="4" height="2" fill="#ffffff" opacity="0.8" />
    </>
  ),
  start: (
    <>
      <path d="M3 7l12-2v10H3z" fill="#ff3b30" />
      <path d="M17 4l12-2v13H17z" fill="#4cd964" />
      <path d="M3 17h12v10L3 25z" fill="#007aff" />
      <path d="M17 16h12v14l-12-2z" fill="#ffcc00" />
      <path d="M3 7l12-2M17 4l12-2M3 17h12M17 16h12" stroke="#000000" strokeWidth="1" opacity="0.35" />
    </>
  ),
}

export const iconNames = Object.keys(shapes)

export function Icon({ name, size = 32, className = '' }) {
  return (
    <svg
      className={`icon98 ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {shapes[name] ?? shapes.folder}
    </svg>
  )
}

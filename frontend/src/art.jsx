// Inline SVG illustrations (no external images needed)
const Star = ({ x, y, s = 1, c = '#fff' }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-9 2.5-2.5 9 0 2.5 2.5 0 9-2.5 2.5-9 0-2.5-2.5Z" fill={c} />
export const HeroArt = ({ className = '' }) => (
  <svg viewBox="0 0 320 260" fill="none" className={className} aria-hidden="true">
    <circle cx="160" cy="135" r="112" fill="#fff" fillOpacity=".12" />
    <rect x="62" y="190" width="170" height="28" rx="7" fill="#F59E0B" />
    <rect x="76" y="162" width="146" height="28" rx="7" fill="#14B8A6" />
    <rect x="58" y="134" width="156" height="28" rx="7" fill="#fff" />
    <rect x="74" y="144" width="64" height="6" rx="3" fill="#99F6E4" /><rect x="90" y="172" width="50" height="6" rx="3" fill="#CCFBF1" /><rect x="78" y="200" width="70" height="6" rx="3" fill="#FDE68A" />
    <path d="M142 70 L222 100 L142 130 L62 100Z" fill="#134E4A" />
    <path d="M102 112v26q40 24 80 0v-26L142 128Z" fill="#0F766E" />
    <path d="M222 100v34" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" /><circle cx="222" cy="140" r="6" fill="#F59E0B" />
    <circle cx="270" cy="120" r="20" fill="#FDE68A" /><rect x="262" y="138" width="16" height="9" rx="3" fill="#fff" />
    <path d="M270 86v-8M298 98l6-5M302 124h8M240 98l-6-5" stroke="#FDE68A" strokeWidth="3" strokeLinecap="round" />
    <Star x={50} y={60} s={1.3} c="#FDE68A" /><Star x={285} y={200} s={1} /><Star x={30} y={170} s={.8} /><Star x={200} y={40} s={.9} c="#99F6E4" />
  </svg>)
export const EmptyArt = ({ className = '' }) => (
  <svg viewBox="0 0 140 110" fill="none" className={className} aria-hidden="true">
    <ellipse cx="70" cy="98" rx="46" ry="7" fill="#CCFBF1" />
    <rect x="30" y="52" width="80" height="40" rx="8" fill="#14B8A6" /><rect x="40" y="38" width="80" height="40" rx="8" fill="#99F6E4" />
    <rect x="52" y="52" width="40" height="6" rx="3" fill="#fff" /><rect x="52" y="64" width="26" height="6" rx="3" fill="#fff" fillOpacity=".7" />
    <Star x={112} y={26} s={1.2} c="#F59E0B" /><Star x={22} y={34} s={.9} c="#14B8A6" /><Star x={100} y={14} s={.6} c="#FCD34D" />
  </svg>)
// Minimal decorative overlay for teal surfaces: faint dot grid + thin corner rings

export const DiamondPattern = () => (
  <svg className="pointer-events-none absolute inset-0 z-0 h-full w-full" aria-hidden="true">
    <defs><pattern id="dia-pat" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M18 3 33 18 18 33 3 18Z" fill="none" stroke="#CCFBF1" strokeOpacity=".22" /></pattern></defs>
    <rect x="45%" y="0" width="55%" height="100%" fill="url(#dia-pat)" />
    <svg x="82%" y="14%" overflow="visible"><path d="M0-18 18 0 0 18-18 0Z" fill="#CCFBF1" fillOpacity=".25" /></svg>
    <svg x="93%" y="66%" overflow="visible"><path d="M0-12 12 0 0 12-12 0Z" fill="#FCD34D" fillOpacity=".7" /></svg>
    <svg x="64%" y="80%" overflow="visible"><path d="M0-8 8 0 0 8-8 0Z" fill="#CCFBF1" fillOpacity=".3" /></svg>
  </svg>)
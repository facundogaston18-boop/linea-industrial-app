/** Monograma LI con perfiles de hierro (ángulo + doble T), versión para fondo negro. */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-5 -5 110 110" role="img" aria-label="Línea Industrial">
      <g fill="none" strokeWidth={11} strokeLinejoin="miter">
        <polyline points="43.5,92.3 10.2,73 10.2,27 50,4 89.8,27 89.8,57" stroke="#d9d6cf" />
        <polyline points="21,36.5 50,36.5 50,96 89.8,73 89.8,66" stroke="#ef6a1f" />
      </g>
    </svg>
  );
}

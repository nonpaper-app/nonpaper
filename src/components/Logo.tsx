/**
 * The Nonpaper mark: a strip of paper folded twice forms an N.
 * The diagonal is the back of the sheet, seen through. Beside it, «nonpaper» in Fraunces.
 */
export function LogoMark({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="shrink-0">
      <path d="M10 10h12v44H10z" fill="currentColor" />
      <path d="M22 10 54 54H42L10 10z" fill="currentColor" opacity=".45" />
      <path d="M42 10h12v44H42z" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.36em] leading-none ${className}`} aria-label="Nonpaper">
      <LogoMark size={20} />
      <span
        aria-hidden
        style={{ fontFamily: '"Fraunces Variable", serif', fontWeight: 600, fontVariationSettings: '"opsz" 72, "SOFT" 100' }}
        className="tracking-[-0.02em]"
      >
        nonpaper
      </span>
    </span>
  );
}

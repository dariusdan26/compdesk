// The CompDesk mark: a hex outline holding the three-faced cube from the CEM logo.
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <polygon points="12,1.5 21.5,7 21.5,17 12,22.5 2.5,17 2.5,7" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
      <polygon points="7,9.2 12,6.4 17,9.2 12,12" fill="#2366B2" />
      <polygon points="7,9.2 12,12 12,17.8 7,15" fill="#1D569E" />
      <polygon points="12,12 17,9.2 17,15 12,17.8" fill="#11487E" />
    </svg>
  )
}

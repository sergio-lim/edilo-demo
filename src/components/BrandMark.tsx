export function BrandMark({
  tone = 'light',
  size = 36,
}: {
  tone?: 'light' | 'dark'
  size?: number
}) {
  const stroke = tone === 'light' ? '#FFFFFF' : '#0B1F3A'
  const accent = tone === 'light' ? '#7DD3FC' : '#1E4D8C'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill={tone === 'light' ? '#163A6B' : '#E8EEF6'} />
      <path d="M14 30.5 32 16l18 14.5" stroke={stroke} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 29v19h24V29" stroke={stroke} strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M28 48V36h8v12" stroke={accent} strokeWidth="3.2" strokeLinejoin="round" />
    </svg>
  )
}

export function Wordmark({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark tone={tone} />
      <span className={`text-xl font-extrabold tracking-tight ${tone === 'light' ? 'text-white' : 'text-ink'}`}>EDILO</span>
    </span>
  )
}

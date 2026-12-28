export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-semibold tracking-tight">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#6366F1" />
        <path d="M16 9.5 9.5 21.5M16 9.5l6.5 12M9.5 21.5h13" stroke="#fff" strokeOpacity=".6" strokeWidth="1.8" />
        <circle cx="16" cy="9.5" r="3.4" fill="#fff" />
        <circle cx="9.5" cy="21.5" r="2.7" fill="#fff" />
        <circle cx="22.5" cy="21.5" r="2.7" fill="#fff" />
      </svg>
      AgentDash
    </span>
  );
}

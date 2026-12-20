// The clinic's mark: a rounded square in the brand colour with a medical cross cut out.
export function Logo({ className = 'logo' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" className="logo-bg" />
      <path className="logo-cross" d="M13 7.5h6v5.5h5.5v6H19v5.5h-6V19H7.5v-6H13z" />
    </svg>
  )
}

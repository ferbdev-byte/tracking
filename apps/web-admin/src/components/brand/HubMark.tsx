/**
 * The mark of Bảo Long Scrap Hub: one point in the middle and three around it on a ring. It stands for what the system now is, one place
 * that the field app, the accounting, the payroll and the website all connect to, rather than a single app.
 * Drawn with currentColor so it takes the colour of the place it sits in (white on the navy tile, navy on white).
 * The same shape is in public/icons and src/app/icon.svg (made by scripts/generate-hub-brand.cjs).
 */
export default function HubMark({ size = 20, className, title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      fill="currentColor"
      stroke="currentColor"
      strokeLinecap="round"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <circle cx="32" cy="32" r="21" fill="none" strokeWidth="1.6" opacity="0.45" />
      <path d="M32 32 32 11M32 32 50.19 42.5M32 32 13.81 42.5" fill="none" strokeWidth="3.2" />
      <circle cx="32" cy="32" r="7.5" stroke="none" />
      <circle cx="32" cy="11" r="4.6" stroke="none" />
      <circle cx="50.19" cy="42.5" r="4.6" stroke="none" />
      <circle cx="13.81" cy="42.5" r="4.6" stroke="none" />
    </svg>
  );
}

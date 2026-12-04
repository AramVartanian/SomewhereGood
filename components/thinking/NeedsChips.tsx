interface NeedsChipsProps {
  needs: string[];
  className?: string;
}

export function NeedsChips({ needs, className = "" }: NeedsChipsProps) {
  if (needs.length === 0) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label="What we understood">
      {needs.map((need, i) => (
        <li
          key={`${need}-${i}`}
          className="pill pill-sm bg-red-soft text-xs font-medium text-red animate-pop"
          style={{ animationDelay: `${i * 90}ms` }}
        >
          <span>{need}</span>
        </li>
      ))}
    </ul>
  );
}

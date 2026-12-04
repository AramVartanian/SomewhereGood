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
          className="pill pill-tag animate-pop"
          style={{ animationDelay: `${i * 90}ms` }}
        >
          <span>{need}</span>
        </li>
      ))}
    </ul>
  );
}

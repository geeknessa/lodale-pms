export function Card({ children, className = "", padding = "p-5", ...props }) {
  return (
    <div
      className={`rounded-[24px] bg-[var(--lodale-surface)] border border-[var(--lodale-border)] shadow-[var(--shadow-sm)] text-[var(--lodale-ink)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = "" }) {
  return <div className={`flex items-start justify-between gap-3 mb-4 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = "" }) {
  return <h3 className={`font-display text-lg font-bold text-[var(--lodale-ink)] ${className}`}>{children}</h3>;
}

export function CardContent({ children, className = "" }) {
  return <div className={className}>{children}</div>;
}

export default Card;


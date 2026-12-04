const tones: Record<string, string> = {
  active: 'bg-primary/10 text-primary',
  paused: 'bg-muted text-foreground',
  ended: 'bg-destructive/10 text-destructive',
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tones[status] ?? 'bg-muted text-foreground'}`}
    >
      {label}
    </span>
  );
}

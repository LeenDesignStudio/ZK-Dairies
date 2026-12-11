export function Mark({ light = false }: { light?: boolean }) {
  return (
    <span className={`flex size-8 items-center justify-center rounded-lg ${light ? 'bg-white/10' : 'bg-[#00803A]'}`}>
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <path d="M3 19 L12 4 L21 19" fill="none" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M8 19 L12 11 L16 19" fill="none" stroke="white" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

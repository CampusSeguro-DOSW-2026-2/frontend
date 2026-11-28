/** Medalla sencilla del cierre de la ruta de aprendizaje, con los colores del módulo. Decorativa. */
export function Medalla({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path d="M30 6h14l8 26H38z" fill="var(--dark)" />
      <path d="M66 6H52l-8 26h14z" fill="var(--red)" />
      <circle cx="48" cy="58" r="30" fill="var(--amber)" />
      <circle cx="48" cy="58" r="23" fill="var(--pale)" stroke="var(--amber)" strokeWidth="3" />
      <path d="M48 42l4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5L48 66.1l-9.4 5 1.8-10.5-7.7-7.5 10.6-1.5z" fill="var(--red)" />
    </svg>
  );
}

/**
 * Indicador de carga animado compartido (regla de UI: toda pantalla entra de inmediato y muestra un
 * indicador animado mientras carga; nunca una pantalla inmóvil esperando sus datos). Anillo giratorio
 * con el azul corporativo + texto. Se usa dentro del contenedor que espera los datos.
 */
export function Cargando({
  texto = 'Cargando…',
  className = '',
}: {
  texto?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-2 py-10 text-sm text-gray-400 ${className}`}
    >
      <svg className="h-6 w-6 animate-spin text-[#1f2a4d]" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
        <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span>{texto}</span>
    </div>
  );
}

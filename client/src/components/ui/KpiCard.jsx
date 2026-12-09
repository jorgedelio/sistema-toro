import { useConteo } from '../../hooks/useConteo';
import { colorSemantico } from '../../utils/tonos';

// Cifra con count-up: el número visible se anima (aria-hidden) y el lector de
// pantalla recibe el valor final una sola vez.
export function Conteo({ valor, formato = (v) => String(Math.round(v)) }) {
  const actual = useConteo(valor);
  return (
    <>
      <span aria-hidden="true">{formato(actual)}</span>
      <span className="sr-only">{formato(Number(valor) || 0)}</span>
    </>
  );
}

// Tarjeta de métrica (Toro Glass, como .gd-metric).
// - `valor`: texto ya formateado. Si se pasa `conteo={{ valor, formato }}`, se anima.
// - `Icono`: ícono lucide opcional (esquina superior derecha).
// - `tono`: 'vino' | 'naranja' → variante destacada sólida (texto crema).
// - `destacado`: borde de acento sin cambiar el fondo (conserva el color semáforo).
// - `color`: color del valor; los hex semáforo heredados se traducen al token
//   semántico (success/warning/danger/info) para que pasen AA sobre el vidrio.
// - `progreso`: 0–100, barra inferior.
export default function KpiCard({ titulo, valor, sub, destacado, color, progreso, grande, Icono, tono, conteo, className = '', style }) {
  const colorValor = tono ? undefined : colorSemantico(color);
  return (
    <article
      className={`tarjeta tg-metrica ${className}`}
      data-tono={tono}
      data-destacado={destacado ? '' : undefined}
      style={style}
    >
      <div className="tg-metrica-cabeza">
        <span>{titulo}</span>
        {Icono && <span className="tg-metrica-icono" aria-hidden="true"><Icono /></span>}
      </div>
      <div>
        <strong className={`tg-metrica-valor ${grande ? '!text-[2rem]' : ''}`} style={colorValor ? { color: colorValor } : undefined}>
          {conteo ? <Conteo valor={conteo.valor} formato={conteo.formato} /> : valor}
        </strong>
        {progreso != null && (
          <span className="tg-pista mt-2.5" aria-hidden="true">
            <i className="tg-crece-x" style={{ width: `${Math.max(0, Math.min(100, progreso))}%`, background: colorValor || 'var(--tg-accent)' }} />
          </span>
        )}
        {sub && <div className="tg-metrica-pie mt-1">{sub}</div>}
      </div>
    </article>
  );
}

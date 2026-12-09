import { useEffect, useRef, useState } from 'react';

const sinMovimiento = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Count-up con requestAnimationFrame (sin GSAP): anima de 0 (o del valor anterior)
// al objetivo con ease-out. Con reduced-motion devuelve el objetivo directo.
// Devuelve el número intermedio; el formato lo pone quien lo muestra.
export function useConteo(objetivo, duracion = 800) {
  const fin = Number.isFinite(Number(objetivo)) ? Number(objetivo) : 0;
  const [valor, setValor] = useState(() => (sinMovimiento() ? fin : 0));
  const desde = useRef(valor);

  useEffect(() => {
    if (sinMovimiento()) { setValor(fin); desde.current = fin; return undefined; }
    const inicio = performance.now();
    const origen = desde.current;
    let id;
    const paso = (t) => {
      const p = Math.min(1, (t - inicio) / duracion);
      const e = 1 - (1 - p) ** 3; // ease-out cúbico
      const v = origen + (fin - origen) * e;
      desde.current = v;
      setValor(v);
      if (p < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [fin, duracion]);

  return valor;
}

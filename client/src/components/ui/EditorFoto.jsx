import { useEffect, useRef, useState } from 'react';
import { Modal } from './Basicos';

const VISTA = 256; // tamaño del recuadro de recorte en pantalla
const SALIDA = 256; // tamaño final de la imagen (px)

// Editor de recorte cuadrado (1:1): zoom con slider + arrastre para reposicionar.
// Al confirmar, renderiza el área visible a un canvas SALIDA×SALIDA y devuelve un Blob JPG.
export default function EditorFoto({ archivo, onCancelar, onConfirmar, subiendo }) {
  const [url, setUrl] = useState(null);
  const [nat, setNat] = useState(null); // { w, h }
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const arrastre = useRef(null);

  useEffect(() => {
    if (!archivo) return undefined;
    const u = URL.createObjectURL(archivo);
    setUrl(u);
    const img = new Image();
    img.onload = () => {
      setNat({ w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = u;
    return () => URL.revokeObjectURL(u);
  }, [archivo]);

  if (!archivo) return null;

  // baseScale: la imagen cubre el recuadro a zoom=1
  const baseScale = nat ? VISTA / Math.min(nat.w, nat.h) : 1;
  const escala = baseScale * zoom;
  const dw = nat ? nat.w * escala : VISTA;
  const dh = nat ? nat.h * escala : VISTA;

  // Mantener la imagen siempre cubriendo el recuadro
  const limitar = (o) => ({
    x: Math.min(0, Math.max(VISTA - dw, o.x)),
    y: Math.min(0, Math.max(VISTA - dh, o.y)),
  });

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    arrastre.current = { px: e.clientX, py: e.clientY, ...offset };
  };
  const onPointerMove = (e) => {
    if (!arrastre.current) return;
    const dx = e.clientX - arrastre.current.px;
    const dy = e.clientY - arrastre.current.py;
    setOffset(limitar({ x: arrastre.current.x + dx, y: arrastre.current.y + dy }));
  };
  const onPointerUp = () => { arrastre.current = null; };

  const cambiarZoom = (z) => {
    const nuevo = Number(z);
    // Reescalar el offset respecto al centro para un zoom estable
    const ratio = (baseScale * nuevo) / escala;
    const cx = VISTA / 2;
    const nx = cx - (cx - offset.x) * ratio;
    const ny = cx - (cx - offset.y) * ratio;
    setZoom(nuevo);
    // recalcular límites con la nueva escala
    const ndw = nat.w * baseScale * nuevo;
    const ndh = nat.h * baseScale * nuevo;
    setOffset({
      x: Math.min(0, Math.max(VISTA - ndw, nx)),
      y: Math.min(0, Math.max(VISTA - ndh, ny)),
    });
  };

  const confirmar = () => {
    if (!nat) return;
    const canvas = document.createElement('canvas');
    canvas.width = SALIDA;
    canvas.height = SALIDA;
    const ctx = canvas.getContext('2d');
    // Región visible en coordenadas naturales de la imagen
    const sx = -offset.x / escala;
    const sy = -offset.y / escala;
    const sLado = VISTA / escala;
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, sx, sy, sLado, sLado, 0, 0, SALIDA, SALIDA);
      canvas.toBlob((blob) => blob && onConfirmar(blob), 'image/jpeg', 0.9);
    };
    img.src = url;
  };

  return (
    <Modal abierto={!!archivo} titulo="Recortar foto de perfil" onCerrar={onCancelar}>
      <div className="space-y-4">
        <p className="text-sm text-tg-muted">Arrastra para reposicionar y usa el control para acercar.</p>
        <div
          className="relative mx-auto overflow-hidden rounded-full bg-tg-inner border border-tg-rim cursor-move touch-none select-none"
          style={{ width: VISTA, height: VISTA }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          {url && (
            <img
              src={url}
              alt="recorte"
              draggable={false}
              style={{ position: 'absolute', left: offset.x, top: offset.y, width: dw, height: dh, maxWidth: 'none' }}
            />
          )}
          <div className="absolute inset-0 rounded-full ring-2 ring-white/70 pointer-events-none" />
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="editor-foto-zoom" className="text-xs font-medium text-tg-muted">Zoom</label>
          <input id="editor-foto-zoom" type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => cambiarZoom(e.target.value)} className="flex-1 accent-[color:var(--tg-primary)]" />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="boton-secundario" onClick={onCancelar} disabled={subiendo}>Cancelar</button>
          <button type="button" className="boton" onClick={confirmar} disabled={subiendo || !nat}>{subiendo ? 'Subiendo…' : 'Guardar foto'}</button>
        </div>
      </div>
    </Modal>
  );
}

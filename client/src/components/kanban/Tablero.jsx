import { DndContext, PointerSensor, useSensor, useSensors, useDraggable, useDroppable, DragOverlay } from '@dnd-kit/core';
import { useState } from 'react';

// Tablero kanban genérico con drag & drop real (@dnd-kit).
// Reusado por el pipeline de ventas (7 columnas) y producción (5 etapas).
function Tarjeta({ id, deshabilitado, children }) {
  // Con DragOverlay, el nodo origen NO se traslada (lo mueve el overlay); solo se atenúa.
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, disabled: deshabilitado });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`tarjeta kanban-card group !p-3 !rounded-2xl mb-2 cursor-grab active:cursor-grabbing select-none ${isDragging ? 'opacity-50' : ''}`}
    >
      {children}
    </div>
  );
}

// Carril de vidrio (como .gd-lane). El color de la etapa (`color`, una clase bg-*)
// ya no pinta toda la cabecera: queda como punto junto al nombre (Toro Glass).
function Columna({ id, titulo, color, cantidad, resumen, children }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section className="tg-carril w-64 shrink-0 flex flex-col max-h-full" data-sobre={isOver ? '' : undefined} aria-label={titulo}>
      <header className="tg-carril-cabeza">
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color || 'bg-neutral-500'}`} aria-hidden="true" />
        <h3 className="min-w-0 truncate">{titulo}</h3>
        <span className="tg-carril-cuenta">{cantidad}</span>
      </header>
      {resumen != null && <div className="px-3 -mt-1 mb-1 text-xs text-tg-muted">{resumen}</div>}
      <div ref={setNodeRef} className="flex-1 min-h-32 p-2 pt-1 overflow-y-auto">
        {children}
      </div>
    </section>
  );
}

// Opción A: el overlay se desvanece EN SU LUGAR al soltar (sin volar de regreso al
// origen), porque la tarjeta real se reubica tras el refetch. Respeta reduced-motion.
const sinMovimiento = typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const dropAnimation = sinMovimiento ? null : {
  duration: 150,
  easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  keyframes: () => [{ opacity: 1 }, { opacity: 0 }],
};

export default function Tablero({ columnas, items, columnaDe, alMover, deshabilitado, renderTarjeta, resumenColumna }) {
  const [activo, setActivo] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const porColumna = (colId) => items.filter((i) => columnaDe(i) === colId);

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActivo(items.find((i) => String(i.id) === String(e.active.id)))}
      onDragEnd={(e) => {
        setActivo(null);
        const { active, over } = e;
        if (!over) return;
        const item = items.find((i) => String(i.id) === String(active.id));
        if (item && columnaDe(item) !== over.id) {
          alMover(item, over.id, porColumna(over.id).length);
        }
      }}
      onDragCancel={() => setActivo(null)}
    >
      <div className="flex gap-3 overflow-x-auto pb-4 items-stretch" style={{ minHeight: '60vh' }}>
        {columnas.map((col) => {
          const lista = porColumna(col.id);
          return (
            <Columna key={col.id} id={col.id} titulo={col.nombre} color={col.color} cantidad={lista.length} resumen={resumenColumna ? resumenColumna(lista) : null}>
              {lista.map((item) => (
                <Tarjeta key={item.id} id={String(item.id)} deshabilitado={deshabilitado}>
                  {renderTarjeta(item)}
                </Tarjeta>
              ))}
            </Columna>
          );
        })}
      </div>
      <DragOverlay dropAnimation={dropAnimation}>
        {activo && <div className="tarjeta tg-elevada !p-3 !rounded-2xl !shadow-flotante ring-1 ring-tg-accent/40 rotate-[1.5deg] w-60">{renderTarjeta(activo)}</div>}
      </DragOverlay>
    </DndContext>
  );
}

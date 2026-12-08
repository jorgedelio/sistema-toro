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

function Columna({ id, titulo, color, cantidad, resumen, children }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div className="w-64 shrink-0 flex flex-col max-h-full">
      <div className={`px-3 py-2 rounded-t-lg text-sm font-semibold text-white transition-[filter] duration-150 ${color || 'bg-neutral-700'} ${isOver ? 'brightness-110' : ''}`}>
        <div className="flex items-center justify-between">
          <span>{titulo}</span>
          <span className="text-xs bg-black/20 rounded-full px-2">{cantidad}</span>
        </div>
        {resumen != null && <div className="text-[11px] font-normal text-white/80 mt-0.5">{resumen}</div>}
      </div>
      <div
        ref={setNodeRef}
        className={`flex-1 min-h-32 p-2 rounded-b-lg border border-t-0 transition-colors duration-150 overflow-y-auto ${
          isOver ? 'border-dashed border-[color:var(--accent-from)] bg-[color:var(--accent-from)]/10' : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950'
        }`}
      >
        {children}
      </div>
    </div>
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
        {activo && <div className="tarjeta !p-3 !rounded-2xl !shadow-flotante ring-1 ring-[color:var(--accent-from)]/30 rotate-[1.5deg] w-60">{renderTarjeta(activo)}</div>}
      </DragOverlay>
    </DndContext>
  );
}

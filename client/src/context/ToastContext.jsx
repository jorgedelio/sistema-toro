import { createContext, useCallback, useContext, useState } from 'react';

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

// Toasts en la esquina inferior derecha (Toro Glass: superficie sólida + punto de
// estado); desaparecen solos a los 3s.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((mensaje, tipo = 'exito') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, mensaje, tipo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="tg-toast tg-entra pointer-events-auto" data-tipo={t.tipo}>
            <i aria-hidden="true" />
            {t.mensaje}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

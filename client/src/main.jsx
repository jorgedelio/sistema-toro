import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import PantallaCarga from './components/PantallaCarga';
import { AuthProvider } from './context/AuthContext';
import { TemaProvider } from './context/TemaContext';
import { EmpresaProvider } from './context/EmpresaContext';
import { ToastProvider } from './context/ToastContext';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <TemaProvider>
          <AuthProvider>
            <EmpresaProvider>
              <ToastProvider>
                <App />
                {/* Solo en la carga inicial o al refrescar; la app monta detrás en paralelo */}
                <PantallaCarga />
              </ToastProvider>
            </EmpresaProvider>
          </AuthProvider>
        </TemaProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);

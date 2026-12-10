import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/layout/Layout';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import CrearContrasena from './pages/CrearContrasena';
import Inicio from './pages/Inicio';
import Tablero from './pages/Tablero';
import Presupuesto from './pages/Presupuesto';
import CalendarioFiscal from './pages/CalendarioFiscal';
import IngresosCliente from './pages/IngresosCliente';
import Clientes from './pages/Clientes';
import ClienteFicha from './pages/ClienteFicha';
import Colaboradores from './pages/Colaboradores';
import Proveedores from './pages/Proveedores';
import ColaboradorDetalle from './pages/ColaboradorDetalle';
import Proyectos from './pages/Proyectos';
import ProyectoDetalle from './pages/ProyectoDetalle';
import Facturas from './pages/Facturas';
import Cobranza from './pages/Cobranza';
import Automatizaciones from './pages/Automatizaciones';
import Bandeja from './pages/Bandeja';
import Fees from './pages/Fees';
import Aprobaciones from './pages/Aprobaciones';
import GastosFijos from './pages/GastosFijos';
import Bancos from './pages/Bancos';
import Tarjeta from './pages/Tarjeta';
import Costos from './pages/Costos';
import Contactos from './pages/Contactos';
import Pipeline from './pages/Pipeline';
import Cotizaciones from './pages/Cotizaciones';
import CotizacionEditor from './pages/CotizacionEditor';
import Plantillas from './pages/Plantillas';
import PlantillaEditor from './pages/PlantillaEditor';
import Produccion from './pages/Produccion';
import Pautas from './pages/Pautas';
import PautaDetalle from './pages/PautaDetalle';
import Campanias from './pages/Campanias';
import GraficasMarketing from './pages/GraficasMarketing';
import Reportes from './pages/Reportes';
import AsistenteIA from './pages/AsistenteIA';
import Configuracion from './pages/Configuracion';
import Papelera from './pages/Papelera';

export default function App() {
  const { usuario, cargando } = useAuth();

  if (cargando) {
    return <div className="min-h-screen flex items-center justify-center">Cargando…</div>;
  }
  if (!usuario) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/crear-contrasena" element={<CrearContrasena />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/tablero" element={<Tablero />} />
        <Route path="/presupuesto" element={<Presupuesto />} />
        <Route path="/calendario-fiscal" element={<CalendarioFiscal />} />
        <Route path="/ingresos" element={<IngresosCliente />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/clientes/:id" element={<ClienteFicha />} />
        <Route path="/colaboradores" element={<Colaboradores />} />
        <Route path="/proveedores" element={<Proveedores />} />
        <Route path="/colaboradores/:id" element={<ColaboradorDetalle />} />
        <Route path="/proyectos" element={<Proyectos />} />
        <Route path="/proyectos/:id" element={<ProyectoDetalle />} />
        <Route path="/facturas" element={<Facturas />} />
        <Route path="/cobranza" element={<Cobranza />} />
        <Route path="/automatizaciones" element={<Automatizaciones />} />
        <Route path="/bandeja" element={<Bandeja />} />
        <Route path="/fees" element={<Fees />} />
        <Route path="/costos" element={<Costos />} />
        <Route path="/aprobaciones" element={<Aprobaciones />} />
        <Route path="/gastos-fijos" element={<GastosFijos />} />
        <Route path="/bancos" element={<Bancos />} />
        <Route path="/tarjeta" element={<Tarjeta />} />
        <Route path="/contactos" element={<Contactos />} />
        <Route path="/pipeline" element={<Pipeline />} />
        <Route path="/cotizaciones" element={<Cotizaciones />} />
        <Route path="/cotizaciones/:id" element={<CotizacionEditor />} />
        <Route path="/plantillas" element={<Plantillas />} />
        <Route path="/plantillas/:id" element={<PlantillaEditor />} />
        <Route path="/produccion" element={<Produccion />} />
        <Route path="/pautas" element={<Pautas />} />
        <Route path="/pautas/:id" element={<PautaDetalle />} />
        <Route path="/campanias" element={<Campanias />} />
        <Route path="/graficas" element={<GraficasMarketing />} />
        <Route path="/reportes" element={<Reportes />} />
        <Route path="/asistente" element={<AsistenteIA />} />
        <Route path="/configuracion" element={<Configuracion />} />
        <Route path="/papelera" element={<Papelera />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

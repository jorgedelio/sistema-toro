import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { dinero } from '../utils/formato';
import { Titulo, Panel, Badge, Cargando, Aviso, Tabla, Fila, Celda } from '../components/ui/Basicos';

// Presupuesto de 3 meses (TORO Backoffice, Fase 5): fees sin IVA + cuotas
// únicas sin IVA − gastos fijos = resultado antes de planilla. El cálculo
// vive en el server (services/presupuesto.js, con fiscal.js).

// dinero() pone el signo después del símbolo («Q-5.00»): acá va antes («−Q5.00»)
const conSigno = (n) => (n < 0 ? `−${dinero(-n)}` : dinero(n));
const mesCorto = (nombre) => nombre.charAt(0).toUpperCase() + nombre.slice(1, nombre.indexOf(' '));

export default function Presupuesto() {
  const { data: p, isLoading, error } = useQuery({ queryKey: ['presupuesto'], queryFn: () => api.get('/presupuesto').then((r) => r.data) });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  const filas = [
    ['Fees mensuales (sin IVA)', 'feesNetos', 1],
    ['Cuotas únicas (sin IVA)', 'unicasNetas', 1],
    ['Gastos fijos', 'fijosMes', -1],
  ];
  const antesDe = p.faltaMonto.length ? ` antes de ${p.faltaMonto.map((n) => n.toLowerCase()).join(', ')}` : '';

  return (
    <div>
      <Titulo descripcion="Resultado proyectado de este mes y los dos siguientes, con lo que ya está registrado. En quetzales.">
        Presupuesto
      </Titulo>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
        <Panel titulo="Resultado mensual proyectado" subtitulo="Fees y cuotas sin IVA, menos los gastos fijos">
          <Tabla plana columnas={['', ...p.meses.map((m) => mesCorto(m.nombre))]}>
            {filas.map(([etiqueta, clave, signo]) => (
              <Fila key={clave}>
                <Celda>{etiqueta}</Celda>
                {p.meses.map((m) => <Celda key={m.mes} className="tabular-nums whitespace-nowrap">{conSigno(signo * m[clave])}</Celda>)}
              </Fila>
            ))}
            <Fila>
              <Celda className="font-semibold">Resultado{antesDe}</Celda>
              {p.meses.map((m) => (
                <Celda key={m.mes} className={`tabular-nums whitespace-nowrap font-semibold ${m.resultado < 0 ? 'text-tg-danger' : ''}`}>{conSigno(m.resultado)}</Celda>
              ))}
            </Fila>
          </Tabla>
          <p className="mt-3 text-xs text-tg-muted">
            A los clientes con factura o por confirmar se les descuenta el IVA; a los sin factura no.
            Dólares a Q{Number(p.tipoCambio).toFixed(2)} por $1 (se ajusta en Configuración).
          </p>
        </Panel>

        <Panel titulo="Gastos fijos del mes" accion={<Link to="/gastos-fijos" className="tg-enlace text-sm">Editar</Link>}>
          {p.fijos.length === 0
            ? <p className="text-sm text-tg-muted">No hay gastos fijos activos.</p>
            : (
              <Tabla plana columnas={['Gasto', 'Día', 'Monto']}>
                {p.fijos.map((f) => (
                  <Fila key={f.id}>
                    <Celda>
                      {f.nombre}
                      {f.nota && <span className="block text-xs text-tg-muted">{f.nota}</span>}
                    </Celda>
                    <Celda className="text-tg-muted whitespace-nowrap">{f.diaPago ? `día ${f.diaPago}` : 'sin fecha'}</Celda>
                    <Celda className="tabular-nums whitespace-nowrap">
                      {f.monto > 0 ? dinero(f.monto, f.moneda) : <Badge tono="danger">Falta monto</Badge>}
                    </Celda>
                  </Fila>
                ))}
                <Fila>
                  <Celda className="font-semibold whitespace-nowrap">Total en Q</Celda>
                  <Celda />
                  <Celda className="tabular-nums whitespace-nowrap font-semibold">{dinero(p.totalFijosMes)}</Celda>
                </Fila>
              </Tabla>
            )}
        </Panel>
      </div>
    </div>
  );
}

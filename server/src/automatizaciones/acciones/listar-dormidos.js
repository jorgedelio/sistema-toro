// Acción: lista de reactivación — clientes dormidos y negocios perdidos.
// Paridad exacta: delega en services/claude.js (ventana de 90 días, on-demand).
import { clientesDormidos } from '../../services/claude.js';

export default async function listarDormidos({ deps }) {
  const listar = deps?.clientesDormidos || clientesDormidos;
  const datos = await listar();
  return { ok: true, datos };
}

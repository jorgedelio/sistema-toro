// Registro central de tools del MCP. Importar este módulo puebla el registry.
import { registrarTool } from '../registry.js';
import { TOOLS_FINANCIERAS } from './financieras.js';
import { TOOLS_COMERCIALES } from './comerciales.js';
import { TOOLS_OPERATIVAS } from './operativas.js';

for (const tool of [...TOOLS_FINANCIERAS, ...TOOLS_COMERCIALES, ...TOOLS_OPERATIVAS]) {
  registrarTool(tool);
}

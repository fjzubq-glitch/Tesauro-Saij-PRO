import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

const server = new McpServer({
  name: 'lexsearch-mcp',
  version: '1.0.0',
  description: 'Servidor MCP para bases jurídicas argentinas — SAIJ, InfoLEG, CSJN'
});

// ══════════════════════════════════════════
// HERRAMIENTA 1: Buscar en SAIJ
// ══════════════════════════════════════════
server.tool(
  'saij_search',
  {
    query: z.string().describe('Término de búsqueda — ej: "daño moral", "Halabi", "prescripción"'),
    tipo: z.enum(['jurisprudencia', 'legislacion', 'doctrina', 'todo']).default('jurisprudencia').describe('Tipo de documento a buscar'),
    cantidad: z.number().min(1).max(10).default(5).describe('Cantidad de resultados')
  },
  async ({ query, tipo, cantidad }) => {
    try {
      const q = encodeURIComponent(query);
      const tipoParam = tipo === 'todo' ? '' : `&tipo-de-documento=${tipo}`;
      const url = `https://www.saij.gob.ar/elementos?start=0&num=${cantidad}&query=${q}${tipoParam}`;
      
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json, text/plain, */*',
          'Referer': 'https://www.saij.gob.ar/',
          'Origin': 'https://www.saij.gob.ar'
        }
      });

      const text = await response.text();
      
      if (response.status === 200) {
        try {
          const data = JSON.parse(text);
          const docs = data.data || data.results || data.documentos || data.items || [];
          if (docs.length > 0) {
            const resultados = docs.slice(0, cantidad).map(d => ({
              titulo: d.titulo || d.title || '',
              tribunal: d.tribunal || d.organo || '',
              fecha: d.fecha || d.fecha_sentencia || '',
              sumario: (d.sumario || d.resumen || d.descripcion || '').substring(0, 500),
              id: d.id || d.idSaij || '',
              url: `https://www.saij.gob.ar/${d.id || ''}`
            }));
            return {
              content: [{
                type: 'text',
                text: JSON.stringify({ fuente: 'SAIJ', query, tipo, resultados }, null, 2)
              }]
            };
          }
        } catch(e) {}
      }
      
      return {
        content: [{
          type: 'text',
          text: `No se encontraron resultados en SAIJ para: "${query}". Intentá buscar directamente en https://www.saij.gob.ar`
        }]
      };
    } catch(err) {
      return {
        content: [{
          type: 'text',
          text: `Error al consultar SAIJ: ${err.message}`
        }]
      };
    }
  }
);

// ══════════════════════════════════════════
// HERRAMIENTA 2: Obtener artículo de InfoLEG
// ══════════════════════════════════════════
server.tool(
  'infoleg_get_articulo',
  {
    numero_ley: z.number().describe('Número de ley — ej: 26994 para CCyC, 11179 para Código Penal'),
    numero_articulo: z.number().describe('Número de artículo a buscar')
  },
  async ({ numero_ley, numero_articulo }) => {
    try {
      const leyes = {
        26994: 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/235000-239999/235975/texact.htm',
        11179: 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/15000-19999/16546/texact.htm',
        24240: 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/638/texact.htm',
        20744: 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/25000-29999/25552/texact.htm',
        17454: 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/15000-19999/17116/texact.htm'
      };

      const urlBase = leyes[numero_ley];
      if (!urlBase) {
        return {
          content: [{
            type: 'text',
            text: `Ley ${numero_ley} no está en la base local. Buscala en: https://servicios.infoleg.gob.ar`
          }]
        };
      }

      const response = await fetch(urlBase, {
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const html = await response.text();

      const regexArt = new RegExp(
        `Art[íi]culo\\s*\\.?\\s*${numero_articulo}\\s*[°º\\.\\-]?[\\s\\S]{10,800}?(?=Art[íi]culo|$)`,
        'i'
      );
      const match = html.match(regexArt);

      if (match) {
        const texto = match[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              fuente: 'InfoLEG',
              ley: numero_ley,
              articulo: numero_articulo,
              texto: texto.substring(0, 1000),
              url: urlBase
            }, null, 2)
          }]
        };
      }

      return {
        content: [{
          type: 'text',
          text: `Artículo ${numero_articulo} de la ley ${numero_ley} no encontrado. Verificá en: ${urlBase}`
        }]
      };
    } catch(err) {
      return {
        content: [{
          type: 'text',
          text: `Error al consultar InfoLEG: ${err.message}`
        }]
      };
    }
  }
);

// ══════════════════════════════════════════
// HERRAMIENTA 3: Buscar en CSJN
// ══════════════════════════════════════════
server.tool(
  'csjn_search',
  {
    query: z.string().describe('Carátula o tema del fallo — ej: "Halabi", "daño moral", "amparo"'),
    cantidad: z.number().min(1).max(10).default(5).describe('Cantidad de resultados')
  },
  async ({ query, cantidad }) => {
    try {
      const q = encodeURIComponent(query);
      const url = `https://sj.csjn.gov.ar/sj/todasFallos.do?method=buscarTodas&query=${q}`;
      
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'text/html,application/xhtml+xml',
          'Referer': 'https://sj.csjn.gov.ar'
        }
      });

      if (response.ok) {
        const html = await response.text();
        const matches = html.match(/class="[^"]*resultado[^"]*"[^>]*>([\s\S]*?)<\/(?:div|li|tr)>/gi) || [];
        const resultados = matches.slice(0, cantidad).map(m => 
          m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 300)
        ).filter(r => r.length > 20);

        if (resultados.length > 0) {
          return {
            content: [{
              type: 'text',
              text: JSON.stringify({ fuente: 'CSJN', query, resultados }, null, 2)
            }]
          };
        }
      }

      return {
        content: [{
          type: 'text',
          text: `Buscá "${query}" directamente en: https://sj.csjn.gov.ar`
        }]
      };
    } catch(err) {
      return {
        content: [{
          type: 'text',
          text: `Error al consultar CSJN: ${err.message}`
        }]
      };
    }
  }
);

// ══════════════════════════════════════════
// HERRAMIENTA 4: Buscar en Boletín Oficial
// ══════════════════════════════════════════
server.tool(
  'boletin_oficial_search',
  {
    query: z.string().describe('Término a buscar en el Boletín Oficial'),
    fecha_desde: z.string().optional().describe('Fecha desde en formato YYYY-MM-DD'),
    fecha_hasta: z.string().optional().describe('Fecha hasta en formato YYYY-MM-DD')
  },
  async ({ query, fecha_desde, fecha_hasta }) => {
    try {
      const q = encodeURIComponent(query);
      let url = `https://www.boletinoficial.gob.ar/busquedaAvanzada/realizarBusqueda#{"q":"${q}"}`;
      
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            fuente: 'Boletín Oficial',
            query,
            url: `https://www.boletinoficial.gob.ar/busquedaAvanzada/realizarBusqueda`,
            instruccion: `Buscá "${query}" en el Boletín Oficial usando la URL proporcionada. Podés filtrar por fecha desde ${fecha_desde || 'cualquier fecha'} hasta ${fecha_hasta || 'hoy'}.`
          }, null, 2)
        }]
      };
    } catch(err) {
      return {
        content: [{
          type: 'text',
          text: `Error: ${err.message}`
        }]
      };
    }
  }
);

// ══════════════════════════════════════════
// INICIAR SERVIDOR
// ══════════════════════════════════════════
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('LexSearch MCP Server iniciado — bases jurídicas argentinas disponibles');
}

main().catch(console.error);

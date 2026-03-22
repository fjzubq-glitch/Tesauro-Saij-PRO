# lexsearch-mcp

Servidor MCP para bases jurídicas argentinas. Permite que Claude Desktop, VS Code y Cursor busquen jurisprudencia, legislación y fallos directamente desde el chat.

## Bases disponibles
- SAIJ — jurisprudencia, legislación y doctrina
- InfoLEG — texto de artículos de leyes
- CSJN — fallos de la Corte Suprema
- Boletín Oficial — normativa oficial

## Instalación

### Claude Desktop
Agregá esto a tu claude_desktop_config.json:
{"mcpServers": {"lexsearch": {"command": "node", "args": ["/ruta/a/lexsearch-mcp/src/index.js"]}}}

### Claude Code
claude mcp add lexsearch -- node /ruta/a/lexsearch-mcp/src/index.js

## Herramientas disponibles
- saij_search — buscar jurisprudencia y legislación en SAIJ
- infoleg_get_articulo — obtener texto de artículos de leyes
- csjn_search — buscar fallos de la Corte Suprema
- boletin_oficial_search — buscar en el Boletín Oficial

## Desarrollado por
Franklin Zaldaña — LexSearch Argentina

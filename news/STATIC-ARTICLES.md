# Generación estática de artículos

El proceso de publicación genera páginas HTML independientes para los artículos con estado \`published\` en Supabase.

- Destino: \`/news/articulos/<slug>/\`.
- Se generan metadatos SEO, Open Graph y datos estructurados \`NewsArticle\`.
- Se actualiza \`/news/sitemap.xml\` conservando las rutas anteriores.
- Las rutas existentes \`/news/a.html?i=...\` y \`/news/a.html?slug=...\` no se modifican.
- La página estática enlaza al artículo interactivo actual para conservar comentarios, autenticación, compartir y demás herramientas.
- Solo se leen artículos publicados mediante la clave pública de Supabase; no se incorporan credenciales privilegiadas ni se cambian permisos o políticas RLS.

Ejecutar localmente con Node.js 20 o posterior:

\`\`\`bash
node news/scripts/generate-static-articles.mjs
node --test news/scripts/generate-static-articles.test.mjs
\`\`\`

La generación forma parte del workflow de GitHub Pages. Si Supabase no responde o falla la consulta, el workflow falla y no publica una versión incompleta.

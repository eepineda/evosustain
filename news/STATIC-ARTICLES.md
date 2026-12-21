# Generación estática bilingüe de artículos

El proceso de publicación genera páginas HTML independientes para los artículos con estado `published` en Supabase.

- La URL original del artículo se conserva en `/news/articulos/<slug>/`.
- Cuando existe traducción, se genera una ruta adicional `/news/articulos/<slug>/en/` o `/es/`, según corresponda.
- Cada versión utiliza sus propios campos `title_es/en`, `summary_es/en` y `content_es/en`; si un campo traducido está vacío, utiliza el contenido original como respaldo.
- Cada página tiene su propio idioma HTML, canonical, metadatos Open Graph y datos estructurados `NewsArticle`.
- Las versiones disponibles se enlazan entre sí mediante etiquetas `hreflang`, también incluidas en el sitemap XML.
- Los enlaces a la vista interactiva conservan el idioma con el parámetro `lang`.
- Las rutas existentes `/news/a.html?i=...` y `/news/a.html?slug=...` no se modifican.
- La página estática enlaza al artículo interactivo actual para conservar comentarios, autenticación, compartir y demás herramientas.
- Solo se leen artículos publicados mediante la clave pública de Supabase; no se incorporan credenciales privilegiadas ni se cambian permisos o políticas RLS.

Ejecutar localmente con Node.js 20 o posterior:

```bash
node news/scripts/generate-static-articles.mjs
node --test news/scripts/generate-static-articles.test.mjs
```

La generación forma parte del workflow de GitHub Pages. Si Supabase no responde o falla la consulta, el workflow falla y no publica una versión incompleta.

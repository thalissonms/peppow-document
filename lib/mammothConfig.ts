/**
 * Configuração centralizada do Mammoth.js para conversão DOCX → HTML.
 * Inclui styleMap completo (EN/PT-BR), conversão de imagens inline,
 * e extração de título.
 */
import mammoth, { Image as MammothImage } from "mammoth";

/**
 * Mapeia estilos do Word (EN/PT-BR) para HTML semântico.
 * Referência: https://mwilliamson.github.io/mammoth/#style-mappings
 */
export const STYLE_MAP: string[] = [
  // Título do documento
  "p[style-name='Title'] => h1.doc-title:fresh",
  "p[style-name='Título'] => h1.doc-title:fresh",

  // Subtítulo
  "p[style-name='Subtitle'] => h2.subtitle:fresh",
  "p[style-name='Subtítulo'] => h2.subtitle:fresh",

  // Cabeçalhos (Headings) EN
  "p[style-name='Heading 1'] => h1:fresh",
  "p[style-name='Heading 2'] => h2:fresh",
  "p[style-name='Heading 3'] => h3:fresh",
  "p[style-name='Heading 4'] => h4:fresh",
  "p[style-name='Heading 5'] => h5:fresh",
  "p[style-name='Heading 6'] => h6:fresh",

  // Cabeçalhos (Headings) PT-BR
  "p[style-name='Título 1'] => h1:fresh",
  "p[style-name='Título 2'] => h2:fresh",
  "p[style-name='Título 3'] => h3:fresh",
  "p[style-name='Título 4'] => h4:fresh",
  "p[style-name='Título 5'] => h5:fresh",
  "p[style-name='Título 6'] => h6:fresh",

  // Citações
  "p[style-name='Quote'] => blockquote:fresh",
  "p[style-name='Citação'] => blockquote:fresh",

  // Legendas
  "p[style-name='Caption'] => figcaption",
  "p[style-name='Legenda'] => figcaption",

  // Código
  "p[style-name='Code'] => pre.code",
  "p[style-name='Código'] => pre.code",

  // Ênfase / Negrito (runs)
  "r[style-name='Emphasis'] => em",
  "r[style-name='Ênfase'] => em",
  "r[style-name='Strong'] => strong",
  "r[style-name='Negrito'] => strong",
];

/**
 * Converte imagens embutidas do DOCX para data URLs (base64)
 * para que o template HTML as exiba corretamente.
 */
export const createInlineImageConverter = () =>
  mammoth.images.inline(async (element: MammothImage) => {
    const base64 = await element.read("base64");
    return {
      src: `data:${element.contentType};base64,${base64}`,
    };
  });

/**
 * Extrai o primeiro título (H1..H6) do HTML como texto puro.
 * Retorna string vazia se não encontrar nenhum heading.
 */
export const extractTitleFromHtml = (html: string): string => {
  const firstHeading = html.match(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/i);
  if (!firstHeading) return "";
  const inner = firstHeading[2] ?? "";
  const text = inner
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.slice(0, 180); // limite defensivo
};

/**
 * Converte um arquivo DOCX para HTML usando Mammoth com a configuração padrão.
 */
export const convertDocxToHtml = async (filePath: string) => {
  return mammoth.convertToHtml(
    { path: filePath },
    {
      convertImage: createInlineImageConverter(),
      styleMap: STYLE_MAP,
      includeDefaultStyleMap: true,
    }
  );
};

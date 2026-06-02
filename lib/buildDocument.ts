/**
 * Módulo centralizado de construção HTML de documentos.
 *
 * Usa o template real de public/templates/document/index.html com substituição
 * de placeholders ({{CONTENT}}, {{TITLE}}, {{HEADER_LABEL}}, etc.).
 *
 * Consolidado de 3 versões originais:
 * - generate-pdf.ts        (modo legado com logo.png base64)
 * - generate-pdf-from-html.ts (modo BrandConfig com layouts)
 * - generate-preview.ts    (versão simplificada para preview)
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { applyLogoContainer } from "@/utils/template";
import { getCachedCustomizedCSS, inlineCssAssets } from "./styleGenerator";
import { PDF_FOOTER_SVG } from "./svgAssets";
import { DEFAULT_BRAND_CONFIG } from "./constants";
import { BrandConfig, DocumentMeta } from "@/types/ui";

export type DocumentLayout = "padrao" | "a4" | "apresentacao";

interface BuildDocumentOptions {
  /** HTML do conteúdo do documento (saída do Mammoth ou editor Lexical) */
  html: string;
  /** Layout: "padrao" (página única), "a4" (paginado), "apresentacao" (16:9) */
  layout?: DocumentLayout;
  /** Configuração de marca (cores, logo). Se omitido, usa DEFAULT_BRAND_CONFIG */
  brandConfig?: BrandConfig;
  /** Metadados do documento (título, header, validade) */
  meta?: Partial<DocumentMeta>;
  /**
   * Modo legado (generate-pdf.ts):
   * - Lê style.css + inlineCssAssets (sem brand colors)
   * - Mantém SVG padrão do template como logo
   * - Adiciona footer fixo inline com padding-bottom no @media print
   */
  useLegacyLogo?: boolean;
}

const TEMPLATE_DIR = path.join(
  process.cwd(),
  "public",
  "templates",
  "document"
);

/* ============================================================
   Helpers de estilo / layout
   ============================================================ */

const getTimestamp = () =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());

/** CSS overrides para layout "padrao" (página única contínua, sem paginação) */
const getPadraoOverrides = () => `
  <style id="pdf-overrides-padrao">
    @page { size: auto; margin: 0 !important; }
    html, body.doc {
      margin: 0 !important; padding: 0 !important;
      overflow: visible !important; height: auto !important;
    }
    .doc .main-container {
      min-height: auto !important; height: auto !important;
      overflow: visible !important;
    }
    .doc .document-main {
      padding: 40px 64px 80px 64px !important;
      margin: 0 !important;
    }
    .doc #content, .doc #content * {
      page-break-before: avoid !important; page-break-after: avoid !important;
      page-break-inside: avoid !important; break-before: avoid !important;
      break-after: avoid !important; break-inside: avoid !important;
    }
    .pdf-fixed-footer { position: relative !important; margin-top: 40px !important; }
  </style>`;

/** CSS overrides para layout "a4" (paginado, com cores da marca) */
const getA4Overrides = (brand: BrandConfig) => `
  <style id="pdf-overrides-a4">
    @page { size: A4; margin: 0; }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    html, body.doc {
      margin: 0 !important; padding: 0 !important;
      background: ${brand.backgroundColor} !important;
    }
    body.doc { position: relative !important; }
    .doc .main-container {
      background: ${brand.backgroundColor} !important;
      margin: 0 !important; padding: 0 !important;
    }
    .doc .proposal-header {
      margin-top: 0 !important; margin-bottom: 40px !important;
      background: ${brand.secondaryColor} !important;
      border-color: ${brand.accentColor} !important;
    }
    .doc .document-main {
      background: ${brand.backgroundColor} !important;
      padding: 40px 64px 80px 64px !important;
      margin: 0 !important;
    }
    .doc #content > *:first-child { margin-top: 0 !important; }
    .doc #content h1, .doc #content h2, .doc #content h3,
    .doc #content h4, .doc #content h5, .doc #content h6 {
      page-break-after: avoid !important; break-after: avoid !important;
      margin-top: 40px !important; margin-bottom: 20px !important;
      orphans: 3; widows: 3;
    }
    .doc #content p { orphans: 3; widows: 3; margin-top: 0; margin-bottom: 16px; }
    .doc #content ul, .doc #content ol,
    .doc #content table, .doc #content blockquote {
      page-break-inside: avoid !important; break-inside: avoid !important;
      margin-top: 16px; margin-bottom: 16px;
    }
    .doc #content table {
      page-break-before: auto !important; page-break-after: auto !important;
    }
  </style>`;

/** CSS vars de dimensões do logo da marca */
const getLogoVarsStyle = (brand: BrandConfig) => {
  const vars: string[] = [];
  if (typeof brand.logoHeight === "number")
    vars.push(`--logo-height:${brand.logoHeight}px`);
  if (typeof brand.logoMaxWidth === "number")
    vars.push(`--logo-max-width:${brand.logoMaxWidth}px`);
  return vars.length
    ? `<style id="brand-logo-vars">.doc{${vars.join(";")}}</style>`
    : "";
};

/** Estilos do footer fixo (position:fixed) — layout "padrao" */
const getFixedFooterStyles = () => `
  <style id="fixed-footer-styles">
    .pdf-fixed-footer {
      position: fixed; left: 0; right: 0; bottom: 25px;
      width: 100%; height: 34px;
      display: flex; align-items: center; justify-content: center;
      pointer-events: none; z-index: 20;
      background: transparent !important;
    }
    .pdf-fixed-footer svg { display: block; }
  </style>`;

/** Estilos do footer fixo — modo legado (com padding-bottom no @media print) */
const getLegacyFixedFooterStyles = () => `
  <style id="fixed-footer-styles">
    @media print { .doc .document-main { padding-bottom: 59px !important; } }
    .pdf-fixed-footer {
      position: fixed; left: 0; right: 0; bottom: 25px;
      width: 100%; height: 34px;
      display: flex; align-items: center; justify-content: center;
      pointer-events: none; z-index: 20;
      background: transparent !important;
    }
    .pdf-fixed-footer svg { display: block; }
  </style>`;

/** HTML do footer inline com SVG da marca */
const getFooterHtml = () =>
  `<div class="pdf-fixed-footer">${PDF_FOOTER_SVG}</div>`;

/* ============================================================
   Função principal
   ============================================================ */

/**
 * Constrói HTML completo do documento usando o template real
 * (public/templates/document/index.html) com substituição de placeholders.
 *
 * @returns HTML pronto para Puppeteer ou para retorno como preview
 */
export const buildDocumentHtml = async (
  options: BuildDocumentOptions
): Promise<string> => {
  const {
    html,
    layout = "a4",
    brandConfig,
    meta,
    useLegacyLogo = false,
  } = options;

  // 1. Lê o template HTML real
  let template = await fs.readFile(
    path.join(TEMPLATE_DIR, "index.html"),
    "utf-8"
  );

  const timestamp = getTimestamp();
  let inlineStylesHtml = "";

  if (useLegacyLogo) {
    /* ----- MODO LEGADO (generate-pdf.ts) -----
     * - Lê style.css e converte url() para data URLs
     * - Adiciona footer fixo (position:fixed) com padding-bottom
     * - Mantém o SVG padrão do template como logo
     */
    const styles = await fs.readFile(
      path.join(TEMPLATE_DIR, "style.css"),
      "utf-8"
    );
    const patchedStyles = await inlineCssAssets(styles, TEMPLATE_DIR);
    inlineStylesHtml = `<style>${patchedStyles}</style>${getLegacyFixedFooterStyles()}`;

    // Tenta substituir {{LOGO_SRC}} (pode existir em versões do template)
    try {
      const logoBase64 = await fs.readFile(
        path.join(TEMPLATE_DIR, "assets", "logo.png"),
        { encoding: "base64" }
      );
      template = template.replace(
        /{{LOGO_SRC}}/g,
        `data:image/png;base64,${logoBase64}`
      );
    } catch {
      /* logo.png não encontrado — mantém SVG do template */
    }
  } else {
    /* ----- MODO BRAND CONFIG (generate-pdf-from-html.ts / generate-preview.ts) -----
     * - CSS via getCachedCustomizedCSS (cores da marca + assets inline)
     * - Layout overrides (padrao vs a4)
     * - Logo CSS variables
     * - Footer fixo apenas para layout "padrao"
     * - Logo da marca via applyLogoContainer
     */
    const brand = brandConfig ?? DEFAULT_BRAND_CONFIG;
    const customizedCSS = await getCachedCustomizedCSS(brand);

    const layoutOverrides =
      layout === "padrao" ? getPadraoOverrides() : getA4Overrides(brand);
    const logoVars = getLogoVarsStyle(brand);
    const fixedFooter = layout === "padrao" ? getFixedFooterStyles() : "";

    inlineStylesHtml = `<style>${customizedCSS}</style>${logoVars}${layoutOverrides}${fixedFooter}`;

    // Substitui <div class="logos">...</div> pelo logo da marca (se existir)
    template = applyLogoContainer(template, brand.logo);
  }

  // 2. Injeta estilos inline no <head> e remove referência ao CSS externo
  template = template.replace("</head>", `${inlineStylesHtml}</head>`);
  template = template.replace(
    /<link[^>]*href=["']\.\/style\.css["'][^>]*\/?>/gi,
    ""
  );

  // 3. Substitui placeholders de metadados
  template = template
    .replace(/{{HEADER_LABEL}}/g, meta?.headerLabel ?? "ID")
    .replace(/{{HEADER_VALUE}}/g, meta?.headerValue ?? "—")
    .replace(/{{VALIDITY_MESSAGE}}/g, meta?.validityMessage ?? "")
    .replace(/{{GENERATED_AT}}/g, timestamp)
    .replace(/{{TITLE}}/g, meta?.title ?? "Documento")
    .replace(/{{DESCRIPTION}}/g, meta?.description ?? "");

  // 4. Injeta o conteúdo do documento
  template = template.replace("{{CONTENT}}", html);

  // 5. Adiciona footer inline (padrao e modo legado)
  if (layout === "padrao" || useLegacyLogo) {
    template = template.replace("</body>", `${getFooterHtml()}</body>`);
  }

  return template;
};

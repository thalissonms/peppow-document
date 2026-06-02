import type { NextApiRequest, NextApiResponse } from "next";
import { enhanceDocumentWithAI } from "@/lib/aiEnhancer";
import { normalizeTables } from "@/utils/normalizeTables";
import { mergeClassAttribute } from "@/utils/headingHelpers";
import { DEFAULT_BRAND_CONFIG } from "@/lib/constants";
import { buildDocumentHtml } from "@/lib/buildDocument";
import { generatePdf } from "@/lib/pdfGenerator";
import { BrandConfig, DocumentMeta } from "@/types/ui";
import type { AIEnhancementOptions } from "@/lib/aiEnhancer";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "10mb",
    },
  },
};

const stripTableInlineStyles = (content: string): string => {
  return content
    .replace(/<(table|thead|tbody|tr|th|td)([^>]*?)\sstyle\s*=\s*(["'])(.*?)\3([^>]*)>/gi, "<$1$2$5>")
    .replace(/<(table|thead|tbody|tr|th|td)([^>]*?)\sstyle\s*=\s*([^\s>]+)([^>]*)>/gi, "<$1$2$4>");
};

/**
 * Garante que a primeira ocorrência de uma tag receba a classe CSS especificada.
 * Ex: ensureFirstTagClass(html, "h1", "doc-title") → primeiro <h1> ganha class="doc-title"
 */
const ensureFirstTagClass = (html: string, tag: string, className: string) => {
  let applied = false;
  const re = new RegExp(`<${tag}([^>]*)>`, "i");
  return html.replace(re, (match, attrs) => {
    if (applied) return match;
    if (attrs && /class=["']([^"']*)["']/.test(attrs)) {
      const existing = (attrs.match(/class=["']([^"']*)["']/) || ["", ""])[1]
        .split(/\s+/)
        .filter(Boolean);
      if (existing.includes(className)) return match;
    }
    applied = true;
    const merged = mergeClassAttribute(attrs, className);
    return `<${tag}${merged}>`;
  });
};

/**
 * Garante que todas as tags <pre> tenham a classe "code".
 */
const ensurePreCodeClass = (html: string) => {
  return html.replace(/<pre([^>]*)>/gi, (match, attrs) => {
    if (attrs && /class=["']([^"']*)["']/.test(attrs)) {
      const cls = (attrs.match(/class=["']([^"']*)["']/) || ["", ""])[1];
      if (cls.split(/\s+/).includes("code")) return match;
    }
    const merged = mergeClassAttribute(attrs, "code");
    return `<pre${merged}>`;
  });
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Método não suportado." });
    return;
  }

  try {
    const { html, meta, aiEnhancement, pdfLayout, brandConfig } = req.body as {
      html?: string;
      meta?: Partial<DocumentMeta>;
      aiEnhancement?: Partial<AIEnhancementOptions>;
      pdfLayout?: "padrao" | "a4" | "apresentacao";
      brandConfig?: Partial<BrandConfig>;
    };

    if (!html) {
      res.status(400).json({ error: "HTML é obrigatório." });
      return;
    }

    const safeBrand: BrandConfig = {
      logo: brandConfig?.logo ?? DEFAULT_BRAND_CONFIG.logo,
      primaryColor: brandConfig?.primaryColor ?? DEFAULT_BRAND_CONFIG.primaryColor,
      secondaryColor: brandConfig?.secondaryColor ?? DEFAULT_BRAND_CONFIG.secondaryColor,
      accentColor: brandConfig?.accentColor ?? DEFAULT_BRAND_CONFIG.accentColor,
      backgroundColor: brandConfig?.backgroundColor ?? DEFAULT_BRAND_CONFIG.backgroundColor,
      textColor: brandConfig?.textColor ?? DEFAULT_BRAND_CONFIG.textColor,
      borderColor: brandConfig?.borderColor ?? DEFAULT_BRAND_CONFIG.borderColor,
    };

    const safeMeta: DocumentMeta = {
      headerLabel: meta?.headerLabel ?? "ID",
      headerValue: meta?.headerValue ?? "—",
      validityMessage: meta?.validityMessage ?? "",
      title: meta?.title ?? "Documento",
      description: meta?.description ?? "",
    };

    const aiOptions: AIEnhancementOptions = {
      enabled: aiEnhancement?.enabled ?? false,
      provider: aiEnhancement?.provider ?? "gemini",
      mode: aiEnhancement?.mode ?? "full",
      apiKey: aiEnhancement?.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.OPENAI_API_KEY,
    };

    // Aplica melhoria com IA se habilitado
    let processedHtml = html;
    if (aiOptions.enabled) {
      console.log("Melhorando documento com IA...");
      processedHtml = await enhanceDocumentWithAI(html, aiOptions);
    }

    // Normaliza tabelas e aplica classes auxiliares
    const normalizedTables = normalizeTables(processedHtml);
    const withoutInlineTableStyles = stripTableInlineStyles(normalizedTables);
    const withFirstTagClasses = ensureFirstTagClass(
      ensureFirstTagClass(withoutInlineTableStyles, "h1", "doc-title"),
      "h2",
      "subtitle"
    );
    const withPreCodeClass = ensurePreCodeClass(withFirstTagClasses);

    // Constrói o HTML completo com brand config e template
    const documentHtml = await buildDocumentHtml({
      html: withPreCodeClass,
      layout: pdfLayout ?? "a4",
      brandConfig: safeBrand,
      meta: safeMeta,
    });

    // Gera o PDF
    const pdfBuffer = await generatePdf(documentHtml, pdfLayout ?? "a4");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'inline; filename="documento-padronizado.pdf"'
    );
    res.status(200).end(pdfBuffer);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao gerar o PDF.";
    res.status(400).json({ error: message });
  }
}

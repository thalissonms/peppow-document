import type { NextApiRequest, NextApiResponse } from "next";
import { buildDocumentHtml } from "@/lib/buildDocument";
import { BrandConfig, DocumentMeta } from "@/types/ui";
import { DEFAULT_BRAND_CONFIG } from "@/lib/constants";
import { normalizeTables } from "@/utils/normalizeTables";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "10mb",
    },
  },
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { html, meta, brandConfig, layout = "a4" } = req.body as {
      html?: string;
      meta?: Partial<DocumentMeta>;
      brandConfig?: Partial<BrandConfig>;
      layout?: "padrao" | "a4" | "apresentacao";
    };

    if (!html || !meta) {
      return res
        .status(400)
        .json({ error: "HTML e metadados são obrigatórios" });
    }

    const brand: BrandConfig = {
      logo: brandConfig?.logo ?? DEFAULT_BRAND_CONFIG.logo,
      primaryColor: brandConfig?.primaryColor ?? DEFAULT_BRAND_CONFIG.primaryColor,
      secondaryColor: brandConfig?.secondaryColor ?? DEFAULT_BRAND_CONFIG.secondaryColor,
      accentColor: brandConfig?.accentColor ?? DEFAULT_BRAND_CONFIG.accentColor,
      backgroundColor: brandConfig?.backgroundColor ?? DEFAULT_BRAND_CONFIG.backgroundColor,
      textColor: brandConfig?.textColor ?? DEFAULT_BRAND_CONFIG.textColor,
      borderColor: brandConfig?.borderColor ?? DEFAULT_BRAND_CONFIG.borderColor,
    };

    const safeMeta: DocumentMeta = {
      headerLabel: meta.headerLabel ?? "ID",
      headerValue: meta.headerValue ?? "—",
      validityMessage: meta.validityMessage ?? "",
      title: meta.title ?? "Documento",
      description: meta.description ?? "",
    };

    // Normaliza tabelas
    const normalized = normalizeTables(html);

    // Constrói o HTML completo com template, brand CSS e metadados
    const documentHTML = await buildDocumentHtml({
      html: normalized,
      layout: layout ?? "a4",
      brandConfig: brand,
      meta: safeMeta,
    });

    res.status(200).json({ html: documentHTML });
  } catch (error) {
    console.error("[generate-preview] Erro ao gerar preview:", error);
    res.status(500).json({
      error: "Erro ao gerar preview do documento",
      details:
        error instanceof Error ? error.message : String(error),
    });
  }
}

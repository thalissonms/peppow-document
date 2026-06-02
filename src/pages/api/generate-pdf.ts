import type { NextApiRequest, NextApiResponse } from "next";
import { promises as fs } from "node:fs";
import mammoth from "mammoth";
import { parseForm, validateDocxFile } from "@/lib/parseForm";
import {
  STYLE_MAP,
  createInlineImageConverter,
  extractTitleFromHtml,
} from "@/lib/mammothConfig";
import { launchBrowser } from "@/lib/pdfGenerator";
import { buildDocumentHtml } from "@/lib/buildDocument";
import type { DocumentMeta } from "@/types/ui";

export const config = {
  api: {
    bodyParser: false,
  },
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).send("Método não suportado.");
    return;
  }

  let uploadedFile;

  try {
    const { file, fields } = await parseForm(req);
    uploadedFile = file;

    // Valida o arquivo DOCX
    validateDocxFile(uploadedFile);

    // Converte o DOCX para HTML (Mammoth)
    const { value: html, messages } = await mammoth.convertToHtml(
      { path: uploadedFile.filepath },
      {
        convertImage: createInlineImageConverter(),
        styleMap: STYLE_MAP,
        includeDefaultStyleMap: true,
      }
    );

    const isProposal = fields.isProposal === "true";
    const rawId = fields.proposalId?.trim() ?? "";
    const normalizedId = rawId
      ? rawId.startsWith("#")
        ? rawId
        : `#${rawId}`
      : "—";
    const headerLabel = isProposal ? "Proposta" : "ID";
    const validityMessage = isProposal
      ? (fields.proposalValidity?.trim() ?? "")
      : "";

    // Extrai título a partir do conteúdo
    const extractedTitle = extractTitleFromHtml(html);
    const fallbackTitle =
      extractedTitle ||
      (isProposal && normalizedId !== "—"
        ? `Proposta ${normalizedId}`
        : "Documento");

    // Constrói o HTML completo do documento (modo legado com logo.png + footer inline)
    const documentHtml = await buildDocumentHtml({
      html,
      layout: "a4",
      meta: {
        headerLabel,
        headerValue: normalizedId,
        validityMessage,
        title: fallbackTitle,
      },
      useLegacyLogo: true,
    });

    // Gera PDF com Puppeteer — A4 sem margens, footer é inline no HTML
    const browser = await launchBrowser();
    let pdfBuffer: Uint8Array;
    try {
      const page = await browser.newPage();
      await page.setContent(documentHtml, { waitUntil: "networkidle0" });
      pdfBuffer = await page.pdf({
        format: "A4",
        margin: { top: "0mm", bottom: "0mm", left: "0mm", right: "0mm" },
        printBackground: true,
        displayHeaderFooter: false,
      });
      await page.close();
    } finally {
      await browser.close();
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'inline; filename="documento-padronizado.pdf"'
    );
    res.status(200).end(pdfBuffer);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao gerar o PDF.";
    res.status(400).send(message);
  } finally {
    if (uploadedFile?.filepath) {
      await fs.unlink(uploadedFile.filepath).catch(() => undefined);
    }
  }
};

export default handler;

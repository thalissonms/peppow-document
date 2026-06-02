import type { NextApiRequest, NextApiResponse } from "next";
import { promises as fs } from "node:fs";
import mammoth from "mammoth";
import { parseForm, validateDocxFile } from "@/lib/parseForm";
import {
  STYLE_MAP,
  createInlineImageConverter,
  extractTitleFromHtml,
} from "@/lib/mammothConfig";

export const config = {
  api: {
    bodyParser: false,
  },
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

    // Extrai título do HTML
    const extractedTitle = extractTitleFromHtml(html);
    const title =
      extractedTitle ||
      (isProposal && normalizedId !== "—"
        ? `Proposta ${normalizedId}`
        : "Documento");

    res.status(200).json({
      html,
      meta: {
        title,
        headerLabel,
        headerValue: normalizedId,
        validityMessage,
      },
      messages,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao converter o DOCX.";
    res.status(400).json({ error: message });
  } finally {
    if (uploadedFile?.filepath) {
      await fs.unlink(uploadedFile.filepath).catch(() => undefined);
    }
  }
}

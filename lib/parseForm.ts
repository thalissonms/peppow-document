/**
 * Parsing de formulários multipart para upload de arquivos DOCX.
 * Centraliza a lógica antes duplicada em generate-pdf.ts e convert-docx.ts.
 */
import type { NextApiRequest } from "next";
import formidable, { File as FormidableFile, Files, Fields } from "formidable";

export type ParsedForm = {
  file: FormidableFile;
  fields: Record<string, string>;
};

/**
 * Faz o parse de um request multipart/form-data e retorna o arquivo
 * enviado junto com os campos normalizados como strings.
 */
export const parseForm = (req: NextApiRequest): Promise<ParsedForm> => {
  return new Promise((resolve, reject) => {
    const form = formidable({ multiples: false, keepExtensions: true });

    form.parse(req, (err: unknown, parsedFields: Fields, files: Files) => {
      if (err) {
        reject(err);
        return;
      }

      const uploaded = files.document ?? files.file;
      const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;

      if (!file) {
        reject(new Error("Nenhum arquivo foi enviado."));
        return;
      }

      const normalizedFields: Record<string, string> = {};

      Object.entries(parsedFields).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          normalizedFields[key] = value[0] != null ? String(value[0]) : "";
        } else if (value != null) {
          normalizedFields[key] = String(value);
        }
      });

      resolve({ file, fields: normalizedFields });
    });
  });
};

/** Conjunto de MIME types válidos para arquivos DOCX/DOC */
export const ALLOWED_DOCX_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
]);

/**
 * Valida se o arquivo enviado é um DOCX válido (por extensão ou MIME type).
 * Lança erro caso inválido.
 */
export const validateDocxFile = (file: FormidableFile): void => {
  const filename = file.originalFilename?.toLowerCase() ?? "";
  const hasDocxExtension = filename.endsWith(".docx");
  const isAllowedMimeType = ALLOWED_DOCX_MIME_TYPES.has(file.mimetype ?? "");

  if (!file.filepath || !(hasDocxExtension || isAllowedMimeType)) {
    throw new Error("Envie um arquivo no formato .docx.");
  }
};

import type { NextApiRequest, NextApiResponse } from "next";
import { enhanceDocumentWithAI, AIEnhancementOptions } from "@/lib/aiEnhancer";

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
    const {
      html,
      mode = "full",
      provider = "gemini",
      apiKey,
    } = req.body as {
      html?: string;
      mode?: "grammar" | "clarity" | "professional" | "full";
      provider?: "gemini" | "openai" | "groq" | "ollama";
      apiKey?: string;
    };

    if (!html) {
      res.status(400).json({ error: "HTML é obrigatório." });
      return;
    }

    const options: AIEnhancementOptions = {
      enabled: true,
      mode,
      provider,
      apiKey: apiKey ?? process.env.GEMINI_API_KEY ?? process.env.OPENAI_API_KEY,
    };

    // Melhora o documento com IA
    const enhancedHtml = await enhanceDocumentWithAI(html, options);

    res.status(200).json({
      html: enhancedHtml,
      originalLength: html.length,
      enhancedLength: enhancedHtml.length,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao melhorar o HTML com IA.";
    res.status(400).json({ error: message });
  }
}

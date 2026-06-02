/**
 * Módulo centralizado de geração de PDF com Puppeteer
 * Consolidado de generate-pdf.ts e generate-pdf-from-html.ts
 */

import puppeteer, { Browser, Page } from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import { PDF_FOOTER_SVG, PDF_FOOTER_ICON_SVG } from "./svgAssets";

export type PdfLayout = "padrao" | "a4" | "apresentacao";

interface PdfGenerationOptions {
  html: string;
  layout?: PdfLayout;
}

/**
 * Configuração do Chromium para Puppeteer em ambientes serverless (Vercel)
 */
const PUPPETEER_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
];

/**
 * Inicializa o navegador Puppeteer com configuração de Vercel
 * Usa @sparticuz/chromium para compatibilidade com serverless
 */
export const launchBrowser = async (): Promise<Browser> => {
  return puppeteer.launch({
    args: [...chromium.args, ...PUPPETEER_ARGS],
    executablePath: await chromium.executablePath(),
    headless: true,
  });
};

/**
 * Gera PDF com layout A4 padrão (paginado com footer)
 */
const generateA4Pdf = async (page: Page): Promise<Uint8Array> => {
  const footerTemplate = `
    <div style="width:100%; height:100%; display:flex; align-items:flex-end; justify-content:center; padding-bottom:0px;">
      <div style="display:flex; align-items:center; justify-content:center;">
        ${PDF_FOOTER_SVG}
      </div>
    </div>`;

  return page.pdf({
    format: "A4",
    margin: { top: "0mm", bottom: "15mm", left: "0mm", right: "0mm" },
    printBackground: true,
    preferCSSPageSize: false,
    displayHeaderFooter: true,
    headerTemplate: "<div></div>",
    footerTemplate,
  });
};

/**
 * Gera PDF com layout Apresentação (16:9 widescreen)
 */
const generateApresentacaoPdf = async (page: Page): Promise<Uint8Array> => {
  return page.pdf({
    width: "13.333in",
    height: "7.5in",
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: "0.3in", bottom: "0.3in", left: "0.3in", right: "0.3in" },
  });
};

/**
 * Gera PDF com layout Padrão (sem paginação, página única contínua)
 */
const generatePadraoPdf = async (page: Page): Promise<Uint8Array> => {
  const totalHeightPx = await page.evaluate(() => {
    const body = document.body;
    const html = document.documentElement;

    body.style.height = "auto";
    html.style.height = "auto";
    body.style.overflow = "visible";
    html.style.overflow = "visible";

    return Math.max(
      body.scrollHeight,
      body.offsetHeight,
      html.clientHeight,
      html.scrollHeight,
      html.offsetHeight
    );
  });

  const widthPx = 794;
  const footerHeightPx = 59;
  const totalHeightWithFooter = totalHeightPx + footerHeightPx;

  return page.pdf({
    width: `${widthPx}px`,
    height: `${totalHeightWithFooter}px`,
    printBackground: true,
    preferCSSPageSize: false,
    scale: 1,
    margin: { top: "0mm", bottom: "0mm", left: "0mm", right: "0mm" },
    displayHeaderFooter: false,
    pageRanges: "1",
  });
};

/**
 * Gera PDF do HTML com layout especificado
 *
 * @param html - HTML do documento completo (com estilos e template aplicados)
 * @param layout - Tipo de layout: "padrao" (página única), "a4" (paginado), "apresentacao" (16:9)
 * @returns Buffer do PDF gerado
 * @throws Error se houver erro na geração
 */
export const generatePdf = async (
  html: string,
  layout: PdfLayout = "a4"
): Promise<Uint8Array> => {
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    let pdfBuffer: Uint8Array;

    if (layout === "a4") {
      pdfBuffer = await generateA4Pdf(page);
    } else if (layout === "apresentacao") {
      pdfBuffer = await generateApresentacaoPdf(page);
    } else {
      // "padrao"
      pdfBuffer = await generatePadraoPdf(page);
    }

    await page.close();
    return pdfBuffer;
  } finally {
    await browser.close();
  }
};

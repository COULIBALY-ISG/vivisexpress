import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

import { parseMenuCsv, type CsvMenuCategory, type CsvMenuItem } from "@/lib/menu-import-csv";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 20;

type ImportProgress = (message: string) => void;
type PdfLineItem = { x: number; y: number; text: string };
type PdfLine = { y: number; items: PdfLineItem[] };

const CATEGORY_LABELS = new Map<string, string>([
  ["burger", "Les Burgers"], ["burgers", "Les Burgers"], ["les burgers", "Les Burgers"],
  ["taco", "Les Tacos"], ["tacos", "Les Tacos"], ["les tacos", "Les Tacos"],
  ["shawarma", "Les Shawarmas"], ["shawarmas", "Les Shawarmas"], ["chawarma", "Les Shawarmas"],
  ["poulet pane", "Poulet pané"], ["shawarma pane", "Shawarma pané"],
  ["boulettes panees", "Boulettes de viande hachée panées"],
  ["plat", "Les Plats"], ["plats", "Les Plats"], ["les plats", "Les Plats"],
  ["plats cuisines", "Les Plats"],
  ["pate", "Les Pâtes"], ["pates", "Les Pâtes"], ["pates alimentaires", "Les Pâtes"],
  ["spaghetti", "Spaghetti"], ["tagliatelle", "Tagliatelle"],
  ["poulet frit et saute", "Poulet frit et sauté"],
  ["salade", "Les Salades"], ["salades", "Les Salades"],
  ["accompagnement", "Les Accompagnements"], ["accompagnements", "Les Accompagnements"],
  ["boisson", "Boissons"], ["boissons", "Boissons"], ["dessert", "Desserts"], ["desserts", "Desserts"],
]);

function normalizeCategory(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr-FR");
}

function isCsvFile(file: File) {
  return file.name.toLocaleLowerCase("fr-FR").endsWith(".csv") || file.type === "text/csv";
}

function isPdfFile(file: File) {
  return file.name.toLocaleLowerCase("fr-FR").endsWith(".pdf") || file.type === "application/pdf";
}

function cleanLine(value: string) {
  return value
    .replace(/^[\s•·*–—-]+/, "")
    .replace(/^\d{1,2}\s*[.)-]\s*/, "")
    .replace(/[\s.…·•:;|–—-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function categoryHeader(line: string) {
  const normalized = normalizeCategory(line).replace(/^(?:nos?|menu|les?)\s+/, "");
  const known = CATEGORY_LABELS.get(normalized);
  if (known) return known;

  if (!line.endsWith(":") || line.length > 80 || /\d/.test(line)) return null;
  return cleanLine(line);
}

function parsePriceLine(line: string): { name: string; price: number } | null {
  const currencyPrice = /(\d[\d\s.,'’]*\d|\d)\s*(?:fcfa|cfa|francs?|frs?|f(?:\s*cfa)?\b|₣)\s*$/i.exec(line);
  const plainPrice = currencyPrice ? null : /(?:^|[\s:])(\d(?:[\d\s.,'’]*\d)?)\s*$/.exec(line);
  const match = currencyPrice ?? plainPrice;
  if (!match) return null;

  const amount = match[1]?.replace(/\D/g, "") ?? "";
  if (!currencyPrice && amount.length < 3) return null;
  const price = Number(amount);
  if (!Number.isSafeInteger(price) || price < 0 || price > 10_000_000) return null;
  const name = cleanLine(line.slice(0, match.index));
  return { name, price };
}

function parseMenuText(text: string): CsvMenuCategory[] {
  const categories = new Map<string, CsvMenuCategory>();
  let currentCategoryName = "Les Plats";
  let pendingName = "";

  const addItem = (name: string, price: number) => {
    const cleanName = cleanLine(name);
    if (!cleanName || cleanName.length > 80) return;
    const key = normalizeCategory(currentCategoryName);
    let category = categories.get(key);
    if (!category) {
      if (categories.size >= 20) throw new Error("Le document contient trop de catégories (maximum 20). Sélectionnez un menu plus court.");
      category = { name: currentCategoryName.slice(0, 80), items: [] };
      categories.set(key, category);
    }
    if (category.items.length >= 60) throw new Error("Le document contient plus de 60 plats.");
    category.items.push({ name: cleanName, description: "", price } satisfies CsvMenuItem);
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const heading = categoryHeader(line);
    if (heading) {
      currentCategoryName = heading;
      pendingName = "";
      continue;
    }

    const parsed = parsePriceLine(line);
    if (parsed) {
      addItem(parsed.name || pendingName, parsed.price);
      pendingName = "";
      continue;
    }

    if (/^(?:tel|tél|contact|adresse|livraison|horaires|facebook|instagram|whatsapp)\b/i.test(line)) {
      pendingName = "";
      continue;
    }
    pendingName = pendingName && pendingName.length + line.length < 80
      ? `${pendingName} ${line}`
      : line;
  }

  const result = [...categories.values()].filter((category) => category.items.length > 0);
  const total = result.reduce((sum, category) => sum + category.items.length, 0);
  if (total < 1) {
    throw new Error("Aucun plat avec un prix n’a été reconnu. Choisissez un CSV ou un document net avec le nom des plats et les prix visibles.");
  }
  return result;
}

function pdfTextLines(items: unknown[]) {
  const positioned = items.flatMap((item): PdfLineItem[] => {
    if (!item || typeof item !== "object" || !("str" in item) || typeof item.str !== "string" || !item.str.trim()) return [];
    const textItem = item as { str: string; transform?: number[] };
    return [{ x: textItem.transform?.[4] ?? 0, y: textItem.transform?.[5] ?? 0, text: textItem.str.trim() }];
  }).sort((left, right) => right.y - left.y || left.x - right.x);
  const rows: PdfLine[] = [];

  for (const item of positioned) {
    const row = rows.find((candidate) => Math.abs(candidate.y - item.y) < 3);
    if (row) row.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }

  return rows
    .sort((left, right) => right.y - left.y)
    .map((row) => row.items.sort((left, right) => left.x - right.x).map((item) => item.text).join(" "))
    .join("\n");
}

async function getPdfDocument(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await loadingTask.promise;
  if (document.numPages > MAX_PDF_PAGES) {
    await loadingTask.destroy();
    throw new Error(`Le PDF contient ${document.numPages} pages. Importez un fichier de ${MAX_PDF_PAGES} pages maximum.`);
  }
  return { document, destroy: () => loadingTask.destroy() };
}

async function extractPdfText(file: File, onProgress: ImportProgress) {
  onProgress("Lecture du texte intégré au PDF…");
  const pdf = await getPdfDocument(file);
  const { document } = pdf;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    onProgress(`Lecture du PDF · page ${pageNumber}/${document.numPages}…`);
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(pdfTextLines(content.items));
  }
  return { ...pdf, text: pages.join("\n") };
}

async function recognizeDocument(file: File, onProgress: ImportProgress, pdf?: Awaited<ReturnType<typeof getPdfDocument>>) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("fra+eng", 1, {
    logger: (message) => {
      if (message.status === "recognizing text" && typeof message.progress === "number") {
        onProgress(`Lecture automatique du document · ${Math.round(message.progress * 100)} %…`);
      } else if (message.status.includes("language") || message.status.includes("core")) {
        onProgress("Préparation de la reconnaissance de texte…");
      }
    },
  });

  try {
    if (!pdf) {
      onProgress("Lecture automatique de la photo…");
      const { data } = await worker.recognize(file);
      return data.text;
    }

    const { document: pdfDocument } = pdf;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      onProgress(`Reconnaissance OCR · page ${pageNumber}/${pdfDocument.numPages}…`);
      const page = await pdfDocument.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Le navigateur ne peut pas préparer la page PDF pour la lecture automatique.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const { data } = await worker.recognize(canvas);
      pages.push(data.text);
      canvas.width = 0;
      canvas.height = 0;
    }
    return pages.join("\n");
  } finally {
    await worker.terminate();
  }
}

export async function parseMenuDocument(file: File, onProgress: ImportProgress): Promise<CsvMenuCategory[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Le fichier doit faire 20 Mo maximum.");
  if (isCsvFile(file)) {
    onProgress("Lecture du fichier CSV…");
    return parseMenuCsv(await file.text());
  }

  const isImage = file.type.startsWith("image/") || /\.(?:jpe?g|png|webp)$/i.test(file.name);
  if (!isImage && !isPdfFile(file)) throw new Error("Choisissez un CSV, un PDF ou une image JPG, PNG ou WebP.");

  if (isPdfFile(file)) {
    const { document, destroy, text } = await extractPdfText(file, onProgress);
    try {
      try {
        return parseMenuText(text);
      } catch {
        onProgress("PDF scanné détecté · reconnaissance automatique…");
        const recognizedText = await recognizeDocument(file, onProgress, { document, destroy });
        return parseMenuText(recognizedText);
      }
    } finally {
      await destroy();
    }
  }

  onProgress("Reconnaissance automatique du menu…");
  return parseMenuText(await recognizeDocument(file, onProgress));
}

export type CsvMenuItem = {
  name: string;
  description: string;
  price: number;
};

export type CsvMenuCategory = {
  name: string;
  items: CsvMenuItem[];
};

function parseRows(source: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && character === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("Le CSV contient un guillemet qui n’est pas fermé.");
  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

function countSeparators(line: string, delimiter: string) {
  let quoted = false;
  let count = 0;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (quoted && line[index + 1] === '"') index += 1;
      else quoted = !quoted;
    } else if (!quoted && line[index] === delimiter) count += 1;
  }
  return count;
}

function normalizeHeader(header: string) {
  return header.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function parsePrice(raw: string, rowNumber: number) {
  const normalized = raw.trim().replace(/\s/g, "").replace(/(?:fcfa|cfa|₣)/gi, "");
  if (!/^\d+(?:[.,]\d{3})*$/.test(normalized)) {
    throw new Error(`Prix manquant ou invalide à la ligne ${rowNumber}. Indiquez un montant entier en FCFA.`);
  }
  const price = Number(normalized.replace(/[.,]/g, ""));
  if (!Number.isSafeInteger(price) || price > 10_000_000) {
    throw new Error(`Prix invalide à la ligne ${rowNumber}. Indiquez un montant en FCFA.`);
  }
  return price;
}

export function parseMenuCsv(sourceText: string): CsvMenuCategory[] {
  const source = sourceText.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [";", ",", "\t"].sort((left, right) => countSeparators(firstLine, right) - countSeparators(firstLine, left))[0] ?? ";";
  const rows = parseRows(source, delimiter);
  const firstRow = rows[0];
  if (!firstRow) throw new Error("Le CSV est vide.");

  const header = firstRow.map(normalizeHeader);
  const findColumn = (aliases: string[]) => header.findIndex((value) => aliases.includes(value));
  const categoryColumn = findColumn(["categorie", "category", "rubrique"]);
  const nameColumn = findColumn(["plat", "nom", "nom du plat", "produit", "article"]);
  const descriptionColumn = findColumn(["description", "details"]);
  const priceColumn = findColumn(["prix", "prix fcfa", "montant", "price"]);
  const hasHeader = categoryColumn >= 0 && nameColumn >= 0 && priceColumn >= 0;
  if (!hasHeader && firstRow.length < 3) {
    throw new Error("En-têtes CSV requis : catégorie;plat;prix (description facultative). Sans en-tête, gardez catégorie;plat;prix dans cet ordre.");
  }

  const columns = hasHeader
    ? { category: categoryColumn, name: nameColumn, description: descriptionColumn, price: priceColumn, firstDataRow: 1 }
    : {
        category: 0,
        name: 1,
        description: firstRow.length >= 4 ? 2 : -1,
        price: firstRow.length >= 4 ? 3 : 2,
        firstDataRow: 0,
      };
  const categories: CsvMenuCategory[] = [];
  const categoryLookup = new Map<string, CsvMenuCategory>();

  rows.slice(columns.firstDataRow).forEach((row, index) => {
    const rowNumber = columns.firstDataRow + index + 1;
    const categoryName = row[columns.category]?.trim() ?? "";
    const name = row[columns.name]?.trim() ?? "";
    const description = columns.description >= 0 ? row[columns.description]?.trim() ?? "" : "";
    const rawPrice = row[columns.price]?.trim() ?? "";
    if (!categoryName || !name) throw new Error(`Catégorie ou nom de plat manquant à la ligne ${rowNumber}.`);
    if (name.length > 80 || description.length > 500 || categoryName.length > 80) {
      throw new Error(`Un texte dépasse la longueur autorisée à la ligne ${rowNumber}.`);
    }
    let category = categoryLookup.get(categoryName.toLocaleLowerCase("fr-FR"));
    if (!category) {
      category = { name: categoryName, items: [] };
      categoryLookup.set(categoryName.toLocaleLowerCase("fr-FR"), category);
      categories.push(category);
    }
    category.items.push({ name, description, price: parsePrice(rawPrice, rowNumber) });
  });

  const itemCount = categories.reduce((sum, category) => sum + category.items.length, 0);
  if (!categories.length || categories.length > 20) throw new Error("Le menu doit contenir entre 1 et 20 catégories.");
  if (itemCount > 60) throw new Error("Le menu ne peut pas contenir plus de 60 plats par import.");
  return categories;
}

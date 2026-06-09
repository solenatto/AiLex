import * as XLSX from "xlsx";
import { ImportRow } from "@/shared/types/wordbook";

// Column name mappings (lowercase)
const WORD_COLUMNS = ["word", "单词", "词汇", "词汇原形", "输入词汇"];
const TAGS_COLUMNS = ["tags", "标签"];
const NOTE_COLUMNS = ["note", "笔记"];

function getValue(obj: Record<string, string>, columns: string[]): string | undefined {
  for (const col of columns) {
    const val = obj[col];
    if (val && val.trim()) return val.trim();
  }
  return undefined;
}

export function parseExcelFile(file: File): Promise<ImportRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          firstSheet,
          { header: 1, defval: "" }
        );

        if (jsonData.length < 2) {
          resolve([]);
          return;
        }

        const headers = (jsonData[0] as unknown as string[]).map((h) =>
          String(h).toLowerCase().trim()
        );
        const rows: ImportRow[] = [];

        for (let i = 1; i < jsonData.length; i++) {
          const row = jsonData[i] as unknown as string[];
          const obj: Record<string, string> = {};
          for (let j = 0; j < headers.length; j++) {
            obj[headers[j]] = String(row[j] ?? "").trim();
          }

          const word = getValue(obj, WORD_COLUMNS);
          if (!word) continue;

          rows.push({
            word,
            tags: getValue(obj, TAGS_COLUMNS),
            note: getValue(obj, NOTE_COLUMNS),
          });
        }

        resolve(rows);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });
}

export function parseCsvFile(file: File): Promise<ImportRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const lines = text.split(/\r?\n/).filter((l) => l.trim());
        if (lines.length < 2) {
          resolve([]);
          return;
        }

        const headers = parseCsvLine(lines[0]).map((h) =>
          h.toLowerCase().trim()
        );
        const rows: ImportRow[] = [];

        for (let i = 1; i < lines.length; i++) {
          const values = parseCsvLine(lines[i]);
          const obj: Record<string, string> = {};
          for (let j = 0; j < headers.length; j++) {
            obj[headers[j]] = values[j] ?? "";
          }

          const word = getValue(obj, WORD_COLUMNS);
          if (!word) continue;

          rows.push({
            word,
            tags: getValue(obj, TAGS_COLUMNS),
            note: getValue(obj, NOTE_COLUMNS),
          });
        }

        resolve(rows);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

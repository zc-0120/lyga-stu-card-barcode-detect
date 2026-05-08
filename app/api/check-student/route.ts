import { NextResponse } from "next/server";

export const runtime = "edge";

const SHEET_ID = "1mmTbmbKZpLsnVMPlQ-yCcDpo2557BqFIZ0OJsVNy9xo";
const SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv`;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const studentId = url.searchParams.get("id")?.trim();

  if (!studentId) {
    return NextResponse.json({ error: "Missing student id" }, { status: 400 });
  }

  try {
    const response = await fetch(SHEET_CSV_URL, { cache: "no-store" });

    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            "Unable to read Google Sheet. Please make sure link sharing allows anyone with the link to view.",
        },
        { status: 502 },
      );
    }

    const csv = await response.text();
    const rows = parseCsv(csv);
    const normalizedStudentId = normalizeCell(studentId);
    const exists = rows.some((row) =>
      row.some((cell) => normalizeCell(cell) === normalizedStudentId),
    );

    return NextResponse.json({ studentId, exists });
  } catch {
    return NextResponse.json(
      { error: "Unable to check Google Sheet right now." },
      { status: 500 },
    );
  }
}

function normalizeCell(value: string) {
  return value.trim();
}

function parseCsv(csv: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    const nextChar = csv[index + 1];

    if (char === '"' && inQuotes && nextChar === '"') {
      cell += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }

      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  row.push(cell);
  rows.push(row);

  return rows;
}

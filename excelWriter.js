/**
 * Writes one or more summaries to a styled Excel file using ExcelJS.
 * Each summary gets its own sheet (named after the source file).
 */

"use strict";

const ExcelJS = require("exceljs");
const { BIN_LABELS, FALL_LABELS, RISE_LABELS, COL_DISTRICT } = require("./processor");

const NAVY      = "FF1F4E78";
const FALL_DARK = "FFC0392B";
const RISE_DARK = "FF1E8449";
const FALL_LIGHT= "FFF9D6D2";
const RISE_LIGHT= "FFD5F1DE";
const BASE_LIGHT= "FFDCE6F1";
const WHITE     = "FFFFFFFF";
const GREY_BAND = "FFF2F2F2";

const PCT_LABELS = BIN_LABELS.map(l => `${l} (%)`);

const FINAL_COLS = [
  "SN", COL_DISTRICT, "Total Well Analysed",
  ...BIN_LABELS,
  ...PCT_LABELS,
  "Total Fall", "Total Rise",
];

const colIdx = Object.fromEntries(FINAL_COLS.map((c, i) => [c, i + 1]));

const FALL_COUNT_COLS = FALL_LABELS.map(l => colIdx[l]);
const RISE_COUNT_COLS = RISE_LABELS.map(l => colIdx[l]);
const FALL_PCT_COLS   = FALL_LABELS.map(l => colIdx[`${l} (%)`]);
const RISE_PCT_COLS   = RISE_LABELS.map(l => colIdx[`${l} (%)`]);
const TOTAL_FALL_COL  = colIdx["Total Fall"];
const TOTAL_RISE_COL  = colIdx["Total Rise"];

function fillStyle(argbColor) {
  return { type: "pattern", pattern: "solid", fgColor: { argb: argbColor } };
}
function borderStyle() {
  const s = { style: "thin", color: { argb: "FFB7B7B7" } };
  return { top: s, bottom: s, left: s, right: s };
}
function applyAlignment(cell, horiz = "center") {
  cell.alignment = { horizontal: horiz, vertical: "middle", wrapText: true };
}

/** Write one summary into an existing worksheet */
function fillSheet(ws, summary) {
  const lastDataRow = summary.length + 2;

  // Row 1: group headers
  const groups = [
    { col: 4,  span: 3, label: "FALL (m)", dark: FALL_DARK },
    { col: 7,  span: 3, label: "RISE (m)", dark: RISE_DARK },
    { col: 10, span: 3, label: "FALL %",   dark: FALL_DARK },
    { col: 13, span: 3, label: "RISE %",   dark: RISE_DARK },
  ];
  for (const g of groups) {
    ws.mergeCells(1, g.col, 1, g.col + g.span - 1);
    const c = ws.getCell(1, g.col);
    c.value = g.label;
    c.fill  = fillStyle(g.dark);
    c.font  = { bold: true, color: { argb: WHITE }, size: 11 };
    applyAlignment(c);
  }

  // Single-col merged headers
  for (const col of [1, 2, 3, 16, 17]) {
    ws.mergeCells(1, col, 2, col);
    const c = ws.getCell(1, col);
    c.value = FINAL_COLS[col - 1];
    c.fill  = fillStyle(NAVY);
    c.font  = { bold: true, color: { argb: WHITE }, size: 11 };
    applyAlignment(c);
  }
  ws.getRow(1).height = 20;

  // Row 2: column sub-headers
  ws.getRow(2).height = 30;
  for (let col = 1; col <= FINAL_COLS.length; col++) {
    if ([1, 2, 3, 16, 17].includes(col)) continue;
    const c = ws.getCell(2, col);
    c.value = FINAL_COLS[col - 1];
    c.font  = { bold: true, size: 10 };
    applyAlignment(c);
    if (FALL_COUNT_COLS.includes(col) || FALL_PCT_COLS.includes(col)) {
      c.fill = fillStyle(FALL_LIGHT);
    } else if (RISE_COUNT_COLS.includes(col) || RISE_PCT_COLS.includes(col)) {
      c.fill = fillStyle(RISE_LIGHT);
    } else {
      c.fill = fillStyle(BASE_LIGHT);
    }
  }

  // Data rows
  for (let i = 0; i < summary.length; i++) {
    const rowNum  = i + 3;
    const rowData = summary[i];
    const isBand  = rowNum % 2 === 0;
    for (let col = 1; col <= FINAL_COLS.length; col++) {
      const key = FINAL_COLS[col - 1];
      const c   = ws.getCell(rowNum, col);
      c.value   = rowData[key] ?? 0;
      c.border  = borderStyle();
      applyAlignment(c, "center");
      if (FALL_COUNT_COLS.includes(col) || FALL_PCT_COLS.includes(col)) {
        c.fill = fillStyle(FALL_LIGHT);
      } else if (RISE_COUNT_COLS.includes(col) || RISE_PCT_COLS.includes(col)) {
        c.fill = fillStyle(RISE_LIGHT);
      } else if (col === TOTAL_FALL_COL) {
        c.fill = fillStyle(FALL_DARK);
        c.font = { bold: true, color: { argb: WHITE } };
      } else if (col === TOTAL_RISE_COL) {
        c.fill = fillStyle(RISE_DARK);
        c.font = { bold: true, color: { argb: WHITE } };
      } else {
        c.fill = fillStyle(isBand ? GREY_BAND : WHITE);
      }
    }
  }

  // Column widths
  for (let col = 1; col <= FINAL_COLS.length; col++) {
    let maxLen = FINAL_COLS[col - 1].length;
    for (let row = 3; row <= lastDataRow; row++) {
      const v = ws.getCell(row, col).value;
      if (v != null) maxLen = Math.max(maxLen, String(v).length);
    }
    ws.getColumn(col).width = Math.max(9, maxLen + 2);
  }

  // Freeze panes at D3
  ws.views = [{ state: "frozen", xSplit: 3, ySplit: 2 }];

  // Pie helper data below table
  const totalFall = summary.reduce((s, r) => s + r["Total Fall"], 0);
  const totalRise = summary.reduce((s, r) => s + r["Total Rise"], 0);
  const pieRow = lastDataRow + 3;
  ws.getCell(pieRow,     16).value = "Total Fall";
  ws.getCell(pieRow,     17).value = "Total Rise";
  ws.getCell(pieRow + 1, 16).value = totalFall;
  ws.getCell(pieRow + 1, 17).value = totalRise;
}

/**
 * sheets: array of { sheetName: string, summary: array }
 * Returns a Buffer containing the .xlsx file (no disk I/O).
 */
async function writeSummaryToBuffer(sheets) {
  const wb = new ExcelJS.Workbook();
  for (const { sheetName, summary } of sheets) {
    const ws = wb.addWorksheet(sheetName);
    fillSheet(ws, summary);
  }
  return wb.xlsx.writeBuffer();
}

/**
 * sheets: array of { sheetName: string, summary: array }
 * outPath: destination .xlsx file path
 */
async function writeSummaryMulti(sheets, outPath) {
  const wb = new ExcelJS.Workbook();
  for (const { sheetName, summary } of sheets) {
    const ws = wb.addWorksheet(sheetName);
    fillSheet(ws, summary);
  }
  await wb.xlsx.writeFile(outPath);
}

// Backwards-compat single-sheet wrapper
async function writeSummary(summary, outPath) {
  return writeSummaryMulti([{ sheetName: "Summary", summary }], outPath);
}

module.exports = { writeSummary, writeSummaryMulti, writeSummaryToBuffer };

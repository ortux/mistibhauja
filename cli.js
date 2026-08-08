/**
 * CLI: node cli.js [input.xlsx] [output.xlsx]
 * Mirrors: python well_fall_rise_summary.py input.xlsx output.xlsx
 */

"use strict";

const path = require("path");
const XLSX = require("xlsx");
const { buildSummary } = require("./processor");
const { writeSummary } = require("./excelWriter");

async function main() {
  const inPath  = process.argv[2] || null;
  const outPath = process.argv[3] || "summary_output.xlsx";

  let rows;

  if (inPath) {
    const wb = XLSX.readFile(inPath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(ws, { defval: "" });
    // Trim column names
    rows = rows.map(r => {
      const cleaned = {};
      for (const [k, v] of Object.entries(r)) cleaned[k.trim()] = v;
      return cleaned;
    });
  } else {
    console.log("No input file given — running on embedded sample data.");
    rows = SAMPLE_DATA;
  }

  const summary = buildSummary(rows);
  await writeSummary(summary, outPath);

  console.log(`\nSummary written to: ${outPath}\n`);
  console.table(summary);
}

// Embedded sample (same 10 rows as Python version)
const SAMPLE_DATA = [
  { "District Name": "Gumla",    "May-25": 0.46, "Aug 25 (mbgl)": 0.42 },
  { "District Name": "Dhanbad",  "May-25": 0.97, "Aug 25 (mbgl)": 0.85 },
  { "District Name": "Bokaro",   "May-25": 1.84, "Aug 25 (mbgl)": 1.70 },
  { "District Name": "Giridih",  "May-25": 5.57, "Aug 25 (mbgl)": 5.40 },
  { "District Name": "Bokaro",   "May-25": 1.41, "Aug 25 (mbgl)": 1.19 },
  { "District Name": "Dhanbad",  "May-25": 1.16, "Aug 25 (mbgl)": 0.80 },
  { "District Name": "Dhanbad",  "May-25": 1.40, "Aug 25 (mbgl)": 1.04 },
  { "District Name": "Lohardaga","May-25": 1.00, "Aug 25 (mbgl)": 0.60 },
  { "District Name": "Deoghar",  "May-25": 1.80, "Aug 25 (mbgl)": 1.40 },
  { "District Name": "Dhanbad",  "May-25": 2.58, "Aug 25 (mbgl)": 2.13 },
];

main().catch(err => { console.error(err); process.exit(1); });

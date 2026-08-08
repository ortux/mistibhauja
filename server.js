/**
 * Express server for the Well Fall/Rise Summary web UI.
 *
 * POST /process   — accepts xlsx/csv uploads, returns JSON summary
 * POST /download  — accepts the same files + outputName, streams back the .xlsx
 *
 * Vercel-ready:
 *  - multer memoryStorage  (no disk writes)
 *  - xlsx built to Buffer  (no disk writes)
 *  - stateless: no in-memory file references between requests
 *  - module.exports = app  for @vercel/node
 */

"use strict";

const express  = require("express");
const multer   = require("multer");
const path     = require("path");
const XLSX     = require("xlsx");
const { buildSummary }                       = require("./processor");
const { writeSummaryToBuffer, writeSummaryMulti } = require("./excelWriter");

const app    = express();
const upload = multer({ storage: multer.memoryStorage() });

// Static assets served by Vercel CDN from /public; express.static() is ignored on Vercel.

function readRowsFromBuffer(buffer) {
  const wb   = XLSX.read(buffer, { type: "buffer" });
  const ws   = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: "" });
  return rows.map(r => {
    const cleaned = {};
    for (const [k, v] of Object.entries(r)) cleaned[k.trim()] = v;
    return cleaned;
  });
}

function buildSheets(files) {
  if (files && files.length > 0) {
    return files.map(f => {
      const rows      = readRowsFromBuffer(f.buffer);
      const summary   = buildSummary(rows);
      const sheetName = path.basename(f.originalname, path.extname(f.originalname)).slice(0, 31);
      return { sheetName, summary };
    });
  }
  return [{ sheetName: "Sample", summary: buildSummary(SAMPLE_DATA) }];
}

// Returns JSON summary for UI rendering
app.post("/process", upload.array("files"), async (req, res) => {
  try {
    const sheets = buildSheets(req.files);
    res.json({ ok: true, sheets: sheets.map(s => ({ sheetName: s.sheetName, summary: s.summary })) });
  } catch (err) {
    console.error(err);
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Streams the generated .xlsx file — stateless, regenerates from uploaded data
app.post("/download", upload.array("files"), async (req, res) => {
  try {
    const rawName = (req.body.outputName || "").trim().replace(/\.xlsx$/i, "") || "well_fall_rise_summary";
    const safeOut = rawName.replace(/[^a-zA-Z0-9_\-\s]/g, "_");
    const sheets  = buildSheets(req.files);
    const buffer  = await writeSummaryToBuffer(sheets);

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safeOut}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error(err);
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Export for Vercel
module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running → http://localhost:${PORT}`));
}

// Sample data
const SAMPLE_DATA = [
  { "District Name": "Gumla",     "May-25": 0.46, "Aug 25 (mbgl)": 0.42 },
  { "District Name": "Dhanbad",   "May-25": 0.97, "Aug 25 (mbgl)": 0.85 },
  { "District Name": "Bokaro",    "May-25": 1.84, "Aug 25 (mbgl)": 1.70 },
  { "District Name": "Giridih",   "May-25": 5.57, "Aug 25 (mbgl)": 5.40 },
  { "District Name": "Bokaro",    "May-25": 1.41, "Aug 25 (mbgl)": 1.19 },
  { "District Name": "Dhanbad",   "May-25": 1.16, "Aug 25 (mbgl)": 0.80 },
  { "District Name": "Dhanbad",   "May-25": 1.40, "Aug 25 (mbgl)": 1.04 },
  { "District Name": "Lohardaga", "May-25": 1.00, "Aug 25 (mbgl)": 0.60 },
  { "District Name": "Deoghar",   "May-25": 1.80, "Aug 25 (mbgl)": 1.40 },
  { "District Name": "Dhanbad",   "May-25": 2.58, "Aug 25 (mbgl)": 2.13 },
];

/**
 * Core logic: binning + summary table (mirrors well_fall_rise_summary.py)
 *
 * Convention:
 *   SF = May_25 - Aug_25
 *   SF > 0 → Rise,  SF < 0 → Fall
 *
 * Bins (metres): <-4 | -4 to -2 | -2 to 0 | 0 to 2 | 2 to 4 | >4
 */

"use strict";

const BIN_LABELS = ["<-4", "-4 to -2", "-2 to 0", "0 to 2", "2 to 4", ">4"];
const FALL_LABELS = ["<-4", "-4 to -2", "-2 to 0"];
const RISE_LABELS = ["0 to 2", "2 to 4", ">4"];

const COL_DISTRICT = "District Name";
const COL_MAY = "May-25";
const COL_AUG = "Aug 25 (mbgl)";
const COL_SF = "SF";

/** Assign a bin label to a single SF value */
function getBin(sf) {
  if (sf <= -4) return "<-4";
  if (sf <= -2) return "-4 to -2";
  if (sf <= 0)  return "-2 to 0";
  if (sf <= 2)  return "0 to 2";
  if (sf <= 4)  return "2 to 4";
  return ">4";
}

/**
 * rows: array of plain objects (one per well)
 * Returns array of summary row objects.
 */
function buildSummary(rows) {
  // Ensure SF column
  rows = rows.map(r => {
    const row = { ...r };
    if (row[COL_SF] == null || row[COL_SF] === "") {
      const may = parseFloat(row[COL_MAY]);
      const aug = parseFloat(row[COL_AUG]);
      if (isNaN(may) || isNaN(aug)) {
        throw new Error(`Row missing '${COL_SF}' or valid '${COL_MAY}'/'${COL_AUG}' columns.`);
      }
      row[COL_SF] = may - aug;
    } else {
      row[COL_SF] = parseFloat(row[COL_SF]);
    }
    return row;
  });

  // Group by district
  const districtMap = {};
  for (const row of rows) {
    const d = (row[COL_DISTRICT] || "Unknown").trim();
    if (!districtMap[d]) districtMap[d] = [];
    districtMap[d].push(row);
  }

  const districts = Object.keys(districtMap).sort();

  const summary = [];
  let sn = 1;

  for (const district of districts) {
    const wells = districtMap[district];
    const counts = Object.fromEntries(BIN_LABELS.map(l => [l, 0]));

    for (const w of wells) {
      const bin = getBin(w[COL_SF]);
      counts[bin]++;
    }

    const total = wells.length;
    const pct = {};
    for (const l of BIN_LABELS) {
      pct[`${l} (%)`] = total > 0 ? +((counts[l] / total) * 100).toFixed(2) : 0;
    }

    const totalFall = FALL_LABELS.reduce((s, l) => s + counts[l], 0);
    const totalRise = RISE_LABELS.reduce((s, l) => s + counts[l], 0);

    summary.push({
      SN: sn++,
      [COL_DISTRICT]: district,
      "Total Well Analysed": total,
      ...counts,
      ...pct,
      "Total Fall": totalFall,
      "Total Rise": totalRise,
    });
  }

  return summary;
}

module.exports = { buildSummary, BIN_LABELS, FALL_LABELS, RISE_LABELS, COL_DISTRICT };

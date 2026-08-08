"""
Well-level Fall/Rise Summary Generator
=======================================

Converts a raw groundwater-level dataset (one row per well, with a
Seasonal Fluctuation value 'SF' = May-25 level minus Aug-25 level) into
a district-wise summary table showing how many wells fall in each
Fall/Rise class, both as counts and as percentages, plus Total Fall
and Total Rise counts per district.

Convention used (matches the sample data supplied):
    SF = May_25 - Aug_25
    SF > 0  -> water level ROSE  from May to Aug   (depth decreased) -> "Rise"
    SF < 0  -> water level FELL  from May to Aug   (depth increased) -> "Fall"

Bin classes (in metres):
    Fall side : <-4 , -4 to -2 , -2 to 0
    Rise side : 0 to 2 , 2 to 4 , >4

Usage
-----
    python well_fall_rise_summary.py input.xlsx output.xlsx
    python well_fall_rise_summary.py input.csv  output.xlsx

If no arguments are given, the script runs on the sample data
embedded below (the 10 rows supplied) and writes 'summary_output.xlsx'
in the current directory, so you can see exactly how it works.
"""

import sys
import pandas as pd
import numpy as np

# --------------------------------------------------------------------------
# 1. CONFIGURATION
# --------------------------------------------------------------------------

# Bin edges and matching labels (order matters: Fall classes first, then Rise)
BIN_EDGES = [-np.inf, -4, -2, 0, 2, 4, np.inf]
BIN_LABELS = ["<-4", "-4 to -2", "-2 to 0", "0 to 2", "2 to 4", ">4"]

FALL_LABELS = ["<-4", "-4 to -2", "-2 to 0"]
RISE_LABELS = ["0 to 2", "2 to 4", ">4"]

# NOTE: District list is no longer hardcoded — it is picked up automatically
# from whichever districts appear in the input file (see main() below).

# Column names as they appear (or may appear) in the raw input file
COL_DISTRICT = "District Name"
COL_MAY = "May-25"
COL_AUG = "Aug 25 (mbgl)"
COL_SF = "SF"

# --------------------------------------------------------------------------
# 2. SAMPLE DATA (the 10 rows given in the question) - used only when the
#    script is run without an input file argument.
# --------------------------------------------------------------------------

SAMPLE_DATA = [
    ["Gumla", "Kasir", 23.05950, 84.33870, 0.24, 2.42, 0.7, 0.46, 0.42],
    ["Dhanbad", "Kanchandih", 23.77280, 86.74390, 0.43, 8.57, 3, 0.97, 0.85],
    ["Bokaro", "Dhori 5 No", 23.76814, 85.99602, 0.5, 5.7, 2.43, 1.84, 1.7],
    ["Giridih", "Sahapur", 24.65430, 85.89130, 0.7, 6.3, 4, 5.57, 5.4],
    ["Bokaro", "Bokaro Rly Station", 23.658718, 86.083494, 0.81, 4.93, 1.08, 1.41, 1.19],
    ["Dhanbad", "Jharia", 23.74190, 86.41170, 0.9, 10.72, 1.93, 1.16, 0.8],
    ["Dhanbad", "Nirsa", 23.78620, 86.70680, 0.5, 15.3, 1.56, 1.4, 1.04],
    ["Lohardaga", "Kekrang", 23.51539, 84.59329, 0.3, 1.8, 2.1, 1, 0.6],
    ["Deoghar", "Dewan Dumariya", 24.22793, 86.79122, 0.8, 8, 4.6, 1.8, 1.4],
    ["Dhanbad", "Chirkunda", 23.73777, 86.79969, 0.42, 12.3, 1, 2.58, 2.13],
]

SAMPLE_COLUMNS = [
    COL_DISTRICT, "SITE_NAME", "Latitude", "Longitude", "MP", "DEPTH",
    "Dia", COL_MAY, COL_AUG,
]


# --------------------------------------------------------------------------
# 3. CORE LOGIC
# --------------------------------------------------------------------------

def load_input(path: str) -> pd.DataFrame:
    """Read the raw well-level file (csv/xlsx) into a DataFrame."""
    if path.lower().endswith(".csv"):
        df = pd.read_csv(path)
    else:
        df = pd.read_excel(path)
    df.columns = [str(c).strip() for c in df.columns]
    return df


def ensure_sf_column(df: pd.DataFrame) -> pd.DataFrame:
    """Make sure an 'SF' column exists; compute it from May/Aug if missing."""
    df = df.copy()
    if COL_SF not in df.columns:
        if COL_MAY not in df.columns or COL_AUG not in df.columns:
            raise ValueError(
                f"Input must contain either an '{COL_SF}' column, or both "
                f"'{COL_MAY}' and '{COL_AUG}' columns to compute it."
            )
        df[COL_SF] = df[COL_MAY] - df[COL_AUG]
    return df


def bin_sf(df: pd.DataFrame) -> pd.DataFrame:
    """Add a 'Bin' column classifying each well's SF value."""
    df = df.copy()
    df["Bin"] = pd.cut(df[COL_SF], bins=BIN_EDGES, labels=BIN_LABELS, right=True)
    return df


def build_summary(df: pd.DataFrame, district_order=None) -> pd.DataFrame:
    """
    Build the district-wise summary table:
    counts per bin, % per bin, Total Fall, Total Rise.
    """
    df = ensure_sf_column(df)
    df = bin_sf(df)

    # counts per district per bin
    counts = (
        df.groupby([COL_DISTRICT, "Bin"], observed=False)
        .size()
        .unstack(fill_value=0)
        .reindex(columns=BIN_LABELS, fill_value=0)
    )

    total_wells = counts.sum(axis=1)

    # percentages per bin (guard against divide-by-zero)
    pct = counts.div(total_wells.replace(0, np.nan), axis=0) * 100
    pct = pct.fillna(0).round(2)
    pct.columns = [f"{c} (%)" for c in BIN_LABELS]

    total_fall = counts[FALL_LABELS].sum(axis=1)
    total_rise = counts[RISE_LABELS].sum(axis=1)

    summary = pd.concat([counts, pct], axis=1)
    summary["Total Well Analysed"] = total_wells
    summary["Total Fall"] = total_fall
    summary["Total Rise"] = total_rise

    # order districts
    if district_order:
        summary = summary.reindex(district_order, fill_value=0)
    summary.index.name = COL_DISTRICT
    summary = summary.reset_index()
    summary.insert(0, "SN", range(1, len(summary) + 1))

    # final column order matching the requested template
    final_cols = (
        ["SN", COL_DISTRICT, "Total Well Analysed"]
        + BIN_LABELS
        + [f"{c} (%)" for c in BIN_LABELS]
        + ["Total Fall", "Total Rise"]
    )
    return summary[final_cols]


def save_summary(summary: pd.DataFrame, out_path: str) -> None:
    """
    Write the summary to Excel with:
      - a two-row grouped header (Fall / Rise), colour-coded
      - colour-coded Fall (red tones) vs Rise (green tones) data columns
      - a 3-colour heat scale on the percentage columns
      - a clustered bar chart: Total Fall vs Total Rise per district
      - a pie chart: overall Fall vs Rise split across all districts
    """
    from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.formatting.rule import ColorScaleRule
    from openpyxl.chart import BarChart, PieChart, Reference
    from openpyxl.chart.label import DataLabelList
    from openpyxl.drawing.fill import PatternFillProperties, ColorChoice
    from openpyxl.chart.marker import DataPoint

    with pd.ExcelWriter(out_path, engine="openpyxl") as writer:
        summary.to_excel(writer, sheet_name="Summary", index=False, startrow=1)
        ws = writer.sheets["Summary"]

        n_cols = summary.shape[1]
        last_row = summary.shape[0] + 2  # +1 header row, +1 group row, 1-indexed

        # ---------------------------------------------------------------
        # Colour palette
        # ---------------------------------------------------------------
        NAVY = "1F4E78"        # title/group header
        FALL_DARK = "C0392B"   # fall header text/fill
        RISE_DARK = "1E8449"   # rise header text/fill
        FALL_LIGHT = "F9D6D2"  # fall data cell fill
        RISE_LIGHT = "D5F1DE"  # rise data cell fill
        BASE_LIGHT = "DCE6F1"  # SN/District/Total Wells fill
        WHITE = "FFFFFF"

        thin = Side(style="thin", color="B7B7B7")
        border = Border(left=thin, right=thin, top=thin, bottom=thin)

        # ---------------------------------------------------------------
        # Group header row (row 1): Fall / Rise / Fall % / Rise %
        # ---------------------------------------------------------------
        ws.cell(row=1, column=4, value="FALL (m)")
        ws.cell(row=1, column=7, value="RISE (m)")
        ws.cell(row=1, column=10, value="FALL %")
        ws.cell(row=1, column=13, value="RISE %")

        ws.merge_cells(start_row=1, start_column=4, end_row=1, end_column=6)
        ws.merge_cells(start_row=1, start_column=7, end_row=1, end_column=9)
        ws.merge_cells(start_row=1, start_column=10, end_row=1, end_column=12)
        ws.merge_cells(start_row=1, start_column=13, end_row=1, end_column=15)

        for col in (4, 5, 6, 10, 11, 12):
            ws.cell(row=1, column=col).fill = PatternFill("solid", fgColor=FALL_DARK)
            ws.cell(row=1, column=col).font = Font(bold=True, color=WHITE, size=11)
        for col in (7, 8, 9, 13, 14, 15):
            ws.cell(row=1, column=col).fill = PatternFill("solid", fgColor=RISE_DARK)
            ws.cell(row=1, column=col).font = Font(bold=True, color=WHITE, size=11)

        # vertically-merged single-column headers: SN, District, Total Wells, Total Fall, Total Rise
        for col in (1, 2, 3, 16, 17):
            header_text = summary.columns[col - 1]
            ws.cell(row=1, column=col, value=header_text)
            ws.merge_cells(start_row=1, end_row=2, start_column=col, end_column=col)
            ws.cell(row=1, column=col).fill = PatternFill("solid", fgColor=NAVY)
            ws.cell(row=1, column=col).font = Font(bold=True, color=WHITE, size=11)

        for col in range(1, n_cols + 1):
            c = ws.cell(row=1, column=col)
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

        # ---------------------------------------------------------------
        # Column-name row (row 2)
        # ---------------------------------------------------------------
        for col in range(1, n_cols + 1):
            c = ws.cell(row=2, column=col)
            c.font = Font(bold=True, size=10)
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            if col in (4, 5, 6, 10, 11, 12):
                c.fill = PatternFill("solid", fgColor=FALL_LIGHT)
            elif col in (7, 8, 9, 13, 14, 15):
                c.fill = PatternFill("solid", fgColor=RISE_LIGHT)
            else:
                c.fill = PatternFill("solid", fgColor=BASE_LIGHT)

        # ---------------------------------------------------------------
        # Data rows: colour-code Fall vs Rise columns, banded row shading
        # ---------------------------------------------------------------
        for r in range(3, last_row + 1):
            band = PatternFill("solid", fgColor="F2F2F2") if r % 2 == 0 else PatternFill("solid", fgColor=WHITE)
            for col in range(1, n_cols + 1):
                cell = ws.cell(row=r, column=col)
                cell.border = border
                cell.alignment = Alignment(horizontal="center")
                if col in (4, 5, 6, 10, 11, 12):
                    cell.fill = PatternFill("solid", fgColor=FALL_LIGHT)
                elif col in (7, 8, 9, 13, 14, 15):
                    cell.fill = PatternFill("solid", fgColor=RISE_LIGHT)
                elif col == 16:
                    cell.fill = PatternFill("solid", fgColor=FALL_DARK)
                    cell.font = Font(bold=True, color=WHITE)
                elif col == 17:
                    cell.fill = PatternFill("solid", fgColor=RISE_DARK)
                    cell.font = Font(bold=True, color=WHITE)
                else:
                    cell.fill = band

        # heat-scale on the percentage columns (J:O)
        pct_range = f"J3:O{last_row}"
        ws.conditional_formatting.add(
            pct_range,
            ColorScaleRule(
                start_type="min", start_color="F9D6D2",
                mid_type="percentile", mid_value=50, mid_color="FFF2CC",
                end_type="max", end_color="D5F1DE",
            ),
        )

        ws.freeze_panes = "D3"
        ws.auto_filter.ref = f"A2:{get_column_letter(n_cols)}{last_row}"

        # widen columns
        for col_idx in range(1, n_cols + 1):
            letter = get_column_letter(col_idx)
            length = max(
                (len(str(ws.cell(row=r, column=col_idx).value))
                 for r in range(2, last_row + 1)
                 if ws.cell(row=r, column=col_idx).value is not None),
                default=0,
            )
            ws.column_dimensions[letter].width = max(9, length + 2)
        ws.row_dimensions[1].height = 20
        ws.row_dimensions[2].height = 30

        # ---------------------------------------------------------------
        # Chart 1: Total Fall vs Total Rise per district (clustered bar)
        # ---------------------------------------------------------------
        bar = BarChart()
        bar.type = "col"
        bar.title = "Total Fall vs Total Rise by District"
        bar.y_axis.title = "No. of Wells"
        bar.x_axis.title = "District"
        bar.style = 10
        bar.width = 24
        bar.height = 12

        data = Reference(ws, min_col=16, max_col=17, min_row=2, max_row=last_row)
        cats = Reference(ws, min_col=2, min_row=3, max_row=last_row)
        bar.add_data(data, titles_from_data=True)
        bar.set_categories(cats)

        bar.series[0].graphicalProperties.solidFill = FALL_DARK
        bar.series[1].graphicalProperties.solidFill = RISE_DARK
        bar.dLbls = DataLabelList()
        bar.dLbls.showVal = True

        ws.add_chart(bar, f"{get_column_letter(n_cols + 2)}2")

        # ---------------------------------------------------------------
        # Chart 2: Overall Fall vs Rise split (pie)
        # ---------------------------------------------------------------
        total_fall = int(summary["Total Fall"].sum())
        total_rise = int(summary["Total Rise"].sum())

        pie_row = last_row + 3
        ws.cell(row=pie_row, column=16, value="Total Fall")
        ws.cell(row=pie_row, column=17, value="Total Rise")
        ws.cell(row=pie_row + 1, column=16, value=total_fall)
        ws.cell(row=pie_row + 1, column=17, value=total_rise)

        pie = PieChart()
        pie.title = "Overall Fall vs Rise (All Districts)"
        pie.width = 12
        pie.height = 12

        pie_data = Reference(ws, min_col=16, max_col=17, min_row=pie_row + 1, max_row=pie_row + 1)
        pie.add_data(pie_data, titles_from_data=False)
        pie.set_categories(Reference(ws, min_col=16, max_col=17, min_row=pie_row, max_row=pie_row))

        slice_fall = DataPoint(idx=0)
        slice_fall.graphicalProperties.solidFill = FALL_DARK
        slice_rise = DataPoint(idx=1)
        slice_rise.graphicalProperties.solidFill = RISE_DARK
        pie.series[0].data_points = [slice_fall, slice_rise]
        pie.dLbls = DataLabelList()
        pie.dLbls.showVal = True
        pie.dLbls.showPercent = True

        ws.add_chart(pie, f"{get_column_letter(n_cols + 2)}26")


# --------------------------------------------------------------------------
# 4. ENTRY POINT
# --------------------------------------------------------------------------

def main():
    if len(sys.argv) >= 2:
        in_path = sys.argv[1]
        out_path = sys.argv[2] if len(sys.argv) >= 3 else "summary_output.xlsx"
        raw = load_input(in_path)
    else:
        print("No input file given - running on the embedded sample data.")
        out_path = "summary_output.xlsx"
        raw = pd.DataFrame(SAMPLE_DATA, columns=SAMPLE_COLUMNS)

    # Districts are picked up automatically from whatever is in the input
    # file (alphabetical order). No need to maintain a fixed list.
    district_order = sorted(raw[COL_DISTRICT].dropna().unique().tolist())

    summary = build_summary(raw, district_order=district_order)
    save_summary(summary, out_path)

    print(f"\nSummary written to: {out_path}\n")
    print(summary.to_string(index=False))


if __name__ == "__main__":
    main()
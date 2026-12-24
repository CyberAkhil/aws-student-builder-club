"""Build the private recruitment report from committed applications."""

import os
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path
from tempfile import NamedTemporaryFile

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

from settings import DATA, DB, EXCEL


def build_workbook():
    book = Workbook()
    sheet = book.active
    sheet.title = "Applications"
    sheet.freeze_panes = "B2"
    sheet.sheet_view.showGridLines = False
    sheet.append(
        [
            "ID",
            "Submitted (IST)",
            "Name",
            "Email",
            "Club domain",
            "Enrollment number",
            "Year of study",
            "Branch",
            "Phone",
            "Resume",
        ]
    )
    for col, width in zip("ABCDEFGHIJ", (10, 26, 34, 45, 28, 28, 20, 38, 24, 22)):
        sheet.column_dimensions[col].width = width
    for cell in sheet[1]:
        cell.fill = PatternFill("solid", fgColor="101D32")
        cell.font = Font(name="Calibri", bold=True, color="FFB43B")
        cell.alignment = Alignment(vertical="center")
    sheet.row_dimensions[1].height = 28
    stripe = PatternFill("solid", fgColor="EDF4FB")
    with closing(sqlite3.connect(DB)) as db:
        for row, (number, stamp, *details) in enumerate(
            db.execute(
                "SELECT id,submitted,name,email,domain,enrollment,year,branch,phone,resume FROM applications ORDER BY id"
            ),
            start=2,
        ):
            resume = details.pop()
            sheet.append([number, datetime.fromisoformat(stamp), *details])
            if resume:
                link = sheet.cell(row, 10, "Open resume")
                link.hyperlink = "Resumes/" + resume
                link.style = "Hyperlink"
            sheet.cell(row, 2).number_format = "dd mmm yyyy hh:mm:ss"
            for col in range(3, 10):
                sheet.cell(row, col).data_type = "s"  # user values are literal text
            if row % 2 == 0:
                for col in range(1, 11):
                    sheet.cell(row, col).fill = stripe
    sheet.auto_filter.ref = sheet.dimensions
    return book


def export_applications():
    # Keep the previous workbook intact if Excel has it open.
    book = build_workbook()
    with NamedTemporaryFile(dir=DATA, suffix=".xlsx", delete=False) as tmp:
        path = Path(tmp.name)
    try:
        book.save(path)
        os.replace(path, EXCEL)
    finally:
        path.unlink(missing_ok=True)

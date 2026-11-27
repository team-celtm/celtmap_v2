"""Private, on-demand PDF export from the learner's persisted readings."""

from io import BytesIO
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


def render_passport(report):
    output = BytesIO()
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="PassportTitle",
            fontSize=24,
            leading=30,
            textColor=colors.HexColor("#7135ce"),
            spaceAfter=12,
        )
    )
    styles.add(ParagraphStyle(name="Cell", fontSize=9, leading=13))

    def text(value, style="BodyText"):
        return Paragraph(escape(str(value)), styles[style])

    doc = SimpleDocTemplate(
        output,
        pagesize=A4,
        rightMargin=40,
        leftMargin=40,
        topMargin=42,
        bottomMargin=42,
        title="CELTM Skill Passport",
        author="CELTM",
    )
    story = [
        text("CELTM | Skill Passport", "PassportTitle"),
        text(report["name"], "Heading1"),
        text(report["institution"]),
        text(report["career"]),
        Spacer(1, 14),
    ]
    story += [
        text(
            f"Career fit: {report['fit']}% | Generated: {report['generatedAt']:%d %b %Y, %H:%M UTC}"
        ),
        text(report["conditions"]),
        Spacer(1, 18),
        text("Capability readings", "Heading2"),
    ]
    rows = [[text(v, "Cell") for v in ["Capability", "Reading", "Target", "Basis"]]]
    for d in report["dimensions"]:
        rows.append(
            [
                text(d["name"], "Cell"),
                text(
                    f"{d.get('readinessScore', d['provisional'])}%",
                    "Cell",
                ),
                text(f"{d['target']}%", "Cell"),
                text(
                    d.get("confidence", "provisional").capitalize() + " evidence",
                    "Cell",
                ),
            ]
        )
    table = Table(rows, colWidths=[205, 65, 65, 180 - 40], repeatRows=1, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eee6fa")),
                (
                    "ROWBACKGROUNDS",
                    (0, 1),
                    (-1, -1),
                    [colors.HexColor("#faf8ff"), colors.white],
                ),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story += [table, Spacer(1, 18), text("Evidence record", "Heading2")]
    for evidence in report["evidence"]:
        story += [
            text(evidence["title"], "Heading3"),
            text(
                f"{evidence['kind']} | {evidence['status']} | {str(evidence['created_at'])[:10]}"
            ),
        ]
    if not report["evidence"]:
        story.append(text("No evidence recorded."))
    story += [
        Spacer(1, 18),
        text("How to read this passport", "Heading2"),
        text(report["scoringNote"]),
        text(f"Scoring version: {report['scoringVersion']}"),
    ]

    def footer(canvas, document):
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#655b77"))
        canvas.drawString(
            40, 25, "CELTM | Personal skill record | Not a proctored certification"
        )
        canvas.drawRightString(A4[0] - 40, 25, str(document.page))

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()

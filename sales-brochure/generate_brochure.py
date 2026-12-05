"""Generate the Pixora Funnel sales brochure as a local, self-contained PDF.

The copy in this file is intentionally based on the current landing-page
components under web/src and existing local assets under web/public. It avoids
invented performance numbers and keeps the review-routing language factual:
Pixora helps satisfied guests share genuine feedback; it does not create fake
reviews or guarantee ratings or rankings.
"""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any, Sequence

import qrcode
from PIL import Image
from reportlab.lib import colors
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph
from xml.sax.saxutils import escape


ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = Path(__file__).resolve().parent
OUT_PDF = OUT_DIR / "Pixora-Funnel-Sales-Brochure.pdf"
PAGE_W, PAGE_H = A4


# Brand palette drawn from the landing page's current visual system.
NAVY = HexColor("#0F172A")
INK = HexColor("#172033")
MUTED = HexColor("#64748B")
SLATE = HexColor("#E2E8F0")
PALE = HexColor("#F8FAFC")
OFF_WHITE = HexColor("#FBFCFF")
BLUE = HexColor("#2563EB")
BLUE_DARK = HexColor("#1D4ED8")
BLUE_PALE = HexColor("#EFF6FF")
INDIGO = HexColor("#4F46E5")
EMERALD = HexColor("#059669")
EMERALD_PALE = HexColor("#ECFDF5")
AMBER = HexColor("#D97706")
AMBER_PALE = HexColor("#FFFBEB")
ROSE = HexColor("#E11D48")
ROSE_PALE = HexColor("#FFF1F2")
PURPLE = HexColor("#7C3AED")
PURPLE_PALE = HexColor("#F5F3FF")


def asset(*parts: str) -> Path:
    return ROOT.joinpath("web", "public", *parts)


def register_fonts() -> tuple[str, str, str]:
    """Register a Unicode-capable font when available.

    The fallback is deliberate so the script remains runnable on a clean
    ReportLab installation. The return value is (regular, bold, currency).
    """

    candidates = [
        (
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ),
        (
            Path("/usr/local/share/fonts/DejaVuSans.ttf"),
            Path("/usr/local/share/fonts/DejaVuSans-Bold.ttf"),
        ),
    ]
    for regular_path, bold_path in candidates:
        if regular_path.exists() and bold_path.exists():
            pdfmetrics.registerFont(TTFont("PixoraSans", str(regular_path)))
            pdfmetrics.registerFont(TTFont("PixoraSans-Bold", str(bold_path)))
            return "PixoraSans", "PixoraSans-Bold", "₹"
    return "Helvetica", "Helvetica-Bold", "INR "


FONT, FONT_BOLD, CURRENCY = register_fonts()


IMAGE_CACHE: dict[str, tuple[ImageReader, io.BytesIO | None]] = {}


def image_reader(path: Path) -> ImageReader:
    """Load a brochure-sized copy of an asset to keep the final PDF portable."""

    key = str(path.resolve())
    cached = IMAGE_CACHE.get(key)
    if cached:
        return cached[0]
    if path.suffix.lower() == ".png" and "logo" in path.name.lower():
        reader = ImageReader(str(path))
        IMAGE_CACHE[key] = (reader, None)
        return reader
    with Image.open(path) as source:
        image = source.convert("RGB")
        max_dimension = 1600
        if max(image.size) > max_dimension:
            scale = max_dimension / max(image.size)
            image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        image.save(buf, "JPEG", quality=86, optimize=True, progressive=True)
        buf.seek(0)
        reader = ImageReader(buf)
        IMAGE_CACHE[key] = (reader, buf)
        return reader


def esc(value: str) -> str:
    return escape(value, {"'": "&apos;", '"': "&quot;"})


def style(
    name: str,
    size: float,
    leading: float | None = None,
    color: colors.Color = INK,
    font: str = FONT,
    align: Any = TA_LEFT,
    space_after: float = 0,
) -> ParagraphStyle:
    return ParagraphStyle(
        name=name,
        fontName=font,
        fontSize=size,
        leading=leading or size * 1.25,
        textColor=color,
        alignment=align,
        spaceAfter=space_after,
        allowWidows=0,
        allowOrphans=0,
    )


STYLES = {
    "eyebrow": style("eyebrow", 7.5, 9, BLUE, FONT_BOLD),
    "eyebrow_light": style("eyebrow_light", 7.5, 9, HexColor("#BFDBFE"), FONT_BOLD),
    "h1": style("h1", 32, 35, NAVY, FONT_BOLD),
    "h1_light": style("h1_light", 32, 35, colors.white, FONT_BOLD),
    "h2": style("h2", 24, 28, NAVY, FONT_BOLD),
    "h2_light": style("h2_light", 24, 28, colors.white, FONT_BOLD),
    "h3": style("h3", 12.5, 15, NAVY, FONT_BOLD),
    "h3_white": style("h3_white", 12.5, 15, colors.white, FONT_BOLD),
    "body": style("body", 9.5, 13, MUTED, FONT),
    "body_dark": style("body_dark", 9.5, 13, INK, FONT),
    "body_white": style("body_white", 9.7, 13.5, HexColor("#E2E8F0"), FONT),
    "small": style("small", 7.6, 10, MUTED, FONT),
    "small_dark": style("small_dark", 7.6, 10, INK, FONT),
    "small_white": style("small_white", 7.4, 9.5, HexColor("#CBD5E1"), FONT),
    "price": style("price", 27, 29, NAVY, FONT_BOLD),
    "price_blue": style("price_blue", 27, 29, BLUE_DARK, FONT_BOLD),
    "center_small": style("center_small", 8.5, 11, MUTED, FONT, TA_CENTER),
    "center_white": style("center_white", 8.5, 11, colors.white, FONT, TA_CENTER),
}


def para(c: canvas.Canvas, text: str, x: float, y_top: float, width: float, sty: ParagraphStyle) -> float:
    p = Paragraph(text, sty)
    _, height = p.wrap(width, PAGE_H)
    p.drawOn(c, x, y_top - height)
    return y_top - height


def rounded_card(c: canvas.Canvas, x: float, y: float, w: float, h: float, fill, stroke=SLATE, radius=14, lw=0.8):
    c.saveState()
    c.setLineWidth(lw)
    c.setStrokeColor(stroke)
    c.setFillColor(fill)
    c.roundRect(x, y, w, h, radius, fill=1, stroke=1)
    c.restoreState()


def pill(c: canvas.Canvas, text: str, x: float, y: float, fill, text_color, border=None, font_size=7.5, pad_x=8, h=18):
    border = border or fill
    width = pdfmetrics.stringWidth(text, FONT_BOLD, font_size) + pad_x * 2
    c.saveState()
    c.setFillColor(fill)
    c.setStrokeColor(border)
    c.setLineWidth(0.6)
    c.roundRect(x, y, width, h, h / 2, fill=1, stroke=1)
    c.setFont(FONT_BOLD, font_size)
    c.setFillColor(text_color)
    c.drawCentredString(x + width / 2, y + h / 2 - font_size * 0.34, text)
    c.restoreState()
    return width


def draw_image_contain(c: canvas.Canvas, path: Path, x: float, y: float, w: float, h: float, bg=colors.white, radius=0):
    if not path.exists():
        rounded_card(c, x, y, w, h, PALE, SLATE, radius or 8)
        para(c, "Asset unavailable", x + 8, y + h / 2 + 5, w - 16, STYLES["center_small"])
        return
    reader = image_reader(path)
    iw, ih = reader.getSize()
    scale = min(w / iw, h / ih)
    dw, dh = iw * scale, ih * scale
    dx, dy = x + (w - dw) / 2, y + (h - dh) / 2
    c.saveState()
    c.setFillColor(bg)
    c.roundRect(x, y, w, h, radius or 0, fill=1, stroke=0)
    if radius:
        p = c.beginPath()
        p.roundRect(x, y, w, h, radius)
        c.clipPath(p, stroke=0, fill=0)
    c.drawImage(reader, dx, dy, width=dw, height=dh, mask="auto")
    c.restoreState()


def draw_image_cover(c: canvas.Canvas, path: Path, x: float, y: float, w: float, h: float, radius=12, overlay=None):
    if not path.exists():
        rounded_card(c, x, y, w, h, PALE, SLATE, radius)
        return
    reader = image_reader(path)
    iw, ih = reader.getSize()
    scale = max(w / iw, h / ih)
    dw, dh = iw * scale, ih * scale
    dx, dy = x + (w - dw) / 2, y + (h - dh) / 2
    c.saveState()
    p = c.beginPath()
    p.roundRect(x, y, w, h, radius)
    c.clipPath(p, stroke=0, fill=0)
    c.drawImage(reader, dx, dy, width=dw, height=dh, mask="auto")
    if overlay is not None:
        c.setFillColor(overlay)
        c.rect(x, y, w, h, fill=1, stroke=0)
    c.restoreState()


def draw_logo(c: canvas.Canvas, x: float, y: float, w: float, white=False):
    logo = asset("pixora-logo-white.png" if white else "pixora-logo.png")
    draw_image_contain(c, logo, x, y, w, w * 0.34, bg=colors.transparent)


def arrow(c: canvas.Canvas, x1: float, y1: float, x2: float, y2: float, color=BLUE):
    c.saveState()
    c.setStrokeColor(color)
    c.setFillColor(color)
    c.setLineWidth(1.3)
    c.line(x1, y1, x2, y2)
    c.line(x2, y2, x2 - 5, y2 + 3)
    c.line(x2, y2, x2 - 5, y2 - 3)
    c.restoreState()


def icon_circle(c: canvas.Canvas, x: float, y: float, label: str, fill, text_color=colors.white, r=14, font_size: float = 9):
    c.saveState()
    c.setFillColor(fill)
    c.circle(x, y, r, fill=1, stroke=0)
    c.setFont(FONT_BOLD, font_size)
    c.setFillColor(text_color)
    c.drawCentredString(x, y - font_size * 0.35, label)
    c.restoreState()


def bullet(c: canvas.Canvas, x: float, y_top: float, text: str, width: float, color=INK, dot=BLUE, font_size: float = 8.6, leading: float = 11):
    c.saveState()
    c.setFillColor(dot)
    c.circle(x + 3, y_top - 4, 2.2, fill=1, stroke=0)
    c.restoreState()
    return para(c, esc(text), x + 12, y_top, width - 12, style(f"bullet-{font_size}-{leading}", font_size, leading, color, FONT))


def footer(c: canvas.Canvas, page: int, dark=False):
    line_color = HexColor("#334155") if dark else HexColor("#E2E8F0")
    text_color = HexColor("#94A3B8") if dark else HexColor("#94A3B8")
    c.saveState()
    c.setStrokeColor(line_color)
    c.setLineWidth(0.6)
    c.line(42, 29, PAGE_W - 42, 29)
    c.setFont(FONT_BOLD, 7)
    c.setFillColor(text_color)
    c.drawString(42, 17, "PIXORA FUNNEL  /  SALES BROCHURE")
    c.setFont(FONT, 7)
    c.drawRightString(PAGE_W - 42, 17, f"{page:02d} / 06")
    c.restoreState()


def section_header(c: canvas.Canvas, eyebrow: str, title: str, body: str | None = None, dark=False):
    x = 42
    y = PAGE_H - 64
    para(c, esc(eyebrow.upper()), x, y, PAGE_W - 84, STYLES["eyebrow_light" if dark else "eyebrow"])
    y -= 18
    y = para(c, esc(title), x, y, PAGE_W - 84, STYLES["h2_light" if dark else "h2"])
    if body:
        y -= 9
        para(c, esc(body), x, y, PAGE_W - 84, STYLES["body_white" if dark else "body"])
    return y


def draw_qr(c: canvas.Canvas, url: str, x: float, y: float, size: float):
    qr = qrcode.QRCode(version=3, box_size=5, border=1)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0F172A", back_color="white")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    buf.seek(0)
    c.saveState()
    c.setFillColor(colors.white)
    c.roundRect(x - 7, y - 7, size + 14, size + 14, 10, fill=1, stroke=0)
    c.drawImage(ImageReader(buf), x, y, width=size, height=size, mask="auto")
    c.restoreState()


def page_cover(c: canvas.Canvas):
    c.setFillColor(NAVY)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    c.setFillColor(HexColor("#1E3A8A"))
    c.circle(PAGE_W + 22, PAGE_H - 80, 205, fill=1, stroke=0)
    c.setFillColor(HexColor("#064E3B"))
    c.circle(PAGE_W - 72, 160, 160, fill=1, stroke=0)
    c.setFillColor(HexColor("#172554"))
    c.circle(60, 520, 110, fill=1, stroke=0)

    draw_logo(c, 42, PAGE_H - 93, 170, white=True)
    para(c, "PRODUCT OVERVIEW", 42, PAGE_H - 126, 220, STYLES["eyebrow_light"])

    y = PAGE_H - 181
    y = para(c, "Turn every great visit into a <font color='#93C5FD'>next step.</font>", 42, y, 250, STYLES["h1_light"])
    y -= 18
    y = para(
        c,
        "Pixora Funnel gives local businesses a branded QR and NFC journey for feedback, Google review handoff, menus, and owner follow-up — in one focused public experience.",
        42,
        y,
        245,
        STYLES["body_white"],
    )

    y -= 18
    px = 42
    for label, fill in [("QR + NFC", HexColor("#1D4ED8")), ("No guest app", HexColor("#047857")), ("1-day trial", HexColor("#92400E"))]:
        w = pill(c, label, px, y - 16, fill, colors.white, fill, 7.3, 8, 18)
        px += w + 7

    # Product image composition.
    c.setFillColor(colors.white)
    c.roundRect(292, 309, 261, 302, 22, fill=1, stroke=0)
    draw_image_cover(c, asset("hero-mockup.jpg"), 300, 317, 245, 286, radius=17)
    c.setFillColor(HexColor("#0F172A"))
    c.roundRect(315, 334, 120, 39, 10, fill=1, stroke=0)
    para(c, "CUSTOMER VIEW", 326, 361, 96, STYLES["eyebrow_light"])
    para(c, "Scan · rate · share", 326, 346, 96, STYLES["small_white"])
    c.setFillColor(colors.white)
    c.roundRect(421, 334, 106, 39, 10, fill=1, stroke=0)
    para(c, "OWNER VIEW", 431, 361, 88, style("cover_owner", 7.2, 9, MUTED, FONT_BOLD))
    para(c, "One place to follow up", 431, 346, 88, style("cover_owner_body", 7.1, 9, INK, FONT))

    # Contact strip.
    c.setFillColor(HexColor("#111C33"))
    c.roundRect(42, 62, PAGE_W - 84, 124, 18, fill=1, stroke=0)
    strip_heading_bottom = para(
        c,
        "A simple starting point for a stronger customer handoff",
        62,
        164,
        300,
        style("cover_strip_h", 13, 16, colors.white, FONT_BOLD),
    )
    para(
        c,
        "Start with the hosted funnel. Add QR or NFC touchpoints where customers already pause.",
        62,
        strip_heading_bottom - 7,
        306,
        STYLES["small_white"],
    )
    c.setStrokeColor(HexColor("#334155"))
    c.line(385, 84, 385, 164)
    para(c, "LIVE AT", 405, 164, 135, STYLES["eyebrow_light"])
    para(c, "funnel.pixoraautomations.com", 405, 149, 135, style("cover_url", 9.1, 11, colors.white, FONT_BOLD))
    para(c, "WhatsApp / Call", 405, 125, 135, STYLES["small_white"])
    para(c, "+91 92573 78047", 405, 112, 135, style("cover_phone", 10, 12, HexColor("#86EFAC"), FONT_BOLD))
    para(c, "support@pixoraautomations.com", 405, 94, 135, style("cover_email", 7.6, 10, HexColor("#CBD5E1"), FONT))
    c.linkURL("https://funnel.pixoraautomations.com", (405, 142, 540, 160), relative=0)
    c.linkURL("https://wa.me/919257378047", (405, 106, 540, 128), relative=0)

    footer(c, 1, dark=True)
    c.showPage()


def page_journey(c: canvas.Canvas):
    c.setFillColor(OFF_WHITE)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    section_header(
        c,
        "THE CUSTOMER JOURNEY",
        "One scan. One clear handoff.",
        "Pixora Funnel connects the physical moment at a table, counter, reception desk, or front office with a mobile experience that is easy for guests and useful for owners.",
    )

    # Flow cards.
    y = 468
    x0 = 42
    gap = 10
    card_w = 94
    card_h = 176
    steps = [
        ("1", "Scan or tap", "Open the hosted funnel from a QR code or NFC card.", BLUE, BLUE_PALE),
        ("2", "Branded welcome", "Show your logo, cover image, menu, or service list.", INDIGO, HexColor("#EEF2FF")),
        ("3", "Share an experience", "Guests rate the visit and can add private feedback.", AMBER, AMBER_PALE),
        ("4", "Choose the next step", "Genuine positive feedback can continue to your official Google review page.", EMERALD, EMERALD_PALE),
        ("5", "Owner follow-up", "Review activity, replies, and feedback in the portal.", PURPLE, PURPLE_PALE),
    ]
    for i, (number, title, body, color, fill) in enumerate(steps):
        x = x0 + i * (card_w + gap)
        rounded_card(c, x, y, card_w, card_h, colors.white, SLATE, 13)
        icon_circle(c, x + 20, y + card_h - 23, number, color, r=12, font_size=8)
        c.setFillColor(fill)
        c.roundRect(x + 50, y + card_h - 35, 29, 24, 8, fill=1, stroke=0)
        c.setFillColor(color)
        c.setFont(FONT_BOLD, 8)
        c.drawCentredString(x + 64.5, y + card_h - 26.5, "→" if i < 4 else "✓")
        para(c, esc(title), x + 12, y + card_h - 52, card_w - 24, style(f"journey_t_{i}", 9.2, 11.2, NAVY, FONT_BOLD))
        para(c, esc(body), x + 12, y + card_h - 91, card_w - 24, style(f"journey_b_{i}", 7.5, 10, MUTED, FONT))
        para(c, f"<font color='{color.hexval()}'><b>{'STEP ' + number}</b></font>", x + 12, y + 27, card_w - 24, style(f"journey_s_{i}", 7, 9, MUTED, FONT))
        if i < len(steps) - 1:
            arrow(c, x + card_w + 2, y + card_h / 2, x + card_w + gap - 2, y + card_h / 2, HexColor("#94A3B8"))

    # Integrity callout.
    rounded_card(c, 42, 126, PAGE_W - 84, 245, NAVY, NAVY, 18)
    c.setFillColor(HexColor("#1E3A8A"))
    c.circle(492, 318, 74, fill=1, stroke=0)
    c.setFillColor(HexColor("#064E3B"))
    c.circle(533, 176, 54, fill=1, stroke=0)
    para(c, "DESIGNED FOR TRUST", 66, 338, 240, STYLES["eyebrow_light"])
    trust_heading_bottom = para(c, "Help real guests say what they mean.", 66, 316, 315, style("trust_h", 18, 21, colors.white, FONT_BOLD))
    para(
        c,
        "Pixora Funnel helps satisfied guests share genuine feedback in a simple way and gives businesses a private path to receive concerns. Customers decide what they submit.",
        66,
        trust_heading_bottom - 7,
        320,
        STYLES["body_white"],
    )
    c.setStrokeColor(HexColor("#334155"))
    c.line(66, 219, 371, 219)
    bullet(c, 66, 201, "No fake reviews are created.", 305, colors.white, HexColor("#86EFAC"), 8.8, 11)
    bullet(c, 66, 178, "No rating, ranking, or business outcome is guaranteed.", 305, colors.white, HexColor("#93C5FD"), 8.8, 11)
    bullet(c, 66, 155, "The official Google review page remains the destination for public reviews.", 305, colors.white, HexColor("#FDE68A"), 8.8, 11)
    para(c, "A transparent customer experience is better for the guest, the owner, and the brand.", 385, 234, 125, style("trust_side", 8.5, 11, HexColor("#CBD5E1"), FONT, TA_CENTER))
    footer(c, 2)
    c.showPage()


def page_product(c: canvas.Canvas):
    c.setFillColor(colors.white)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    header_bottom = section_header(
        c,
        "PRODUCT IN PRACTICE",
        "A focused experience for guests. A useful workspace for owners.",
        "Guests get a clean mobile flow. Owners get one place to configure touchpoints, review recorded activity, respond, and keep menus or services current.",
    )

    # Screenshot strip.
    image_h = 286
    image_y = header_bottom - 42 - image_h
    rounded_card(c, 42, image_y, 190, image_h, HexColor("#F1F5F9"), SLATE, 18)
    draw_image_contain(c, asset("business-flow.png"), 55, image_y + 14, 164, image_h - 28, bg=colors.white, radius=12)
    pill(c, "CUSTOMER VIEW", 58, image_y + 7, NAVY, colors.white, NAVY, 6.7, 7, 17)

    rounded_card(c, 246, image_y, 307, image_h, NAVY, NAVY, 18)
    draw_image_contain(c, asset("business-experience.png"), 259, image_y + 28, 281, image_h - 56, bg=HexColor("#F8FAFC"), radius=10)
    pill(c, "OWNER VIEW", 265, image_y + 7, BLUE, colors.white, BLUE, 6.7, 7, 17)

    # Feature columns.
    left_x, right_x = 42, 307
    top = image_y - 22
    para(c, "FOR THE CUSTOMER", left_x, top, 225, style("product_cust_label", 7.6, 9, BLUE, FONT_BOLD))
    y = top - 22
    cust = [
        "No app download or guest account required.",
        "Hosted, branded mobile page with your business identity.",
        "Digital menus, services, or product highlights in the same journey.",
        "1-tap review assistance that helps guests express their own experience.",
    ]
    for item in cust:
        y = bullet(c, left_x, y, item, 225, INK, BLUE, 8.25, 10.5) - 7

    para(c, "FOR THE OWNER", right_x, top, 246, style("product_owner_label", 7.6, 9, EMERALD, FONT_BOLD))
    y2 = top - 22
    owner = [
        "QR creation and print-ready funnel assets.",
        "Recorded scan, review, and activity views in the dashboard.",
        "AI-assisted reply drafts / Auto Reply System with an active plan.",
        "Private feedback inbox for faster follow-up on concerns.",
    ]
    for item in owner:
        y2 = bullet(c, right_x, y2, item, 246, INK, EMERALD, 8.25, 10.5) - 7

    # Bottom note.
    rounded_card(c, 42, 88, PAGE_W - 84, 93, BLUE_PALE, HexColor("#BFDBFE"), 16)
    icon_circle(c, 68, 135, "i", BLUE, r=14, font_size=10)
    note_heading_bottom = para(c, "One public journey, configured around the way your business already serves people.", 94, 153, 420, style("product_note_h", 11.5, 14, NAVY, FONT_BOLD))
    para(c, "Start with a hosted page. Add a QR stand, tap card, or both wherever a guest is ready to respond.", 94, note_heading_bottom - 6, 420, style("product_note_b", 8.3, 11, MUTED, FONT))
    footer(c, 3)
    c.showPage()


def industry_card(c: canvas.Canvas, x: float, y: float, w: float, h: float, title: str, body: str, image: Path, accent, fill):
    rounded_card(c, x, y, w, h, colors.white, SLATE, 15)
    draw_image_cover(c, image, x + 10, y + 10, 87, h - 20, radius=11)
    c.setFillColor(fill)
    c.roundRect(x + 109, y + h - 31, 34, 17, 7, fill=1, stroke=0)
    c.setFillColor(accent)
    c.setFont(FONT_BOLD, 7)
    c.drawCentredString(x + 126, y + h - 25, "USE CASE")
    para(c, esc(title), x + 109, y + h - 41, w - 121, style(f"ind_h_{x}_{y}", 10.3, 12, NAVY, FONT_BOLD))
    para(c, esc(body), x + 109, y + h - 72, w - 121, style(f"ind_b_{x}_{y}", 7.55, 9.6, MUTED, FONT))


def page_industries(c: canvas.Canvas):
    c.setFillColor(PALE)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    section_header(
        c,
        "BUILT FOR LOCAL BUSINESSES",
        "Show up where your customers already are.",
        "Restaurants, salons, clinics, retail stores, gyms, hotels, and other customer-facing businesses can adapt the same core journey to their own moments and language.",
    )

    cards = [
        ("Restaurants & cafés", "Tabletop QR stands pair a contactless menu with a clear post-visit feedback handoff.", "restaurant.webp", AMBER, AMBER_PALE),
        ("Salons & spas", "Use mirror, counter, or stylist touchpoints to make service feedback easy to share.", "salon.webp", ROSE, ROSE_PALE),
        ("Clinics & healthcare", "Reception and discharge links can collect patient feedback with a private path for concerns.", "clinic.webp", BLUE, BLUE_PALE),
        ("Retail & boutiques", "Place a QR or NFC touchpoint at checkout alongside product and collection highlights.", "retail.webp", PURPLE, PURPLE_PALE),
        ("Gyms & fitness", "Invite member feedback around check-in, trainer, class, or equipment moments.", "gym.webp", EMERALD, EMERALD_PALE),
        ("Hotels & homestays", "Use room, concierge, or breakfast touchpoints for a branded guest follow-up.", "hotel.webp", AMBER, AMBER_PALE),
    ]
    positions = [(42, 409), (307, 409), (42, 275), (307, 275), (42, 141), (307, 141)]
    for (title, body, file_name, accent, fill), (x, y) in zip(cards, positions):
        industry_card(c, x, y, 246, 118, title, body, asset("categories", file_name), accent, fill)

    # Bottom strip.
    rounded_card(c, 42, 70, PAGE_W - 84, 49, NAVY, NAVY, 14)
    para(c, "Any local business", 58, 103, 150, style("other_h", 10.5, 12, colors.white, FONT_BOLD))
    para(c, "Auto shops, repair services, consultants, studios, and more can use the same QR + NFC foundation.", 182, 101, 300, style("other_b", 7.9, 10, HexColor("#CBD5E1"), FONT))
    footer(c, 4, dark=False)
    c.showPage()


def feature_list(c: canvas.Canvas, x: float, y_top: float, w: float, items: Sequence[str], dot=BLUE, color=INK):
    y = y_top
    for item in items:
        y = bullet(c, x, y, item, w, color, dot, 7.55, 9.6) - 5.5
    return y


def plan_card(c: canvas.Canvas, x: float, y: float, w: float, h: float, title: str, subtitle: str, price: str, highlight: bool, items: Sequence[str], includes: str):
    stroke = BLUE if highlight else SLATE
    rounded_card(c, x, y, w, h, colors.white, stroke, 18, 1.2 if highlight else 0.8)
    if highlight:
        c.setFillColor(BLUE)
        c.roundRect(x, y + h - 27, w, 27, 18, fill=1, stroke=0)
        c.rect(x, y + h - 27, w, 10, fill=1, stroke=0)
        para(c, "RECOMMENDED FOR A PHYSICAL TOUCHPOINT", x + 14, y + h - 9, w - 28, style(f"plan_ribbon_{x}", 6.5, 8, colors.white, FONT_BOLD))
        title_y = y + h - 49
    else:
        title_y = y + h - 26
        pill(c, "SOFTWARE", x + 14, y + h - 31, PALE, MUTED, SLATE, 6.7, 7, 17)
    title_bottom = para(c, esc(title), x + 14, title_y, w - 28, style(f"plan_title_{x}", 14, 17, NAVY, FONT_BOLD))
    para(c, esc(subtitle), x + 14, title_bottom - 7, w - 28, style(f"plan_sub_{x}", 7.6, 10, MUTED, FONT))
    para(c, esc(price), x + 14, title_y - 73, w - 28, STYLES["price_blue" if highlight else "price"])
    para(c, "lifetime access", x + 15, title_y - 102, w - 28, style(f"plan_interval_{x}", 7.4, 9, BLUE_DARK if highlight else MUTED, FONT_BOLD))
    c.setStrokeColor(SLATE)
    c.line(x + 14, title_y - 119, x + w - 14, title_y - 119)
    para(c, esc(includes), x + 14, title_y - 136, w - 28, style(f"plan_include_{x}", 7.25, 9, EMERALD if highlight else MUTED, FONT_BOLD))
    feature_list(c, x + 14, title_y - 159, w - 28, items, BLUE if highlight else HexColor("#64748B"), INK)


def page_pricing(c: canvas.Canvas):
    c.setFillColor(colors.white)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    section_header(
        c,
        "PRICING",
        "Simple lifetime plans. Clear terms.",
        "The landing page currently presents two lifetime software options with no monthly software fee. Choose software-only or add NFC doorstep delivery in India.",
    )

    # Trial / auto-reply note.
    rounded_card(c, 42, 603, PAGE_W - 84, 49, AMBER_PALE, HexColor("#FDE68A"), 13)
    para(c, "TRIAL NOTE", 58, 636, 72, style("trial_label", 7, 9, AMBER, FONT_BOLD))
    para(c, "The 1-day free trial does not include live Auto Reply; the system becomes available with either lifetime plan.", 130, 636, 390, style("trial_text", 8.1, 10.5, HexColor("#78350F"), FONT))

    plan_card(
        c,
        42,
        203,
        246,
        382,
        "Lifetime Software",
        "Full software suite without a physical NFC card.",
        f"{CURRENCY}2,599",
        False,
        [
            "Lifetime full software access",
            "AI Auto Reply System activated for life",
            "Custom branded QR review funnel",
            "1-tap smart review assistance for guests",
            "Google Business Profile direct routing",
            "Private feedback resolution path",
            "Digital menu / service price list hosting",
            "Dashboard and scan analytics",
            "WhatsApp and email technical support",
        ],
        "SOFTWARE ONLY",
    )
    plan_card(
        c,
        307,
        203,
        246,
        382,
        "Software + NFC doorstep delivery",
        "Lifetime software with a custom branded NFC card delivered in India.",
        f"{CURRENCY}2,999",
        True,
        [
            "Everything in Lifetime Software",
            "Custom branded NFC smart tap card",
            "Free express doorstep delivery in India",
            "No account cap or renewal charges",
            "Unlimited NFC taps and QR scans",
            "Priority 1-on-1 WhatsApp support",
            "VIP setup assistance",
        ],
        "INCLUDES PHYSICAL NFC CARD",
    )

    # Add-ons strip.
    rounded_card(c, 42, 90, PAGE_W - 84, 87, PALE, SLATE, 15)
    para(c, "OPTIONAL HARDWARE", 58, 158, 160, style("addons_label", 7.2, 9, BLUE, FONT_BOLD))
    addons = [("NFC Smart Tap Card", f"{CURRENCY}499"), ("Acrylic Table Stand", f"{CURRENCY}799"), ("NFC + Stand Combo", f"{CURRENCY}1,199"), ("10-Stand Multi-Table Pack", f"{CURRENCY}3,499")]
    ax = 58
    for i, (name, price) in enumerate(addons):
        if i:
            c.setStrokeColor(SLATE)
            c.line(ax - 7, 105, ax - 7, 151)
        para(c, esc(name), ax, 143, 112, style(f"addon_name_{i}", 7.2, 9, NAVY, FONT_BOLD))
        para(c, esc(price), ax, 121, 112, style(f"addon_price_{i}", 10.5, 12, BLUE_DARK, FONT_BOLD))
        ax += 121
    footer(c, 5)
    c.showPage()


def page_cta(c: canvas.Canvas):
    c.setFillColor(NAVY)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    c.setFillColor(HexColor("#1E3A8A"))
    c.circle(PAGE_W + 18, 720, 185, fill=1, stroke=0)
    c.setFillColor(HexColor("#064E3B"))
    c.circle(30, 170, 160, fill=1, stroke=0)

    draw_logo(c, 42, PAGE_H - 93, 170, white=True)
    para(c, "NEXT STEP", 42, PAGE_H - 130, 200, STYLES["eyebrow_light"])
    para(c, "Make the next visit easier to act on.", 42, PAGE_H - 153, 410, STYLES["h1_light"])
    para(c, "Give every real customer a clear way to share feedback — and give your team a clearer way to follow up.", 42, PAGE_H - 270, 420, STYLES["body_white"])

    # Three next-step cards.
    cards = [
        ("01", "Start the trial", "Create your hosted funnel during the 1-day free trial. No credit card required.", BLUE),
        ("02", "Make it yours", "Add your logo, category, menu or services, and official Google review link.", EMERALD),
        ("03", "Put it in the flow", "Place a QR stand, NFC card, or both where a guest is ready to respond.", AMBER),
    ]
    x = 42
    for number, title, body, color in cards:
        rounded_card(c, x, 384, 161, 143, HexColor("#111C33"), HexColor("#334155"), 15)
        icon_circle(c, x + 24, 495, number, color, r=14, font_size=7.5)
        para(c, esc(title), x + 16, 461, 130, style(f"cta_card_h_{x}", 10.3, 12, colors.white, FONT_BOLD))
        para(c, esc(body), x + 16, 435, 130, style(f"cta_card_b_{x}", 7.4, 9.7, HexColor("#CBD5E1"), FONT))
        x += 176

    # Contact panel.
    rounded_card(c, 42, 103, PAGE_W - 84, 224, colors.white, colors.white, 20)
    para(c, "READY WHEN YOU ARE", 66, 295, 200, style("cta_panel_label", 7.5, 9, BLUE, FONT_BOLD))
    para(c, "Start the 1-day free trial", 66, 270, 290, style("cta_panel_h", 18, 21, NAVY, FONT_BOLD))
    para(c, "funnel.pixoraautomations.com/onboarding", 66, 240, 285, style("cta_panel_url", 8.8, 11, BLUE_DARK, FONT_BOLD))
    c.setFillColor(NAVY)
    c.roundRect(66, 193, 194, 34, 10, fill=1, stroke=0)
    para(c, "START 1-DAY FREE TRIAL  →", 78, 216, 170, style("cta_button", 8.3, 10, colors.white, FONT_BOLD))
    c.linkURL("https://funnel.pixoraautomations.com/onboarding", (66, 193, 260, 227), relative=0)

    c.setStrokeColor(SLATE)
    c.line(374, 137, 374, 286)
    para(c, "CONTACT", 402, 286, 115, style("cta_contact_label", 7.5, 9, BLUE, FONT_BOLD))
    para(c, "+91 92573 78047", 402, 260, 135, style("cta_contact_phone", 12, 14, NAVY, FONT_BOLD))
    para(c, "WhatsApp or call", 402, 239, 135, style("cta_contact_sub", 7.8, 10, MUTED, FONT))
    para(c, "support@pixoraautomations.com", 402, 210, 150, style("cta_contact_email", 7.4, 9.5, NAVY, FONT_BOLD))
    para(c, "funnel.pixoraautomations.com", 402, 185, 150, style("cta_contact_site", 7.4, 9.5, BLUE_DARK, FONT_BOLD))
    c.linkURL("https://wa.me/919257378047", (402, 234, 540, 270), relative=0)
    c.linkURL("mailto:support@pixoraautomations.com", (402, 201, 540, 220), relative=0)
    c.linkURL("https://funnel.pixoraautomations.com", (402, 176, 540, 196), relative=0)
    draw_qr(c, "https://funnel.pixoraautomations.com/onboarding", 282, 144, 74)
    para(c, "Scan to open the trial", 276, 131, 86, style("qr_label", 7.2, 9, MUTED, FONT, TA_CENTER))

    para(
        c,
        "Pixora Funnel helps satisfied guests share genuine feedback. It does not create fake reviews or guarantee ratings, rankings, or outcomes. Customers choose what they submit.",
        42,
        76,
        PAGE_W - 84,
        style("cta_disclaimer", 7.4, 9.5, HexColor("#CBD5E1"), FONT, TA_CENTER),
    )
    footer(c, 6, dark=True)
    c.showPage()


def build_pdf() -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(OUT_PDF), pagesize=A4, pageCompression=1)
    c.setTitle("Pixora Funnel Sales Brochure")
    c.setAuthor("Pixora Automations")
    c.setSubject("Pixora Funnel product overview, customer journey, features, use cases, pricing, and contact details")
    page_cover(c)
    page_journey(c)
    page_product(c)
    page_industries(c)
    page_pricing(c)
    page_cta(c)
    c.save()
    return OUT_PDF


if __name__ == "__main__":
    output = build_pdf()
    print(f"Created {output} ({output.stat().st_size:,} bytes)")

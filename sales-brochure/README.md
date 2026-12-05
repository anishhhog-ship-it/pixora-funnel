# Pixora Funnel sales brochure

This folder contains a reproducible, local PDF generator and the generated client-facing brochure.

## Generate

From the repository root:

```bash
python -m pip install -r sales-brochure/requirements.txt
python sales-brochure/generate_brochure.py
```

The script reads product images and logos from the existing `web/public/` assets and writes:

```text
sales-brochure/Pixora-Funnel-Sales-Brochure.pdf
```

The generator does not call a network service. If DejaVu Sans is installed, it is used for full Unicode support; otherwise the script falls back to built-in ReportLab fonts and uses `INR` instead of the rupee glyph.

## Smoke check

```bash
python - <<'PY'
from pathlib import Path
from pypdf import PdfReader

pdf = Path("sales-brochure/Pixora-Funnel-Sales-Brochure.pdf")
reader = PdfReader(str(pdf))
assert pdf.exists() and pdf.stat().st_size > 0
assert len(reader.pages) >= 5
assert all(page.extract_text() for page in reader.pages)
print(f"OK: {pdf} | {len(reader.pages)} pages | {pdf.stat().st_size:,} bytes")
PY
```

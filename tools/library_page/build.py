"""The little library as a page of its own, outside the game: every book in content/books.json with its
pictures, a shelf to pick from and a page-by-page reader.

    python tools/library_page/build.py [out_dir]

writes out_dir (default dist-library/) with index.html and the book pictures beside it. The page has
no network calls and nothing but the books, so it can be hosted anywhere. Run it again whenever the
books change, so the page and the game stay the same.
"""
import json
import os
import shutil
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BOOKS = os.path.join(ROOT, "content", "books.json")
PICTURES = os.path.join(ROOT, "public", "assets", "pictures", "books")
TEMPLATE = os.path.join(os.path.dirname(__file__), "template.html")


def load_books():
    """Books as the page wants them: id, title, cover colour and pages of {t, p}."""
    with open(BOOKS, encoding="utf-8") as f:
        books = json.load(f)["books"]
    out = []
    for b in books:
        pages = []
        for p in b["pages"]:
            if isinstance(p, str):
                pages.append({"t": p})
            else:
                pages.append({"t": p["text"], "p": f"{p['picture']}.png"})
        out.append({"id": b["id"], "title": b["title"], "cover": b["cover"], "pages": pages})
    return out


def build(out_dir):
    books = load_books()
    os.makedirs(out_dir, exist_ok=True)
    pictures = sorted({p["p"] for b in books for p in b["pages"] if "p" in p})
    for name in pictures:
        shutil.copyfile(os.path.join(PICTURES, name), os.path.join(out_dir, name))
    with open(TEMPLATE, encoding="utf-8") as f:
        page = f.read()
    # "</" can't end the script early when the JSON sits inside a <script> tag
    data = json.dumps(books, ensure_ascii=False).replace("</", "<\\/")
    page = page.replace("__BOOKS__", data).replace("__COUNT__", str(len(books)))
    with open(os.path.join(out_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(page)
    return books, pictures


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "dist-library"))
    books, pictures = build(out)
    print(f"wrote {len(books)} books and {len(pictures)} pictures to {out}")

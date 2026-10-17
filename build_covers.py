"""Builds the book cover images for the website and links them to the database.

  python build_covers.py <folder-with-the-extracted-cover-images>

What it does
  1. Walks the folder (sub-folders included) and matches every image to a book:
       "012 Some Title.jpg"                  -> book number 12, title checked against the database
       "Author Title Category Year.jpg"      -> matched by author + title
       "302.jpg"  (number only)              -> book number minus 2 (see COVER_NUMBER_OFFSET)
  2. Writes two small WebP files per book into web/covers/:
       thumb/<book_code>.webp   (catalog grid, max 240 x 360)
       full/<book_code>.webp    (detail views,  max 600 x 900)
  3. Writes covers_map.csv (which source file became which cover) and stores the file name
     in books.cover_image, so the server can tell the website which books have a cover.

Safe to re-run. Books that have no image keep cover_image empty and show the placeholder.
Requires: pip install Pillow   (only needed for this script, not for running the server)
"""
import csv
import os
import re
import sys

from PIL import Image, ImageOps

from server import BASE_DIR, COVERS_DIR, connect, init_db

# The number-only cover files (100.jpg, 302.jpg ...) were exported two positions ahead of
# the book numbers in the database (302.jpg is the cover of book number 300, and 300.jpg and
# 301.jpg are the covers of book numbers 298 and 299).  Titled files (0-99 set) and files named
# after the author and title are matched exactly and do not use this offset.
COVER_NUMBER_OFFSET = 2
# max width, max height, WebP quality
SIZES = {"thumb": (240, 360, 78), "full": (600, 900, 82)}
IMAGE_EXT = {".jpg", ".jpeg", ".jpe", ".png",
             ".webp", ".avif", ".gif", ".bmp", ""}


def norm(s):
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def find_matches(folder, books):
    """Returns ({book_code: (how, path)}, [problems])."""
    by_index = {int(code[-4:]) - 1000: row for code, row in books.items()}
    found, problems = {}, []
    # titled files first so that they win over number-only duplicates
    rank = {"title": 0, "name": 1, "number": 2}

    def offer(code, how, path):
        if code not in found or rank[how] < rank[found[code][0]]:
            found[code] = (how, path)

    for root, _dirs, names in os.walk(folder):
        for fn in sorted(names):
            stem, ext = os.path.splitext(fn)
            path = os.path.join(root, fn)
            if ext.lower() not in IMAGE_EXT:
                continue
            m = re.match(r"^(\d{1,3}) (.+)$", stem)
            if m:
                row = by_index.get(int(m.group(1)))
                if row and norm(row["book_title"]) == norm(m.group(2)):
                    offer(row["book_code"], "title", path)
                else:
                    problems.append(
                        f"{fn}: title does not match book number {m.group(1)}")
                continue
            if re.fullmatch(r"\d{3}", stem):
                row = by_index.get(int(stem) - COVER_NUMBER_OFFSET)
                if row:
                    offer(row["book_code"], "number", path)
                else:
                    problems.append(
                        f"{fn}: no book at number {int(stem) - COVER_NUMBER_OFFSET}")
                continue
            hits = [r for r in books.values() if norm(stem) in (
                norm(r["author_name"] + r["book_title"]),
                norm(r["author_name"] + r["book_title"] + r["category"] + r["publication_year"]))]
            if len(hits) == 1:
                offer(hits[0]["book_code"], "name", path)
            else:
                problems.append(f"{fn}: could not tell which book this is")
    return found, problems


def save_sizes(src, code):
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, (255, 255, 255))
            bg.paste(im, mask=im.getchannel("A"))
            im = bg
        else:
            im = im.convert("RGB")
        for size, (mw, mh, quality) in SIZES.items():
            out = im.copy()
            # never enlarges small covers
            out.thumbnail((mw, mh), Image.LANCZOS)
            os.makedirs(os.path.join(COVERS_DIR, size), exist_ok=True)
            out.save(os.path.join(COVERS_DIR, size, code + ".webp"),
                     "WEBP", quality=quality, method=6)


def main():
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        sys.exit(__doc__)
    init_db()
    db = connect()
    books = {r["book_code"]: r for r in db.execute("SELECT * FROM books")}
    found, problems = find_matches(sys.argv[1], books)

    rows = []
    for code in sorted(found):
        how, path = found[code]
        try:
            save_sizes(path, code)
        except Exception as e:                          # unreadable image: leave that book on the placeholder
            problems.append(
                f"{os.path.basename(path)}: could not be converted ({e})")
            continue
        rows.append((code, how, os.path.basename(path)))
    db.execute("BEGIN IMMEDIATE")
    for code, _how, _fn in rows:
        db.execute(
            "UPDATE books SET cover_image = ? WHERE book_code = ?", (code + ".webp", code))
    db.execute("COMMIT")

    with open(os.path.join(BASE_DIR, "covers_map.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(("book_code", "matched_by", "source_file"))
        w.writerows(rows)
    print(f"Covers created: {len(rows)} of {len(books)} books")
    missing = [c for c in books if c not in {r[0] for r in rows}]
    if missing:
        print(f"Books without a cover ({len(missing)}): " + ", ".join(
            sorted(missing)[:20]) + (" ..." if len(missing) > 20 else ""))
    for p in problems:
        print("  note:", p)


if __name__ == "__main__":
    main()

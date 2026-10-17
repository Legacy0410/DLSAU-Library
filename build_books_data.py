"""Converts booksdatabase.xlsx into books-data.js (the file the website reads).
Run again whenever you edit the spreadsheet:   python build_books_data.py
Requires: pip install pandas openpyxl
"""
import json
import os
import pandas as pd

SRC = "booksdatabase.xlsx"
OUT = "books_data.js"
# book covers made by build_covers.py
COVERS = os.path.join("web", "covers", "thumb")

df = pd.read_excel(SRC, dtype={"publication_year": str})
df = df.fillna("")
books = []
for r in df.to_dict("records"):
    books.append({
        "book_code": str(r["book_code"]).strip(),
        "author_name": str(r["author_name"]).strip(),
        "book_title": str(r["book_title"]).strip(),
        "category": str(r["category"]).strip(),
        "publication_year": str(r["publication_year"]).strip(),
        "is_borrowed": int(r["is_borrowed"]),
        "total_copies": int(r["total_copies"]),
        "available_copies": int(r["available_copies"]),
        # "" when the book has no cover yet: the page then shows the placeholder
        "cover_image": (str(r["book_code"]).strip() + ".webp")
        if os.path.isfile(os.path.join(COVERS, str(r["book_code"]).strip() + ".webp")) else "",
    })

with open(OUT, "w", encoding="utf-8") as f:
    f.write("/* Generated from booksdatabase.xlsx by build_books_data.py. Do not edit by hand. */\n")
    f.write("window.BOOKS_DATA = ")
    json.dump(books, f, ensure_ascii=False, indent=0)
    f.write(";\n")
print(f"Wrote {len(books)} books to {OUT}")

/* Book cover helper for the Library Catalog (and any other page that shows a book).
 *
 *   <script src="covers.js"></script>
 *
 *   BookCovers.img(book)                      -> HTML string for a cover <img> (thumbnail size)
 *   BookCovers.img(book, {size: "full"})      -> larger image, for detail views
 *   BookCovers.url(book, "thumb")             -> just the URL
 *   BookCovers.hydrate(rootElement)           -> fills every <img data-cover="BK-xxx-1000"> inside root
 *
 * "book" is an item from /api/books (it has cover_url / thumb_url) or from books_data.js
 * (it has cover_image), or simply {book_code: "..."}: the server answers /covers/... for a book
 * without a cover with a placeholder picture, so an image never shows as broken.
 */
(function () {
  var PLACEHOLDER = "/covers/placeholder.svg";
  var SIZES = { thumb: [240, 360], full: [600, 900] };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function url(book, size) {
    size = size === "full" ? "full" : "thumb";
    if (!book) return PLACEHOLDER;
    var direct = size === "full" ? book.cover_url : book.thumb_url;
    if (direct) return direct;
    var file = book.cover_image || (book.book_code ? book.book_code + ".webp" : "");
    return file ? "/covers/" + size + "/" + encodeURIComponent(file) : PLACEHOLDER;
  }

  // If a file still fails to load, swap in the placeholder once (no endless loop).
  function onError(img) {
    if (img.dataset.fallback) return;
    img.dataset.fallback = "1";
    img.src = PLACEHOLDER;
  }
  window.BookCovers = {
    url: url,
    placeholder: PLACEHOLDER,
    img: function (book, opts) {
      opts = opts || {};
      var size = opts.size === "full" ? "full" : "thumb";
      var dim = SIZES[size];
      var title = book && book.book_title ? book.book_title : "Book";
      return '<img class="' + esc(opts.className || "book-cover") + '" src="' + esc(url(book, size)) +
        '" alt="' + esc(opts.alt != null ? opts.alt : "Cover of " + title) +
        '" width="' + dim[0] / 2 + '" height="' + dim[1] / 2 + '" loading="lazy" decoding="async"' +
        ' style="aspect-ratio:2/3;object-fit:cover;background:#e9edf2"' +
        ' onerror="BookCovers._err(this)">';
    },
    hydrate: function (root) {
      (root || document).querySelectorAll("img[data-cover]").forEach(function (img) {
        if (img.dataset.hydrated) return;
        img.dataset.hydrated = "1";
        img.loading = "lazy"; img.decoding = "async";
        img.addEventListener("error", function () { onError(img); });
        img.src = url({ book_code: img.dataset.cover }, img.dataset.size);
      });
    },
    _err: onError
  };
})();

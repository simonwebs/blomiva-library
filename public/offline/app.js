/* Blomiva Library (Offline)
   Plain JavaScript, no framework, no network needed after install.
   Text rules here must match builder/build_pack.py. */
(function () {
  "use strict";

  var FORMAT = "blompack-1";
  var KEEP_VERSIONS = 3;          // older versions kept per book, for rollback
  var HISTORY_LIMIT = 30;
  var CHUNK_CHARS = 1200;
  var MAX_IMPORT_BYTES = 25 * 1024 * 1024;

  var LANGS = { en: "English", fr: "Français", other: "Other" };

  function $(id) { return document.getElementById(id); }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // ---------- text rules (same as build_pack.py) ----------
  function fold(s) {
    return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }
  function tokenize(s) {
    return fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  }
  function uniq(list) {
    var seen = {}, out = [];
    list.forEach(function (x) {
      if (!hasOwn(seen, x)) { seen[x] = true; out.push(x); }
    });
    return out;
  }
  function postings(terms, t) { return hasOwn(terms, t) ? terms[t] : []; }

  function buildTerms(chunks) {
    var terms = {};
    chunks.forEach(function (c, i) {
      uniq(tokenize(c.t)).forEach(function (t) {
        if (!hasOwn(terms, t)) terms[t] = [];
        terms[t].push(i);
      });
    });
    return terms;
  }

  function chunkText(text) {
    var paras = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)
      .map(function (p) { return p.trim(); }).filter(Boolean);
    var chunks = [], buf = "", n = 1;
    function flush() {
      if (buf.trim()) { chunks.push({ p: "section " + n, t: buf.trim() }); n++; }
      buf = "";
    }
    paras.forEach(function (p) {
      if (p.length > CHUNK_CHARS) {
        flush();
        for (var i = 0; i < p.length; i += CHUNK_CHARS) {
          buf = p.slice(i, i + CHUNK_CHARS);
          flush();
        }
        return;
      }
      if (buf.length + p.length > CHUNK_CHARS) flush();
      buf = buf ? buf + "\n\n" + p : p;
    });
    flush();
    return chunks;
  }

  // Turns LaTeX source into readable plain text. Approximate: keeps the body text,
  // section titles, and math content; drops comments, labels, citations and layout commands.
  // Must match latex_to_text() in build_pack.py.
  function latexToText(src) {
    var t = src.replace(/\r\n?/g, "\n");
    t = t.replace(/(^|[^\\])%.*$/gm, "$1");                 // comments
    var b = t.indexOf("\\begin{document}");
    if (b !== -1) t = t.slice(b + "\\begin{document}".length); // drop preamble
    var e = t.indexOf("\\end{document}");
    if (e !== -1) t = t.slice(0, e);
    t = t.replace(/\\(label|ref|eqref|cite|includegraphics|input|include|url)(\[[^\]]*\])?\{[^}]*\}/g, "");
    t = t.replace(/\\(begin|end)\{[^}]*\}(\[[^\]]*\])?/g, "\n");
    t = t.replace(/\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\{([^}]*)\}/g, "\n\n$2\n\n");
    t = t.replace(/\\\\/g, "\n").replace(/\\par\b/g, "\n\n").replace(/\\item\b/g, "\n- ");
    t = t.replace(/\\\[|\\\]|\$\$?/g, " ");                 // math delimiters, keep content
    for (var i = 0; i < 3; i++) {
      t = t.replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?\{([^{}]*)\}/g, "$2"); // keep argument text
    }
    t = t.replace(/\\[a-zA-Z]+\*?/g, " ");                  // remaining commands
    t = t.replace(/[{}~]/g, " ");
    return t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }

  function makePack(id, title, lang, version, chunks) {
    return {
      format: FORMAT,
      id: id,
      title: title,
      lang: lang,
      version: version,
      createdAt: new Date().toISOString(),
      chunks: chunks,
      terms: buildTerms(chunks)
    };
  }

  function validatePack(p) {
    if (!p || p.format !== FORMAT) throw new Error("This file is not a supported book file.");
    if (typeof p.id !== "string" || !p.id) throw new Error("This file could not be read.");
    if (typeof p.title !== "string" || !p.title) throw new Error("This file could not be read.");
    if (!(p.version >= 1) || Math.floor(p.version) !== p.version) throw new Error("This file could not be read.");
    if (!Array.isArray(p.chunks) || !p.terms || typeof p.terms !== "object") throw new Error("This file could not be read.");
  }

  // ---------- storage (IndexedDB) ----------
  var dbPromise = new Promise(function (resolve, reject) {
    var req = indexedDB.open("blomiva-offline", 1);
    req.onupgradeneeded = function () {
      var db = req.result;
      db.createObjectStore("books", { keyPath: "id" });
      db.createObjectStore("packs", { keyPath: "key" });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });

  function store(name, mode, make) {
    return dbPromise.then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(name, mode);
        var r = make(tx.objectStore(name));
        tx.oncomplete = function () { resolve(r.result); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error("This device could not save the book. Free some space and try again.")); };
      });
    });
  }
  function getBook(id) { return store("books", "readonly", function (s) { return s.get(id); }); }
  function allBooks() { return store("books", "readonly", function (s) { return s.getAll(); }); }
  function putBook(b) { return store("books", "readwrite", function (s) { return s.put(b); }); }
  function delBook(id) { return store("books", "readwrite", function (s) { return s.delete(id); }); }
  function getPack(key) { return store("packs", "readonly", function (s) { return s.get(key); }); }
  function putPack(key, pack) { return store("packs", "readwrite", function (s) { return s.put({ key: key, pack: pack }); }); }
  function delPack(key) { return store("packs", "readwrite", function (s) { return s.delete(key); }); }

  function inSeries(items, fn) {
    return items.reduce(function (p, item) {
      return p.then(function () { return fn(item); });
    }, Promise.resolve());
  }

  // ---------- version control ----------
  function logHistory(book, version, action) {
    var at = new Date().toISOString().slice(0, 16).replace("T", " ");
    book.history = (book.history || []).concat([{ v: version, action: action, at: at }]).slice(-HISTORY_LIMIT);
  }

  // Keeps the book's current version plus the newest KEEP_VERSIONS - 1 others.
  function pruneVersions(book) {
    var removable = book.versions.filter(function (v) { return v !== book.current; });
    var extra = removable.slice(0, Math.max(0, book.versions.length - KEEP_VERSIONS));
    return inSeries(extra, function (v) { return delPack(book.id + "@" + v); }).then(function () {
      book.versions = book.versions.filter(function (v) { return extra.indexOf(v) === -1; });
    });
  }

  // Stores a pack as a new version. A newer version becomes the one in use.
  function storePack(pack) {
    validatePack(pack);
    return getBook(pack.id).then(function (found) {
      var book = found || { id: pack.id, title: pack.title, lang: pack.lang, current: 0, versions: [], history: [] };
      if (book.versions.indexOf(pack.version) !== -1) {
        throw new Error("Version " + pack.version + " of this book is already on this device.");
      }
      return putPack(pack.id + "@" + pack.version, pack).then(function () {
        book.versions = book.versions.concat([pack.version]).sort(function (a, b) { return a - b; });
        if (pack.version > book.current) book.current = pack.version;
        logHistory(book, pack.version, "added");
        return pruneVersions(book);
      }).then(function () {
        return putBook(book);
      });
    });
  }

  function useVersion(bookId, version) {
    return getBook(bookId).then(function (book) {
      if (!book || book.versions.indexOf(version) === -1) throw new Error("That version is no longer on this device.");
      book.current = version;
      logHistory(book, version, "set as in use");
      return putBook(book);
    });
  }

  function deleteBook(book) {
    return inSeries(book.versions, function (v) { return delPack(book.id + "@" + v); })
      .then(function () { return delBook(book.id); });
  }

  // ---------- reading files ----------
  function readFile(file, asBinary) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error("Could not read that file.")); };
      if (asBinary) r.readAsArrayBuffer(file);
      else r.readAsText(file, "utf-8");
    });
  }

  // PDF reader (pdf.js) is loaded only when a PDF is added, so the app starts fast on old phones.
  var pdfjsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "vendor/pdf.min.js";
      s.onload = function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      };
      s.onerror = function () {
        pdfjsPromise = null;
        reject(new Error("Could not open the PDF reader. Reload the page and try again."));
      };
      document.head.appendChild(s);
    });
    return pdfjsPromise;
  }

  // Reads the text layer of each page, one page at a time (keeps memory low).
  function pdfToChunks(file) {
    return Promise.all([loadPdfJs(), readFile(file, true)]).then(function (res) {
      return res[0].getDocument({ data: new Uint8Array(res[1]) }).promise.then(function (doc) {
        var chunks = [], blank = 0, pages = doc.numPages;

        function readPage(n) {
          if (n > pages) return Promise.resolve();
          return doc.getPage(n).then(function (pg) {
            return pg.getTextContent().then(function (content) {
              var text = content.items.map(function (it) {
                return it.str + (it.hasEOL ? "\n" : " ");
              }).join("").replace(/[ \t]+/g, " ").trim();
              if (!text) blank++;
              for (var i = 0; i < text.length; i += CHUNK_CHARS) {
                var piece = text.slice(i, i + CHUNK_CHARS).trim();
                if (piece) chunks.push({ p: "page " + n, t: piece });
              }
            });
          }).then(function () { return readPage(n + 1); });
        }

        return readPage(1).then(function () {
          return { chunks: chunks, blank: blank, pages: pages };
        });
      });
    });
  }

  function saveChunks(chunks, target, title, lang) {
    if (!chunks.length) throw new Error("The file has no readable text.");
    if (target) {
      return getBook(target.id).then(function (book) {
        var v = Math.max.apply(null, book.versions) + 1;
        return storePack(makePack(book.id, book.title, book.lang, v, chunks))
          .then(function () { return "Saved."; });
      });
    }
    var id = "b-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    return storePack(makePack(id, title, lang, 1, chunks)).then(function () {
      return "Book added.";
    });
  }

  // ---------- text clean-up: broken words from PDFs, hyphen line breaks, messy spacing ----------
  // counts: how often each word appears in the book. It decides when a split word is really one word.
  function wordCounts(chunks) {
    var counts = {};
    chunks.forEach(function (c) {
      tokenize(c.t).forEach(function (w) { counts[w] = (counts[w] || 0) + 1; });
    });
    return counts;
  }
  function countOf(counts, w) { return counts && hasOwn(counts, w) ? counts[w] : 0; }

  // "peo-\nple" becomes "people". A real compound such as "well-\nknown" keeps its hyphen.
  function joinHyphenated(left, right, counts) {
    if (counts && countOf(counts, fold(left)) >= 3 && countOf(counts, fold(right)) >= 3 &&
        !countOf(counts, fold(left + right))) {
      return left + "-" + right;
    }
    return left + right;
  }

  // "c hurch" or "peo ple" become one word, but only when the joined word is common in the book
  // and at least one of the pieces is rare. "the re" and "in to" are left alone.
  function joinSplitWords(paragraph, counts) {
    var w = paragraph.split(" ");
    for (var i = 0; i < w.length - 1; i++) {
      var left = w[i], right = w[i + 1];
      var m = /^(\p{Ll}+)(.*)$/u.exec(right);
      if (!/^\p{L}+$/u.test(left) || !m) continue;
      var merged = left + m[1];
      var cm = countOf(counts, fold(merged)), cl = countOf(counts, fold(left)), cr = countOf(counts, fold(m[1]));
      if (cm >= 2 && Math.min(cl, cr) <= 2 && cm >= Math.max(cl, cr)) {
        w[i] = merged + m[2];
        w.splice(i + 1, 1);
        i--;
      }
    }
    return w.join(" ");
  }

  function cleanText(text, counts) {
    var t = String(text || "").replace(/­/g, "").replace(/ /g, " ").replace(/\r\n?/g, "\n");
    t = t.replace(/(\p{L}+)-[ \t]*\n[ \t]*(\p{Ll}\p{L}*)/gu, function (all, left, right) {
      return joinHyphenated(left, right, counts);
    });
    var paras = t.split(/\n[ \t]*\n/).map(function (p) {
      var one = p.replace(/[ \t]*\n[ \t]*/g, " ").replace(/[ \t]{2,}/g, " ").trim();
      if (counts) one = joinSplitWords(one, counts);
      return one;
    }).filter(Boolean);
    return paras.join("\n\n");
  }

  function cleanChunks(chunks) {
    var counts = wordCounts(chunks);
    return chunks.map(function (c) {
      return { p: c.p, t: cleanText(c.t, counts) };
    }).filter(function (c) { return c.t.trim(); });
  }

  // target: existing book (adds a new version), or null (adds a new book).
  function importFile(file, target, title, lang) {
    if (file.size > MAX_IMPORT_BYTES) {
      return Promise.reject(new Error("This file is larger than 25 MB and cannot be added here."));
    }
    var name = file.name.toLowerCase();

    if (/\.pdf$/.test(name)) {
      return pdfToChunks(file).then(function (res) {
        if (res.pages > 0 && res.blank === res.pages) {
          throw new Error("This PDF has no selectable text, so it is probably a scanned book. Scanned books cannot be read in this app yet.");
        }
        var note = res.blank ? " " + res.blank + " page(s) had no text and were skipped." : "";
        return saveChunks(cleanChunks(res.chunks), target, title, lang).then(function (msg) { return msg + note; });
      });
    }

    return readFile(file, false).then(function (raw) {
      var text = raw.replace(/^﻿/, "").trim();
      var isPack = /\.json$/.test(name) || (text.charAt(0) === "{" && text.indexOf(FORMAT) !== -1);

      if (isPack) {
        var pack;
        try { pack = JSON.parse(text); } catch (e) { throw new Error("This file could not be read. It may be damaged."); }
        if (target && pack.id !== target.id) throw new Error("This file belongs to a different book.");
        return storePack(pack).then(function () {
          return "Saved.";
        });
      }

      if (/\.tex$/.test(name)) text = latexToText(text);
      return saveChunks(cleanChunks(chunkText(text)), target, title, lang);
    });
  }

  // ---------- search ----------
  var packCache = {};

  function loadCurrentPacks(ids) {
    return allBooks().then(function (books) {
      var wanted = books.filter(function (b) { return ids.indexOf(b.id) !== -1 && b.current; });
      return Promise.all(wanted.map(function (b) {
        var key = b.id + "@" + b.current;
        if (packCache[key]) return packCache[key];
        return getPack(key).then(function (rec) {
          if (rec) packCache[key] = rec.pack;
          return packCache[key] || null;
        });
      }));
    });
  }

  // ---------- search: exact phrase, all words, any word ----------
  // Token positions in the original text, so highlights line up with what the reader sees.
  function tokenSpans(text) {
    var folded = foldUnits(text), re = /[\p{L}\p{N}\p{M}]+/gu, out = [], m;
    while ((m = re.exec(folded)) !== null) out.push({ s: m.index, e: m.index + m[0].length });
    return out;
  }

  function matchesAt(all, k, ptoks) {
    for (var j = 0; j < ptoks.length; j++) {
      if (k + j >= all.length || all[k + j] !== ptoks[j]) return false;
    }
    return true;
  }

  function makeHit(pack, idx, text, marks, score) {
    return {
      bookId: pack.id,
      book: pack.title,
      version: pack.version,
      packKey: pack.id + "@" + pack.version,
      idx: idx,
      page: pack.chunks[idx].p,
      text: text,
      marks: marks,
      score: score
    };
  }

  // mode: "phrase" = the exact words in order (a sentence or phrase, even across a passage break),
  // "all" = every word, "any" = at least one word.
  function searchPacks(query, packs, mode) {
    var ptoks = tokenize(query);
    var toks = uniq(ptoks);
    if (!toks.length) return [];
    var hits = [];

    packs.forEach(function (pack) {
      var chunks = pack.chunks;

      if (mode === "phrase") {
        postings(pack.terms, ptoks[0]).forEach(function (i) {
          var cur = chunks[i], next = chunks[i + 1];
          var combined = cur.t + (next ? "\n\n" + next.t : "");
          var all = tokenize(combined);
          var spans = tokenSpans(combined);
          var startLimit = tokenize(cur.t).length;   // only phrases that start in this passage
          var marks = [];
          for (var k = 0; k < startLimit; k++) {
            if (matchesAt(all, k, ptoks)) marks.push([spans[k].s, spans[k + ptoks.length - 1].e]);
          }
          if (marks.length) hits.push(makeHit(pack, i, combined, marks, 100 + marks.length));
        });
        return;
      }

      var counts = {};
      toks.forEach(function (t) {
        postings(pack.terms, t).forEach(function (i) { counts[i] = (counts[i] || 0) + 1; });
      });
      var wanted = {};
      toks.forEach(function (t) { wanted[t] = true; });

      Object.keys(counts).forEach(function (key) {
        var i = +key, n = counts[key];
        if (mode === "all" && n < toks.length) return;
        var text = chunks[i].t;
        var words = tokenize(text), spans = tokenSpans(text), marks = [];
        words.forEach(function (w, k) {
          if (wanted[w]) marks.push([spans[k].s, spans[k].e]);
        });
        hits.push(makeHit(pack, i, text, marks, n * 10));
      });
    });

    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, 100);
  }

  // Lowercases and strips accents one character at a time, so offsets match the original text.
  function foldUnits(text) {
    return text.split("").map(function (c) {
      var f = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      return f.length === 1 ? f : c;
    }).join("");
  }

  // Text nodes with <mark> around each [start, end] range that falls inside from..to.
  function renderMarked(text, marks, from, to) {
    var out = [], pos = from;
    marks.forEach(function (m) {
      if (m[1] <= pos || m[0] >= to) return;
      var s = Math.max(m[0], pos), e = Math.min(m[1], to);
      if (s > pos) out.push(text.slice(pos, s));
      out.push(h("mark", null, [text.slice(s, e)]));
      pos = e;
    });
    if (pos < to) out.push(text.slice(pos, to));
    return out;
  }

  // Picks a snippet that starts and ends on whole words, and on a sentence end when one is close.
  function snippetRange(text, marks) {
    var n = text.length, s = marks[0][0], e = marks[marks.length - 1][1];
    var from = Math.max(0, s - 160);
    if (from > 0) {
      var sp = text.indexOf(" ", from);
      if (sp !== -1 && sp < s) from = sp + 1;
    }
    var to = Math.min(n, e + 260);
    if (to < n) {
      var rest = text.slice(e, to + 160);
      var dot = rest.search(/[.!?](\s|$)/);
      if (dot !== -1) {
        to = e + dot + 1;
      } else {
        var sp2 = text.indexOf(" ", to);
        to = sp2 !== -1 ? sp2 : n;
      }
    }
    return { from: from, to: to };
  }

  function hitCard(hit) {
    var len = hit.text.length, marks = hit.marks;
    var range = marks.length ? snippetRange(hit.text, marks) : { from: 0, to: Math.min(len, 320) };
    var expanded = false;
    var textEl = h("p", { class: "hit-text" }, []);
    var more = h("button", { class: "linkbtn hit-more", type: "button" }, ["Show more"]);

    function paint() {
      var r = expanded ? { from: 0, to: len } : range;
      var nodes = renderMarked(hit.text, marks, r.from, r.to);
      if (r.from > 0) nodes.unshift("… ");
      if (r.to < len) nodes.push(" …");
      textEl.textContent = "";
      appendKid(textEl, nodes);
      more.textContent = expanded ? "Show less" : "Show more";
    }
    more.addEventListener("click", function (e) {
      e.stopPropagation();
      expanded = !expanded;
      paint();
    });
    paint();

    var showMore = range.from > 0 || range.to < len;
    var meta = hit.book + " · " + hit.page + " · v" + hit.version +
      (hit.marks.length > 1 ? " · " + hit.marks.length + " matches" : "");
    var card = h("article", { class: "hit", tabindex: "0", role: "button", "aria-label": "Open passage: " + hit.book }, [
      h("p", { class: "hit-meta" }, [meta]),
      textEl,
      h("span", { class: "hit-open" }, ["Open passage"]),
      showMore ? more : null
    ]);

    if (hit.uid !== undefined) {
      var remove = h("button", { class: "hit-remove", type: "button", "aria-label": "Remove this result" }, ["×"]);
      remove.addEventListener("click", function (e) { e.stopPropagation(); removeHit(hit.uid); });
      card.insertBefore(remove, card.firstChild);
    }

    card.addEventListener("click", function () { openPassage(hit); });
    card.addEventListener("keydown", function (e) {
      if (e.target !== card) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPassage(hit); }
    });
    return card;
  }

  // ---------- DOM helpers ----------
  function appendKid(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { appendKid(el, x); }); return; }
    el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  function h(tag, props, kids) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        if (k === "class") el.className = props[k];
        else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), props[k]);
        else el.setAttribute(k, props[k]);
      });
    }
    appendKid(el, kids || []);
    return el;
  }
  function notice(id, msg) { $(id).textContent = msg; }

  // Icons: one set for every icon button. Strings are our own static markup.
  var ICONS = {"speaker": "<path d=\"M11 5L6 9H3v6h3l5 4z\"/><path d=\"M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13\"/>", "mic": "<path d=\"M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z\"/><path d=\"M19 11a7 7 0 0 1-14 0M12 18v3\"/>", "stop": "<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\"/>",
    "home": "<path d=\"M3 11l9-8 9 8\"/><path d=\"M5 10v10h14V10\"/>", "bookmark": "<path d=\"M6 3h12v18l-6-4-6 4z\"/>","monitor": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M8 20h8M12 16v4\"/>", "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>", "moon": "<path d=\"M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z\"/>", "download": "<path d=\"M12 3v12M7 10l5 5 5-5M5 21h14\"/>", "share": "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><path d=\"M8.6 13.5l6.8 4M15.4 6.5l-6.8 4\"/>", "file": "<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z\"/><path d=\"M14 2v6h6\"/>", "folder": "<path d=\"M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>", "cloud": "<path d=\"M7 18a4.5 4.5 0 0 1-.9-8.9A6 6 0 0 1 18 10a4 4 0 0 1 0 8z\"/>", "plus": "<path d=\"M12 5v14M5 12h14\"/>", "trash": "<path d=\"M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14\"/>", "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>", "collapse": "<path d=\"M7 9l5-5 5 5M7 15l5 5 5-5\"/>", "pen": "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z\"/>", "reset": "<path d=\"M3 12a9 9 0 1 0 3-6.7L3 8\"/><path d=\"M3 3v5h5\"/>", "question": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01\"/>", "book": "<path d=\"M4 19.5A2.5 2.5 0 0 1 6.5 17H20\"/><path d=\"M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3\"/>"};
  function iconSvg(name) {
    var w = document.createElement("span");
    w.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || "") + "</svg>";
    return w.firstChild;
  }
  function iconBtn(name, label, cls) {
    return h("button", { type: "button", class: cls || "icon-chip", "aria-label": label, title: label }, [iconSvg(name)]);
  }

  // ---------- theme and network ----------
  function applyTheme(mode) {
    var root = document.documentElement;
    if (mode === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", mode);
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-choice]"), function (b) {
      var on = b.getAttribute("data-theme-choice") === mode;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function netState() {
    $("net").textContent = navigator.onLine ? "Online" : "Offline: search and saved books still work";
  }

  // ---------- search panel ----------
  var excluded = {};

  function updateFilterSummary() {
    var boxes = document.querySelectorAll("#book-filter input[type=checkbox]");
    var on = Array.prototype.filter.call(boxes, function (cb) { return cb.checked; }).length;
    if (!boxes.length) $("filter-summary").textContent = "Books";
    else $("filter-summary").textContent = "Books: " + on + " of " + boxes.length + " selected";
  }

  var currentBooks = [];

  function renderBookFilter() {
    var box = $("book-filter");
    box.textContent = "";
    allBooks().then(function (books) {
      currentBooks = books.filter(function (b) { return b.current; })
        .sort(function (a, b) { return a.title.localeCompare(b.title); });
      currentBooks.forEach(function (b) {
        var cb = h("input", { type: "checkbox", value: b.id });
        cb.checked = !excluded[b.id];
        cb.addEventListener("change", function () {
          if (cb.checked) delete excluded[b.id]; else excluded[b.id] = true;
          updateFilterSummary();
          fillBookPicks();
        });
        box.appendChild(h("label", { class: "check" }, [cb, b.title]));
      });
      if (!box.childNodes.length) box.appendChild(h("p", { class: "muted" }, ["No books yet. Add one in the Add tab."]));
      updateFilterSummary();
      fillBookPicks();
      renderWriteSources();
    });
  }

  // The "Search in" and "Look in" pickers mirror the checkboxes: one book chosen, or all books.
  function fillBookPicks() {
    var ids = selectedBookIds(), val = ids.length === 1 ? ids[0] : "";
    ["search-book", "ask-book"].forEach(function (id) {
      var sel = $(id);
      sel.textContent = "";
      sel.appendChild(h("option", { value: "" }, ["All my books"]));
      currentBooks.forEach(function (b) { sel.appendChild(h("option", { value: b.id }, [b.title])); });
      sel.value = val;
    });
  }

  function pickBook(value) {
    excluded = {};
    if (value) currentBooks.forEach(function (b) { if (b.id !== value) excluded[b.id] = true; });
    Array.prototype.forEach.call(document.querySelectorAll("#book-filter input[type=checkbox]"), function (cb) {
      cb.checked = !excluded[cb.value];
    });
    updateFilterSummary();
    fillBookPicks();
  }

  function selectedBookIds() {
    var boxes = document.querySelectorAll("#book-filter input[type=checkbox]");
    return Array.prototype.filter.call(boxes, function (cb) { return cb.checked; })
      .map(function (cb) { return cb.value; });
  }

  // ---------- results: remove one, clear book, clear all, collapse ----------
  var resultHits = [];
  var uidSeq = 0;
  var groupsOpen = true;

  function resultSummary() {
    var total = resultHits.length;
    if (!total) return "";
    var books = uniq(resultHits.map(function (x) { return x.bookId; })).length;
    return total + (total >= 100 ? "+" : "") + " passage" + (total === 1 ? "" : "s") +
      " in " + books + " book" + (books === 1 ? "" : "s") + ".";
  }

  function renderResults() {
    var box = $("results");
    box.textContent = "";
    $("result-tools").hidden = resultHits.length === 0;
    notice("status", resultSummary());

    var groups = {}, order = [];
    resultHits.forEach(function (hit) {
      if (!groups[hit.bookId]) { groups[hit.bookId] = []; order.push(hit.bookId); }
      groups[hit.bookId].push(hit);
    });

    order.forEach(function (id) {
      var list = groups[id];
      var clear = iconBtn("trash", "Clear this book's results", "icon-chip icon-chip-small");
      clear.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        removeBookHits(id);
      });
      var summary = h("summary", { class: "group-title" }, [
        h("span", null, [list[0].book + " · " + list.length + (list.length === 1 ? " passage" : " passages")]),
        clear
      ]);
      box.appendChild(h("details", { class: "group", open: "open" }, [summary, list.map(hitCard)]));
    });
  }

  function removeHit(uid) {
    resultHits = resultHits.filter(function (x) { return x.uid !== uid; });
    renderResults();
  }

  function removeBookHits(bookId) {
    resultHits = resultHits.filter(function (x) { return x.bookId !== bookId; });
    renderResults();
  }

  function clearAllResults() {
    resultHits = [];
    renderResults();
    notice("status", "Results cleared.");
  }

  function setCollapseLabel() {
    var b = $("collapse-all"), label = groupsOpen ? "Collapse all" : "Expand all";
    b.title = label;
    b.setAttribute("aria-label", label);
  }

  function toggleGroups() {
    groupsOpen = !groupsOpen;
    Array.prototype.forEach.call(document.querySelectorAll("#results details.group"), function (d) {
      d.open = groupsOpen;
    });
    setCollapseLabel();
  }

  function runSearch() {
    var q = $("q").value;
    var mode = $("mode").value;
    if (!tokenize(q).length) { notice("status", "Type a word, a phrase or a sentence to search."); return; }
    var ids = selectedBookIds();
    if (!ids.length) { notice("status", "Choose at least one book above."); return; }

    notice("status", "Searching…");
    loadCurrentPacks(ids).then(function (packs) {
      var hits = searchPacks(q, packs.filter(Boolean), mode);
      resultHits = hits.map(function (hit) { hit.uid = ++uidSeq; return hit; });
      renderResults();
      groupsOpen = true;
      setCollapseLabel();
      if (!hits.length) {
        notice("status", mode === "phrase"
          ? "No exact match. Check the spelling and punctuation, or try All words."
          : "No passages match. Check the spelling, or try another mode.");
      }
    }).catch(function () {
      notice("status", "The search could not finish. Try again.");
    });
  }

  // ---------- ask: answers taken from the selected books only ----------
  var STOP_WORDS = (function () {
    var list = "a an and are as at be by for from has have how in is it its of on or that the this to was were what when where which who why with " +
      "au aux avec ce ces dans de des du elle en est et il ils la le les leur ma mais mes ne pas pour qu que qui sa se ses son sur un une vous nous " +
      "je tu ou ont plus comme dont donc";
    var set = {};
    list.split(" ").forEach(function (w) { set[w] = true; });
    return set;
  })();

  function contentTerms(q) {
    return uniq(tokenize(q)).filter(function (w) { return w.length > 1 && !hasOwn(STOP_WORDS, w); });
  }

  // Splits text into sentences without regular expression lookbehind (not supported on older iPhones).
  function sentencesOf(text) {
    var parts = text.split(/([.!?]+[\s"”»)]*\s+|\n\s*\n)/), out = [], cur = "";
    for (var i = 0; i < parts.length; i++) {
      cur += parts[i];
      if (i % 2 === 1) { if (cur.trim()) out.push(cur.trim()); cur = ""; }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function marksFor(text, terms) {
    var words = tokenize(text), spans = tokenSpans(text), wanted = {}, marks = [];
    terms.forEach(function (t) { wanted[t] = true; });
    words.forEach(function (w, k) {
      if (hasOwn(wanted, w) && spans[k]) marks.push([spans[k].s, spans[k].e]);
    });
    return marks;
  }

  // Finds the sentence that covers the most question words, in the selected books.
  function findAnswer(terms, packs) {
    var phrase = terms.join(" "), best = null;
    packs.forEach(function (pack) {
      pack.chunks.forEach(function (chunk, idx) {
        sentencesOf(chunk.t).forEach(function (sentence) {
          var words = tokenize(sentence);
          if (words.length < 3 || words.length > 60) return;
          var seen = {};
          words.forEach(function (w) { seen[w] = true; });
          var matched = terms.filter(function (t) { return hasOwn(seen, t); }).length;
          var coverage = matched / terms.length;
          if (matched === 0 || coverage < 0.5) return;
          var inOrder = (" " + words.join(" ") + " ").indexOf(" " + phrase + " ") !== -1;
          var score = coverage * 100 + (inOrder ? 40 : 0) - words.length * 0.2;
          if (!best || score > best.score) {
            best = { pack: pack, idx: idx, sentence: sentence, score: score };
          }
        });
      });
    });
    return best;
  }

  function answerCard(best, terms) {
    var pack = best.pack, chunk = pack.chunks[best.idx];
    var hit = makeHit(pack, best.idx, chunk.t, marksFor(chunk.t, terms), 0);
    var open = h("button", { class: "btn-secondary", type: "button" }, ["Open full passage"]);
    open.addEventListener("click", function () { openPassage(hit); });
    var save = h("button", { class: "btn-secondary", type: "button" }, ["Save answer"]);
    save.addEventListener("click", function () {
      saveQuote(pack.id, { book: pack.title, page: chunk.p, version: pack.version }, best.sentence, "ask-status");
    });
    var listen = listenButton(function () { return best.sentence; }, function () { return pack.lang; }, "Listen to answer");
    return h("section", { class: "answer" }, [
      h("p", { class: "answer-label" }, ["Answer"]),
      h("p", { class: "answer-text" }, renderMarked(best.sentence, marksFor(best.sentence, terms), 0, best.sentence.length)),
      h("p", { class: "answer-source" }, [pack.title + " · " + chunk.p + " · v" + pack.version]),
      h("div", { class: "answer-actions" }, [open, save, listen])
    ]);
  }

  // ---------- math helper: arithmetic, percent, linear and quadratic equations ----------
  // A small, safe parser (no eval). Polynomials in x up to degree 2 are stored as coefficient arrays [c0, c1, c2].
  function trimPoly(p) { var q = p.slice(); while (q.length > 1 && q[q.length - 1] === 0) q.pop(); return q; }
  function padd(a, b, s) {
    var n = Math.max(a.length, b.length), r = [];
    for (var i = 0; i < n; i++) r.push((a[i] || 0) + s * (b[i] || 0));
    return trimPoly(r);
  }
  function pmul(a, b) {
    var r = [];
    a.forEach(function (x, i) { b.forEach(function (y, j) { r[i + j] = (r[i + j] || 0) + x * y; }); });
    for (var k = 0; k < r.length; k++) if (r[k] === undefined) r[k] = 0;
    if (r.length > 3) throw new Error("degree");
    return trimPoly(r);
  }
  function ppow(a, n) { var r = [1]; for (var i = 0; i < n; i++) r = pmul(r, a); return r; }

  function mathTokens(s) {
    var out = [], i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        var j = i;
        while (j < s.length && /[0-9.]/.test(s.charAt(j))) j++;
        var num = s.slice(i, j);
        if (!/^\d+(\.\d+)?$/.test(num)) throw new Error("number");
        out.push({ t: "n", v: parseFloat(num) });
        i = j;
        continue;
      }
      if (ch === "x") { out.push({ t: "x" }); i++; continue; }
      if ("+-*/^()%".indexOf(ch) !== -1) { out.push({ t: ch }); i++; continue; }
      throw new Error("symbol");
    }
    return out;
  }

  function mathParse(tokens) {
    var pos = 0;
    function peekT() { return tokens[pos] ? tokens[pos].t : null; }
    function eat(t) { if (peekT() === t) { pos++; return true; } return false; }
    function startsFactor() { var t = peekT(); return t === "n" || t === "x" || t === "("; }
    function expr() {
      var v = term();
      for (;;) {
        if (eat("+")) v = padd(v, term(), 1);
        else if (eat("-")) v = padd(v, term(), -1);
        else return v;
      }
    }
    function term() {
      var v = factor();
      for (;;) {
        if (eat("*")) v = pmul(v, factor());
        else if (eat("/")) {
          var d = factor();
          if (d.length > 1 || d[0] === 0) throw new Error("divide");
          v = v.map(function (x) { return x / d[0]; });
        }
        else if (startsFactor()) v = pmul(v, factor());   // implicit: 2x, 3(4+1)
        else return v;
      }
    }
    function factor() {
      var base = unary();
      if (eat("^")) {
        var e = factor();
        if (e.length > 1 || e[0] < 0 || Math.floor(e[0]) !== e[0]) throw new Error("power");
        return ppow(base, e[0]);
      }
      return base;
    }
    function unary() {
      if (eat("-")) return padd([0], factor(), -1);
      if (eat("+")) return factor();
      var v = primary();
      while (eat("%")) v = v.map(function (x) { return x / 100; });
      return v;
    }
    function primary() {
      var t = peekT();
      if (t === "n") { var n = tokens[pos].v; pos++; return [n]; }
      if (t === "x") { pos++; return [0, 1]; }
      if (eat("(")) {
        var v = expr();
        if (!eat(")")) throw new Error("paren");
        return v;
      }
      throw new Error("unexpected");
    }
    var result = expr();
    if (pos !== tokens.length) throw new Error("trailing");
    return result;
  }

  function formatNum(n) {
    if (!isFinite(n)) return "undefined";
    if (Math.abs(n) < 1e-12) return "0";
    if (Math.floor(n) === n && Math.abs(n) < 1e15) return String(n);
    return String(parseFloat(n.toPrecision(10)));
  }

  function polyText(p) {
    var parts = [];
    for (var i = p.length - 1; i >= 0; i--) {
      var c = p[i];
      if (c === 0 && p.length > 1) continue;
      var a = Math.abs(c), body;
      if (i === 0) body = formatNum(a);
      else body = (a === 1 ? "" : formatNum(a)) + (i === 1 ? "x" : "x²");
      parts.push({ sign: c < 0 ? "-" : "+", body: body });
    }
    if (!parts.length) return "0";
    var s = (parts[0].sign === "-" ? "-" : "") + parts[0].body;
    for (var k = 1; k < parts.length; k++) s += " " + parts[k].sign + " " + parts[k].body;
    return s;
  }

  // Turns what a student types into a plain expression, or "" when it is not maths.
  function normMath(raw) {
    var s = String(raw || "").trim();
    s = s.replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-")
      .replace(/²/g, "^2").replace(/³/g, "^3").replace(/X/g, "x");
    s = s.replace(/(\d)\s+x\s+(\d)/g, "$1*$2");
    s = s.replace(/^(please\s+)?(calculate|compute|evaluate|simplify|solve|find|what is|what's|whats|how much is|work out)\s*:?\s*/i, "");
    s = s.replace(/\?+$/, "").replace(/\s+/g, " ").trim();
    if (/=\s*$/.test(s) && s.split("=").length === 2) s = s.replace(/=\s*$/, "").trim();
    var percentOf = /^[0-9.]+\s*%\s*of\s*[0-9.]+$/i.test(s);
    if (!percentOf && !/^[0-9x+\-*\/^()%.=\s]+$/.test(s)) return "";
    return s;
  }

  function solveMath(raw) {
    var s = normMath(raw);
    if (!s) return null;
    try {
      var pct = /^([0-9.]+)\s*%\s*of\s*([0-9.]+)$/i.exec(s);
      if (pct) {
        var pv = parseFloat(pct[1]) * parseFloat(pct[2]) / 100;
        return { shown: pct[1] + "% of " + pct[2], answer: formatNum(pv), steps: [] };
      }
      var parts = s.split("=");
      if (parts.length > 2) return null;
      var left = mathParse(mathTokens(parts[0]));
      if (parts.length === 1) {
        if (left.length > 1) return null;
        return { shown: s, answer: formatNum(left[0]), steps: [] };
      }
      var p = padd(mathParse(mathTokens(parts[0])), mathParse(mathTokens(parts[1])), -1);
      var deg = p.length - 1;
      if (deg === 0) {
        return { shown: s, answer: p[0] === 0 ? "True for every value of x" : "No solution", steps: [] };
      }
      var steps = ["Move everything to one side: " + polyText(p) + " = 0"];
      if (deg === 1) {
        var x = -p[0] / p[1];
        if (p[0] !== 0) steps.push("Move the number to the other side: " + polyText([0, p[1]]) + " = " + formatNum(-p[0]));
        steps.push("Divide both sides by " + formatNum(p[1]) + ".");
        return { shown: s, answer: "x = " + formatNum(x), steps: steps };
      }
      if (deg === 2) {
        var a = p[2], b = p[1], c = p[0];
        var D = b * b - 4 * a * c;
        steps.push("Discriminant: b² − 4ac = " + formatNum(b * b) + " − 4 × " + formatNum(a) + " × " + formatNum(c) + " = " + formatNum(D));
        if (D < 0) {
          var re = formatNum(-b / (2 * a)), im = formatNum(Math.sqrt(-D) / (2 * Math.abs(a)));
          return { shown: s, answer: "No real solutions. Complex solutions: x = " + re + " ± " + im + "i", steps: steps };
        }
        var r1 = (-b + Math.sqrt(D)) / (2 * a), r2 = (-b - Math.sqrt(D)) / (2 * a);
        steps.push("Use x = (−b ± √D) / 2a.");
        var ans = D === 0 ? "x = " + formatNum(r1) : "x = " + formatNum(r1) + " or x = " + formatNum(r2);
        return { shown: s, answer: ans, steps: steps };
      }
      return null;
    } catch (err) {
      return null;
    }
  }

  function mathCard(res) {
    var card = h("section", { class: "answer math-answer", "data-section": "math" }, [
      h("div", { class: "section-head" }, [
        h("p", { class: "answer-label" }, ["Math answer"]),
        iconBtn("x", "Clear math answer", "icon-chip")
      ]),
      h("p", { class: "math-question" }, [res.shown]),
      h("p", { class: "math-result" }, [res.answer]),
      res.steps.length ? h("ol", { class: "math-steps" }, res.steps.map(function (st) { return h("li", null, [st]); })) : null
    ]);
    card.querySelector(".icon-chip").addEventListener("click", function () { card.remove(); });
    return card;
  }

  // ---------- writer sources: latest search/answer, or a whole book ----------
  function sampleBook(pack, n) {
    var total = pack.chunks.length, out = [];
    if (!total) return out;
    var count = Math.min(n, total);
    for (var i = 0; i < count; i++) {
      var idx = Math.floor((i * total) / count);
      out.push(makeHit(pack, idx, pack.chunks[idx].t, [], 0));
    }
    return out;
  }

  function renderWriteSources() {
    var sel = $("ai-source"), cur = sel.value || "last";
    sel.textContent = "";
    sel.appendChild(h("option", { value: "last" }, ["Latest search or answer"]));
    allBooks().then(function (books) {
      books.filter(function (b) { return b.current; })
        .sort(function (a, b) { return a.title.localeCompare(b.title); })
        .forEach(function (b) { sel.appendChild(h("option", { value: b.id }, ["Whole book: " + b.title])); });
      sel.value = cur;
      if (!sel.value) sel.value = "last";
    });
  }

  function writerSources(cb) {
    var src = $("ai-source").value, topic = $("ai-topic").value.trim();
    if (src === "last") {
      if (!lastSources.length) return cb(new Error("Search or ask first, or choose a whole book above."));
      return cb(null, lastSources.slice(0, 12), topic || lastTopic || "the selected passages");
    }
    loadCurrentPacks([src]).then(function (raw) {
      var pack = raw.filter(Boolean)[0];
      if (!pack) return cb(new Error("That book could not be opened. Check it in My books."));
      var sources = topic ? searchPacks(topic, [pack], "any").slice(0, 12) : [];
      if (!sources.length) sources = sampleBook(pack, 12);
      cb(null, sources, topic || pack.title);
    }).catch(function () {
      cb(new Error("The book could not be read. Try again."));
    });
  }

  function runAsk() {
    var q = $("question").value;
    var box = $("answer");
    box.textContent = "";
    var math = solveMath(q);
    if (math) {
      box.appendChild(mathCard(math));
      notice("ask-status", "Math answer. Type words from a book to search it.");
      speakIfVoice("The answer is " + math.answer + ".", "en");
      return;
    }
    var terms = contentTerms(q);
    if (!terms.length) { notice("ask-status", "Use a few specific words in your question."); return; }
    var ids = selectedBookIds();
    if (!ids.length) { notice("ask-status", "Choose at least one book above."); return; }

    notice("ask-status", "Looking through your books…");
    loadCurrentPacks(ids).then(function (raw) {
      var packs = raw.filter(Boolean);
      var best = findAnswer(terms, packs);
      var support = searchPacks(q, packs, "any").slice(0, 6);
      lastSources = (best
        ? [makeHit(best.pack, best.idx, best.pack.chunks[best.idx].t, marksFor(best.pack.chunks[best.idx].t, terms), 0)]
        : []).concat(support);
      lastTopic = q;
      updateWriter();
      if (!best && !support.length) {
        notice("ask-status", "No passage in the selected books answers this. Try other words.");
        return;
      }
      notice("ask-status", best
        ? "Answer found in your books."
        : "No direct answer. Related passages are shown below.");
      speakIfVoice(best
        ? "Answer. " + best.sentence + ". From " + best.pack.title + ", " + best.pack.chunks[best.idx].p + "."
        : "I could not find a direct answer in the selected books.", best ? best.pack.lang : "en");
      if (best) box.appendChild(answerCard(best, terms));
      if (support.length) {
        var related = h("div", { "data-section": "related" }, [
          h("div", { class: "section-head" }, [
            h("p", { class: "section-title" }, ["Related passages"]),
            iconBtn("x", "Hide related passages", "icon-chip")
          ]),
          support.map(function (hit) { return hitCard(hit); })
        ]);
        related.querySelector(".icon-chip").addEventListener("click", function () { related.remove(); });
        box.appendChild(related);
        applyLayout();
      }
    }).catch(function () {
      notice("ask-status", "The question could not be answered. Try again.");
    });
  }

  // ---------- passage viewer (opens from a search result) ----------
  var viewer = null;   // { hit, pack, idx, fromHit, matchAt }

  function viewerText() {
    if (!viewer) return "";
    if (viewer.fromHit || !viewer.pack) return viewer.hit.text;
    return viewer.pack.chunks[viewer.idx].t;
  }

  function openPassage(hit) {
    var known = packCache[hit.packKey];
    var lookup = known ? Promise.resolve(known) : getPack(hit.packKey).then(function (rec) {
      return rec ? rec.pack : null;
    });
    lookup.catch(function () { return null; }).then(function (pack) {
      // Opens even if the book can't be read again: the matching text is already in the result.
      viewer = { hit: hit, pack: pack || null, idx: hit.idx, fromHit: true, matchAt: 0 };
      renderViewer();
      $("modal").hidden = false;
      document.body.classList.add("modal-open");
      $("modal-close").focus();
    });
  }

  function renderViewer() {
    var v = viewer, hit = v.hit, pack = v.pack;
    var text = viewerText();
    var marks = v.fromHit ? hit.marks : [];
    var pageLabel = v.pack && !v.fromHit ? v.pack.chunks[v.idx].p : hit.page;

    $("modal-title").textContent = hit.book;
    $("modal-sub").textContent = pageLabel + " · v" + hit.version;

    var body = $("modal-body");
    body.textContent = "";
    body.appendChild(h("p", { class: "passage" }, renderMarked(text, marks, 0, text.length)));
    body.scrollTop = 0;

    var count = body.querySelectorAll("mark").length;
    $("match-nav").hidden = count < 2;
    if (count >= 2) scrollToMatch();

    $("modal-prev").disabled = !pack || v.idx <= 0;
    $("modal-next").disabled = !pack || v.idx >= pack.chunks.length - 1;
  }

  function scrollToMatch() {
    var body = $("modal-body");
    var marks = body.querySelectorAll("mark");
    if (!marks.length) return;
    var i = viewer.matchAt;
    Array.prototype.forEach.call(marks, function (m) { m.classList.remove("current"); });
    var current = marks[i] || marks[0];
    current.classList.add("current");
    body.scrollTop = Math.max(0, current.offsetTop - body.clientHeight / 3);
    $("match-count").textContent = "Match " + (i + 1) + " of " + marks.length;
  }

  function stepMatch(delta) {
    if (!viewer) return;
    var n = $("modal-body").querySelectorAll("mark").length;
    if (n < 2) return;
    viewer.matchAt = (viewer.matchAt + delta + n) % n;
    scrollToMatch();
  }

  function stepPassage(delta) {
    if (!viewer || !viewer.pack) return;
    var next = viewer.idx + delta;
    if (next < 0 || next >= viewer.pack.chunks.length) return;
    viewer.idx = next;
    viewer.fromHit = false;
    viewer.matchAt = 0;
    renderViewer();
  }

  function closeViewer() {
    stopSpeaking();
    if ($("modal").hidden) return;
    $("modal").hidden = true;
    document.body.classList.remove("modal-open");
    viewer = null;
  }

  // Keeps Tab focus inside the open passage window.
  function trapFocus(e) {
    if (e.key !== "Tab") return;
    var items = Array.prototype.filter.call(
      $("modal").querySelectorAll("button:not([disabled])"),
      function (b) { return b.offsetParent !== null; }
    );
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function copyPassage() {
    var btn = $("modal-copy");
    if (!viewer || !navigator.clipboard || !navigator.clipboard.writeText) {
      notice("status", "Copy is not available in this browser. Select the text instead.");
      return;
    }
    navigator.clipboard.writeText(viewerText()).then(function () {
      btn.textContent = "Copied";
      setTimeout(function () { btn.textContent = "Copy text"; }, 1500);
    }).catch(function () {
      notice("status", "Copy failed. Select the text instead.");
    });
  }

  // ---------- AI writing: any AI service the user enables ----------
  // Supported: OpenAI, Anthropic (Claude), Google Gemini, and any OpenAI-compatible service
  // (Groq, Mistral, OpenRouter, DeepSeek, Ollama on your own computer, and similar).
  var AI_STORE = "blomiva-ai-settings";
  var AI_PROVIDERS = [
    { id: "openai", label: "OpenAI (ChatGPT)", kind: "openai", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    { id: "anthropic", label: "Anthropic (Claude)", kind: "anthropic", baseUrl: "https://api.anthropic.com/v1", model: "claude-haiku-5-5" },
    { id: "gemini", label: "Google (Gemini)", kind: "gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", model: "gemini-2.0-flash" },
    { id: "compatible", label: "Other OpenAI-compatible service", kind: "openai", baseUrl: "", model: "" }
  ];
  var TYPE_TASK = {
    teaching: "a teaching lesson with a clear title, an opening, three main points, and a short application for the listener",
    sermon: "a sermon with a title, an introduction, three main points, an illustration, an application, and a closing prayer",
    summary: "a clear summary with a title and short bullet points",
    article: "an article with a title, a short introduction, clear sections with headings, and a conclusion",
    explain: "a simple explanation for a student, in plain words, with one worked example and three questions to check understanding"
  };
  var LENGTH_WORDS = { short: "about 300 words", medium: "about 600 words", long: "about 1000 words" };
  var LANG_NAMES = { en: "English", fr: "French" };
  var lastSources = [], lastTopic = "";

  function loadAiSettings() {
    try { return JSON.parse(localStorage.getItem(AI_STORE)) || {}; } catch (e) { return {}; }
  }
  function saveAiSettings(s) {
    try { localStorage.setItem(AI_STORE, JSON.stringify(s)); return true; } catch (e) { return false; }
  }
  function providerById(id) {
    var found = AI_PROVIDERS.filter(function (p) { return p.id === id; })[0];
    return found || AI_PROVIDERS[0];
  }

  function fetchWithTimeout(url, opts, ms) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : null;
    if (ctrl) opts.signal = ctrl.signal;
    function done() { if (timer) clearTimeout(timer); }
    return fetch(url, opts).then(function (res) { done(); return res; }, function () {
      done();
      throw new Error("Could not reach the AI service. Check the internet connection and the address.");
    });
  }

  function aiError(status) {
    if (status === 401 || status === 403) return new Error("The AI key was rejected. Check it in AI settings.");
    if (status === 404) return new Error("The AI model or address was not found. Check them in AI settings.");
    if (status === 429) return new Error("The AI service is busy or has no credit left. Try again later.");
    return new Error("The AI service could not complete the request. Try again.");
  }

  var FORMAT_RULES = {
    paragraphs: "Write clean, well-organized paragraphs under short headings. Never break words, never leave hyphens at line ends, and keep each paragraph focused on one idea.",
    outline: "Format the whole answer as an outline: a title, then numbered main points, each with indented sub-points. Use short lines, not long paragraphs."
  };

  function buildPrompt(type, length, lang, topic, sources, format) {
    var system = "You help write " + TYPE_TASK[type] + ". Use only the numbered passages provided. " +
      "Do not add facts that are not in the passages. After each point, cite the passage it uses, such as [1] or [2]. " +
      "Do not write a list of references: the app adds a Sources list with the same numbers. " +
      "If the passages do not cover the topic, say so plainly. Write in " + LANG_NAMES[lang] + ". " +
      (FORMAT_RULES[format] || FORMAT_RULES.paragraphs) + " " +
      "Length: " + LENGTH_WORDS[length] + ".";
    var budget = 12000, used = 0, lines = [];
    sources.forEach(function (s, i) {
      var clean = cleanText(s.text, null);
      var t = clean.length > 2500 ? clean.slice(0, 2500) : clean;
      if (used + t.length > budget) return;
      used += t.length;
      lines.push("[" + (i + 1) + "] " + s.book + ", " + s.page + " (version " + s.version + "):\n" + t);
    });
    return {
      system: system,
      user: "Topic: " + topic + "\n\nPassages:\n\n" + lines.join("\n\n")
    };
  }

  function callAi(settings, prompt) {
    var p = providerById(settings.provider);
    var base = (settings.baseUrl || p.baseUrl || "").replace(/\/+$/, "");
    var model = settings.model || p.model;
    var key = settings.apiKey || "";
    if (!base) return Promise.reject(new Error("Enter the address of your AI service in AI settings."));
    if (!model) return Promise.reject(new Error("Enter a model name in AI settings."));

    var req;
    if (p.kind === "anthropic") {
      req = {
        url: base + "/messages",
        headers: {
          "content-type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        },
        body: { model: model, max_tokens: 2000, system: prompt.system,
          messages: [{ role: "user", content: prompt.user }] },
        read: function (j) {
          return (j.content || []).filter(function (b) { return b.type === "text"; })
            .map(function (b) { return b.text; }).join("\n");
        }
      };
    } else if (p.kind === "gemini") {
      req = {
        url: base + "/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key),
        headers: { "content-type": "application/json" },
        body: { systemInstruction: { parts: [{ text: prompt.system }] },
          contents: [{ role: "user", parts: [{ text: prompt.user }] }],
          generationConfig: { temperature: 0.3 } },
        read: function (j) {
          var c = (j.candidates || [])[0];
          return c && c.content ? c.content.parts.map(function (x) { return x.text; }).join("") : "";
        }
      };
    } else {
      var headers = { "content-type": "application/json" };
      if (key) headers.Authorization = "Bearer " + key;
      req = {
        url: base + "/chat/completions",
        headers: headers,
        body: { model: model, temperature: 0.3, messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user }
        ] },
        read: function (j) {
          return j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "";
        }
      };
    }

    return fetchWithTimeout(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body) }, 120000)
      .then(function (res) {
        if (!res.ok) throw aiError(res.status);
        return res.json();
      })
      .then(function (json) {
        var text = String(req.read(json) || "").trim();
        if (!text) throw new Error("The AI service returned no text. Try again.");
        return text;
      });
  }

  function updateWriter() {
    notice("ai-sources", lastSources.length
      ? "Latest search or answer: " + lastSources.length + " passage" + (lastSources.length === 1 ? "" : "s") + " ready."
      : "Search or ask first, or choose a whole book.");
  }

  function fillAiSettings() {
    var s = loadAiSettings();
    var sel = $("ai-provider");
    sel.textContent = "";
    AI_PROVIDERS.forEach(function (p) {
      sel.appendChild(h("option", { value: p.id }, [p.label]));
    });
    sel.value = s.provider || AI_PROVIDERS[0].id;
    var p = providerById(sel.value);
    $("ai-url").value = s.baseUrl !== undefined ? s.baseUrl : "";
    $("ai-url").placeholder = p.baseUrl || "https://your-service.example.com/v1";
    $("ai-model").value = s.model !== undefined ? s.model : "";
    $("ai-model").placeholder = p.model || "model name";
    $("ai-key").value = "";
    $("ai-key").placeholder = s.apiKey ? "Saved on this device" : "Enter your API key";
    $("ai-url-row").hidden = p.id !== "compatible";
  }

  function saveAi() {
    var old = loadAiSettings();
    var typed = $("ai-key").value.trim();
    var s = {
      provider: $("ai-provider").value,
      baseUrl: $("ai-url").value.trim(),
      model: $("ai-model").value.trim(),
      apiKey: typed || old.apiKey || ""
    };
    if (!saveAiSettings(s)) { notice("ai-status", "This browser would not save the settings."); return; }
    fillAiSettings();
    notice("ai-status", "Saved on this device.");
  }

  function forgetAiKey() {
    var s = loadAiSettings();
    delete s.apiKey;
    saveAiSettings(s);
    fillAiSettings();
    notice("ai-status", "Key removed from this device.");
  }

  function runWrite() {
    var type = $("ai-type").value, length = $("ai-length").value, lang = $("ai-lang").value;
    var format = $("ai-format").value;
    var settings = loadAiSettings();
    if (!settings.provider) { notice("ai-write-status", "Choose an AI service in AI settings first."); return; }
    if (!navigator.onLine) { notice("ai-write-status", "Writing needs an internet connection, or an AI service on your network."); return; }

    notice("ai-write-status", "Reading the passages…");
    $("ai-run").disabled = true;
    writerSources(function (err, sources, topic) {
      if (err) {
        notice("ai-write-status", err.message);
        $("ai-run").disabled = false;
        return;
      }
      var prompt = buildPrompt(type, length, lang, topic, sources, format);
      notice("ai-write-status", "Writing…");
      callAi(settings, prompt).then(function (text) {
        var style = citeStyle();
        return Promise.all(sources.map(function (s, i) {
          return sourceOf(s.bookId, { book: s.book, page: s.page, version: s.version }).then(function (src) {
            return "[" + (i + 1) + "] " + citeOne(style, src);
          });
        })).then(function (lines) {
          var full = text + (lines.length ? "\n\nSources (" + STYLE_LABEL[style] + ")\n" + lines.join("\n") : "");
          $("ai-text").textContent = full;
          $("ai-output").hidden = false;
          return full;
        });
      }).then(function () {
        notice("ai-write-status", "Check citations against the passages before use.");
      }).catch(function (e) {
        notice("ai-write-status", e.message);
      }).then(function () {
        $("ai-run").disabled = false;
      });
    });
  }

  function copyAiText() {
    var text = $("ai-text").textContent;
    if (!navigator.clipboard || !navigator.clipboard.writeText) { notice("ai-write-status", "Copy is not available here. Select the text instead."); return; }
    navigator.clipboard.writeText(text).then(function () {
      notice("ai-write-status", "Copied.");
    });
  }

  function downloadAiText() {
    var blob = new Blob([$("ai-text").textContent], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "blomiva-writing.txt";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function writeFromResults() {
    lastSources = resultHits.slice(0, 12);
    lastTopic = $("q").value.trim();
    showTab("write");
    updateWriter();
  }

  // ---------- citations, saved quotes and book details (for projects and theses) ----------
  var NOTES_KEY = "blomiva-notes", CITE_KEY = "blomiva-cite-style";
  var STYLE_LABEL = { apa: "APA", mla: "MLA", chicago: "Chicago" };
  var LONG_QUOTE_WORDS = 120;

  function loadNotes() {
    try { return JSON.parse(localStorage.getItem(NOTES_KEY)) || []; } catch (e) { return []; }
  }
  function saveNotes(list) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  function citeStyle() {
    try {
      var s = localStorage.getItem(CITE_KEY);
      return STYLE_LABEL[s] ? s : "apa";
    } catch (e) { return "apa"; }
  }
  function setCiteStyle(v) {
    try { localStorage.setItem(CITE_KEY, v); } catch (e) { /* storage blocked: style still applies */ }
    $("notes-style").value = v;
    $("modal-cite-style").value = v;
    renderNotes();
  }

  // Book details the owner types in (author, year, publisher, rights) for a correct citation.
  function sourceOf(bookId, fallback) {
    return getBook(bookId).catch(function () { return null; }).then(function (info) {
      info = info || {};
      return {
        title: info.title || fallback.book,
        author: info.author || "",
        year: info.year || "",
        publisher: info.publisher || "",
        rights: info.rights || "",
        page: fallback.page,
        version: fallback.version
      };
    });
  }

  function citeOne(style, s) {
    var a = s.author || "", t = s.title || "", y = s.year || "n.d.", p = s.publisher || "";
    var v = "version " + s.version, loc = s.page || "", out;
    if (style === "mla") {
      out = [a ? a + "." : "", t + " (" + v + ").",
        p ? p + ", " + (s.year || "n.d.") + "." : (s.year ? s.year + "." : ""),
        loc ? loc + "." : ""];
    } else if (style === "chicago") {
      out = [a ? a + "." : "", s.year ? s.year + "." : "", t + ". " + v + ".",
        p ? p + "." : "", loc ? loc + "." : ""];
    } else {
      out = [a ? a + " (" + y + ")." : t + " (" + y + ").",
        a ? t + " (" + v + ")." : "(" + v + ").",
        p ? p + "." : "", loc ? "(" + loc + ")." : ""];
    }
    return out.filter(Boolean).join(" ").replace(/\.\./g, ".");
  }

  function saveQuote(bookId, fallback, text, statusId) {
    var quote = String(text || "").trim();
    if (!quote) return;
    var long = quote.split(/\s+/).length > LONG_QUOTE_WORDS;
    sourceOf(bookId, fallback).then(function (src) {
      var list = loadNotes();
      list.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        text: quote.slice(0, 2000),
        src: src,
        at: new Date().toISOString().slice(0, 10)
      });
      if (!saveNotes(list)) { notice(statusId, "This browser would not save the quote."); return; }
      renderNotes();
      notice(statusId, long
        ? "Saved. This is a long passage: check its copyright and permission rules before you reuse it."
        : "Saved.");
    });
  }

  function renderNotes() {
    var list = $("notes-list"), style = citeStyle();
    list.textContent = "";
    var notes = loadNotes();
    if (!notes.length) {
      list.appendChild(h("li", { class: "muted" }, ["No saved quotes yet. Use Save quote in a passage, or Save answer in Ask."]));
      return;
    }
    notes.forEach(function (n) {
      var del = iconBtn("x", "Remove this quote", "icon-chip icon-chip-small");
      del.addEventListener("click", function () {
        saveNotes(loadNotes().filter(function (x) { return x.id !== n.id; }));
        renderNotes();
      });
      list.appendChild(h("li", { class: "note" }, [
        h("div", { class: "note-head" }, [
          h("span", { class: "note-title" }, [n.src.title + " · " + n.src.page]),
          del
        ]),
        h("blockquote", { class: "note-quote" }, [n.text.length > 300 ? n.text.slice(0, 300) + "…" : n.text]),
        h("p", { class: "note-cite" }, [citeOne(style, n.src)])
      ]));
    });
  }

  function downloadNotes() {
    var notes = loadNotes(), style = citeStyle();
    if (!notes.length) { notice("notes-status", "Save a quote first."); return; }
    var refs = [];
    notes.forEach(function (n) {
      var r = citeOne(style, n.src);
      if (refs.indexOf(r) === -1) refs.push(r);
    });
    refs.sort();
    var text = "Bibliography (" + STYLE_LABEL[style] + ")\n\n" + refs.join("\n\n") +
      "\n\nSaved quotes\n\n" + notes.map(function (n, i) {
        return (i + 1) + ". “" + n.text + "”\n   " + citeOne(style, n.src) + " (saved " + n.at + ")";
      }).join("\n\n") +
      "\n\nCheck the rights of each source before you publish quoted text.\n";
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "blomiva-bibliography.txt";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    notice("notes-status", "Bibliography downloaded.");
  }

  function copyCitation() {
    var v = viewer;
    if (!v) return;
    var hit = v.hit;
    var page = v.pack && !v.fromHit ? v.pack.chunks[v.idx].p : hit.page;
    sourceOf(hit.bookId, { book: hit.book, page: page, version: hit.version }).then(function (src) {
      var text = citeOne(citeStyle(), src);
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        notice("modal-status", "Copy is not available here. Citation: " + text);
        return;
      }
      return navigator.clipboard.writeText(text).then(function () {
        notice("modal-status", "Citation copied.");
      });
    });
  }

  // Book details form: author, year, publisher and rights, used by citations.
  function detailsForm(b) {
    var f = h("form", { class: "details-form" }, [
      h("label", null, ["Author", h("input", { type: "text", name: "author", value: b.author || "", autocomplete: "off" })]),
      h("label", null, ["Year", h("input", { type: "text", name: "year", value: b.year || "", inputmode: "numeric", placeholder: "e.g. 2019" })]),
      h("label", null, ["Publisher", h("input", { type: "text", name: "publisher", value: b.publisher || "", autocomplete: "off" })]),
      h("label", null, ["Rights and permission (for example: public domain, my own book, permission granted)",
        h("input", { type: "text", name: "rights", value: b.rights || "", autocomplete: "off" })]),
      h("button", { type: "submit", class: "btn-secondary" }, ["Save details"])
    ]);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var year = f.elements.year.value.trim();
      if (year && !/^\d{4}$/.test(year)) { notice("books-status", "Enter the year as four digits, such as 2019."); return; }
      getBook(b.id).then(function (book) {
        if (!book) throw new Error("This book could not be found.");
        book.author = f.elements.author.value.trim();
        book.year = year;
        book.publisher = f.elements.publisher.value.trim();
        book.rights = f.elements.rights.value.trim();
        return putBook(book);
      }).then(function () {
        notice("books-status", "Citation details saved.");
        renderBooks();
      }).catch(function (err) { notice("books-status", err.message); });
    });
    return f;
  }

  // ---------- audio: read aloud (text to speech) and speak instead of typing ----------
  var speechOk = typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined";
  var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var speakToken = 0, speakingBtn = null;

  function setPressed(btn, on) {
    if (!btn) return;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("on", on);
    var label = on ? "Stop listening" : btn._label;
    btn.setAttribute("aria-label", label);
    btn.title = label;
    var span = btn.querySelector("span");
    if (span) span.textContent = label;
  }

  function stopSpeaking() {
    speakToken++;
    if (speechOk) window.speechSynthesis.cancel();
    if (speakingBtn) setPressed(speakingBtn, false);
    speakingBtn = null;
  }

  // Reads sentence by sentence, so long texts keep playing on phones.
  function speakText(text, lang, btn) {
    if (!speechOk) return;
    stopSpeaking();
    var parts = sentencesOf(text);
    if (!parts.length) return;
    var token = speakToken, i = 0, tag = lang === "fr" ? "fr-FR" : "en-US";
    speakingBtn = btn;
    setPressed(btn, true);
    function finish() {
      if (token !== speakToken) return;
      speakingBtn = null;
      setPressed(btn, false);
    }
    function next() {
      if (token !== speakToken) return;
      if (i >= parts.length) { finish(); return; }
      var u = new SpeechSynthesisUtterance(parts[i++]);
      u.lang = tag;
      u.onend = next;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
    }
    next();
  }

  function listenButton(getText, getLang, label) {
    var btn = h("button", { type: "button", class: "btn-secondary listen-btn", "aria-pressed": "false", "aria-label": label, title: label },
      [iconSvg("speaker"), h("span", null, [label])]);
    btn._label = label;
    if (!speechOk) btn.hidden = true;
    btn.addEventListener("click", function () {
      if (speakingBtn === btn) { stopSpeaking(); return; }
      var text = getText();
      if (text) speakText(text, getLang(), btn);
    });
    return btn;
  }

  var VOICE_KEY = "blomiva-voice-answers";
  function voiceAnswersOn() {
    try { return localStorage.getItem(VOICE_KEY) === "1"; } catch (e) { return false; }
  }
  function setVoiceAnswers(on) {
    try { localStorage.setItem(VOICE_KEY, on ? "1" : "0"); } catch (e) { /* storage blocked */ }
    $("voice-answers").checked = on;
  }
  // Reads an answer aloud when the "Read answers aloud" switch is on.
  function speakIfVoice(text, lang) {
    if (voiceAnswersOn() && speechOk) speakText(text, lang, null);
  }

  // Speak a search or question. Words appear as you talk. When you stop speaking for a moment,
  // the search or question runs by itself. Tapping the microphone again also submits.
  var SILENCE_MS = 2500, FIRST_SILENCE_MS = 8000;
  function setupVoice(btnId, inputId, statusId, runFn) {
    var btn = $(btnId);
    if (!SpeechRec) return;
    btn.hidden = false;
    btn.addEventListener("click", function () {
      if (btn._rec) { btn._rec.stop(); return; }
      var rec = new SpeechRec(), committed = "", interim = "", timer = null, submitted = false;
      btn._rec = rec;
      rec.lang = (navigator.language || "en-US");
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      function heard() { return (committed + " " + interim).trim(); }
      function showWords() { $(inputId).value = heard(); $(inputId).dispatchEvent(new Event("input")); }
      function submit() {
        if (submitted) return;
        submitted = true;
        clearTimeout(timer);
        try { rec.stop(); } catch (e) { /* already stopped */ }
        if (runFn === runAsk) setVoiceAnswers(true);
        runFn();
      }
      function finish() {
        if (submitted) return;
        if (heard()) submit();
        else {
          submitted = true;
          clearTimeout(timer);
          notice(statusId, "I did not hear anything. Tap the microphone and try again.");
        }
      }
      function armSilence(ms) {
        clearTimeout(timer);
        timer = setTimeout(finish, ms);
      }

      rec.onstart = function () {
        btn.classList.add("on");
        btn.setAttribute("aria-pressed", "true");
        notice(statusId, "Listening… the search starts when you pause.");
        armSilence(FIRST_SILENCE_MS);
      };
      rec.onresult = function (e) {
        interim = "";
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var t = e.results[i][0].transcript;
          if (e.results[i].isFinal) committed = (committed + " " + t).trim();
          else interim += t;
        }
        showWords();
        armSilence(SILENCE_MS);
      };
      rec.onerror = function (e) {
        if (submitted) return;
        submitted = true;
        clearTimeout(timer);
        var err = e && e.error;
        notice(statusId, err === "network"
          ? "Voice search needs an internet connection. You can type instead."
          : err === "not-allowed"
            ? "Microphone access is blocked. Allow it in browser settings, or type."
            : "Voice input did not work. Try again or type.");
      };
      rec.onend = function () {
        btn.classList.remove("on");
        btn.setAttribute("aria-pressed", "false");
        btn._rec = null;
        finish();
      };
      try { rec.start(); } catch (e) { rec.onerror({ error: "unknown" }); }
    });
  }

  // ---------- customize: show or hide parts of the page (kept on this device) ----------
  var LAYOUT_STORE = "blomiva-layout";
  var SECTIONS = [
    { id: "filter", label: "Books filter" },
    { id: "mode", label: "Match type" },
    { id: "related", label: "Related passages" },
    { id: "writer", label: "Write" },
    { id: "math", label: "Math helper" },
    { id: "notes", label: "Saved quotes" },
    { id: "settings", label: "AI settings" }
  ];

  function loadLayout() {
    try { return JSON.parse(localStorage.getItem(LAYOUT_STORE)) || {}; } catch (e) { return {}; }
  }

  function saveLayout(off) {
    try { localStorage.setItem(LAYOUT_STORE, JSON.stringify(off)); } catch (e) { /* storage full or blocked: keep working */ }
  }

  function applyLayout() {
    var off = loadLayout();
    SECTIONS.forEach(function (s) {
      var visible = !off[s.id];
      Array.prototype.forEach.call(document.querySelectorAll('[data-section="' + s.id + '"]'), function (el) {
        el.classList.toggle("section-off", !visible);
      });
      var box = $("layout-" + s.id);
      if (box) box.checked = visible;
    });
  }

  function setSection(id, visible) {
    var off = loadLayout();
    if (visible) delete off[id]; else off[id] = true;
    saveLayout(off);
    applyLayout();
  }

  function buildLayoutControls() {
    var list = $("layout-list");
    list.textContent = "";
    SECTIONS.forEach(function (s) {
      var cb = h("input", { type: "checkbox", id: "layout-" + s.id });
      cb.addEventListener("change", function () { setSection(s.id, cb.checked); });
      list.appendChild(h("label", { class: "check" }, [cb, s.label]));
    });
  }

  function restoreLayout() {
    saveLayout({});
    applyLayout();
  }

  function wireClearButtons() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-clear]"), function (btn) {
      var input = $(btn.getAttribute("data-clear"));
      function sync() { btn.hidden = !input.value; }
      input.addEventListener("input", sync);
      btn.addEventListener("click", function () {
        input.value = "";
        sync();
        input.focus();
      });
      sync();
    });
  }

  // ---------- books panel ----------
  var pendingTarget = null;

  function renderBooks() {
    var box = $("book-list");
    box.textContent = "";
    allBooks().then(function (books) {
      if (!books.length) { box.appendChild(h("p", { class: "muted" }, ["No books yet. Add one in the Add book tab."])); return; }
      books.sort(function (a, b) { return a.title.localeCompare(b.title); });
      books.forEach(function (b) { box.appendChild(bookCard(b)); });
    }).catch(function (err) { notice("books-status", "Could not load books: " + err.message); });
  }

  function bookCard(b) {
    var versions = b.versions.slice().sort(function (x, y) { return y - x; }).map(function (v) {
      if (v === b.current) return h("li", null, ["v" + v + " (in use)"]);
      return h("li", null, [
        "v" + v + " ",
        h("button", { class: "linkbtn", type: "button", onclick: function () { switchVersion(b, v); } }, ["Use this version"])
      ]);
    });
    var history = (b.history || []).slice().reverse().map(function (e) {
      return h("li", null, [e.at + " · v" + e.v + " · " + e.action]);
    });

    return h("section", { class: "card" }, [
      h("h2", null, [b.title]),
      h("p", { class: "muted" }, [(LANGS[b.lang] || b.lang) + " · showing v" + b.current]),
      h("ul", { class: "versions" }, versions),
      h("div", { class: "row" }, [
        h("button", { class: "btn-secondary", type: "button", onclick: function () { pickNewVersion(b); } }, ["Add new version"]),
        h("button", { class: "btn-secondary", type: "button", onclick: function () { cleanBook(b); } }, ["Clean up text"]),
        h("button", { class: "btn-danger", type: "button", onclick: function () { removeBook(b); } }, ["Delete book"])
      ]),
      h("details", null, [
        h("summary", null, ["Citation details"]),
        detailsForm(b)
      ]),
      h("details", null, [
        h("summary", null, ["History"]),
        h("ul", { class: "history" }, history)
      ])
    ]);
  }

  function cleanBook(book) {
    notice("books-status", "Cleaning the text…");
    getPack(book.id + "@" + book.current).then(function (rec) {
      if (!rec || !rec.pack) throw new Error("This version could not be read.");
      var cleaned = cleanChunks(rec.pack.chunks);
      if (!cleaned.length) throw new Error("No readable text was found.");
      if (JSON.stringify(cleaned) === JSON.stringify(rec.pack.chunks)) {
        notice("books-status", "The text of this book is already clean.");
        return null;
      }
      return saveChunks(cleaned, { id: book.id });
    }).then(function (msg) {
      if (!msg) return;
      packCache = {};
      notice("books-status", "Clean text saved.");
      renderBooks();
      renderBookFilter();
    }).catch(function (err) { notice("books-status", err.message); });
  }

  function switchVersion(book, v) {
    useVersion(book.id, v).then(function () {
      packCache = {};
      notice("books-status", "Now showing version " + v + ".");
      renderBooks();
    }).catch(function (err) { notice("books-status", err.message); });
  }

  function pickNewVersion(book) {
    pendingTarget = book;
    var input = $("new-version-file");
    input.value = "";
    input.click();
  }

  function removeBook(book) {
    if (!window.confirm("Delete \"" + book.title + "\" and all its versions from this device?")) return;
    getBook(book.id).then(function (fresh) {
      return deleteBook(fresh || book);
    }).then(function () {
      packCache = {};
      notice("books-status", "Book deleted from this device.");
      renderBooks();
    }).catch(function (err) { notice("books-status", err.message); });
  }

  // ---------- add panel ----------
  var SUPPORTED = /\.(pdf|tex|text|txt|json)$/i;

  // A typed title is used only when one file is chosen; otherwise the file name is the title.
  function bookTitleFor(file, typed, single) {
    if (single && typed) return typed;
    var name = file.name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();
    return name || "Untitled book";
  }

  function updateFileSummary() {
    var files = $("file").files || [];
    var el = $("file-summary");
    if (!files.length) { el.textContent = "No files chosen yet."; return; }
    var names = Array.prototype.map.call(files, function (f) { return f.name; });
    var more = names.length > 4 ? " and " + (names.length - 4) + " more" : "";
    el.textContent = names.length + (names.length === 1 ? " file" : " files") + " ready: " + names.slice(0, 4).join(", ") + more;
  }

  function addBook(e) {
    e.preventDefault();
    var files = Array.prototype.slice.call($("file").files || []);
    if (!files.length) { notice("add-status", "Choose one or more files first."); return; }
    addFiles(files, $("title").value.trim(), $("lang").value, "add-status").then(function () {
      $("add-form").reset();
      $("file").value = "";
      updateFileSummary();
    });
  }

  // Adds File objects one at a time and reports each result in statusId.
  function addFiles(files, typed, lang, statusId) {
    var results = [], added = 0;
    notice(statusId, "Saving " + files.length + " file(s)…");
    return inSeries(files, function (file) {
      if (!SUPPORTED.test(file.name)) {
        results.push("Skipped " + file.name + ": this file type is not supported.");
        return Promise.resolve();
      }
      var isJson = /\.json$/i.test(file.name);
      var title = isJson ? "" : bookTitleFor(file, typed, files.length === 1);
      return importFile(file, null, title, lang).then(function (msg) {
        added++;
        results.push(file.name + ": " + msg);
      }).catch(function (err) {
        results.push(file.name + ": " + err.message);
      });
    }).then(function () {
      packCache = {};
      notice(statusId, added + " of " + files.length + " added.\n" + results.join("\n"));
      renderBookFilter();
    });
  }

  // ---------- Google Drive import (needs internet while importing) ----------
  var GOOGLE = window.BLOMIVA_GOOGLE || {};
  var DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
  var DOC_MIME = "application/vnd.google-apps.document";
  var FOLDER_MIME = "application/vnd.google-apps.folder";
  var googleReady = null, driveToken = null, driveTokenUntil = 0;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("Could not load Google services. Check the internet connection.")); };
      document.head.appendChild(s);
    });
  }

  function loadGoogle() {
    if (!GOOGLE.clientId || !GOOGLE.apiKey) {
      return Promise.reject(new Error("Google Drive import is not available in this copy of the app."));
    }
    if (!googleReady) {
      googleReady = Promise.all([
        loadScript("https://apis.google.com/js/api.js"),
        loadScript("https://accounts.google.com/gsi/client")
      ]).then(function () {
        return new Promise(function (resolve) { window.gapi.load("picker", resolve); });
      }).catch(function (err) {
        googleReady = null;
        throw err;
      });
    }
    return googleReady;
  }

  function getDriveToken() {
    if (driveToken && Date.now() < driveTokenUntil) return Promise.resolve(driveToken);
    return new Promise(function (resolve, reject) {
      var client = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE.clientId,
        scope: DRIVE_SCOPE,
        callback: function (resp) {
          if (resp.error) { reject(new Error("Google sign-in was cancelled or failed.")); return; }
          driveToken = resp.access_token;
          driveTokenUntil = Date.now() + (resp.expires_in - 60) * 1000;
          resolve(driveToken);
        },
        error_callback: function () { reject(new Error("Google sign-in was cancelled or failed.")); }
      });
      client.requestAccessToken({ prompt: "" });
    });
  }

  // Opens the Google Drive file picker. Files and folders can be selected together.
  function pickDriveItems(token) {
    return new Promise(function (resolve) {
      var gp = window.google.picker;
      var view = new gp.DocsView(gp.ViewId.DOCS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(true);
      var picker = new gp.PickerBuilder()
        .addView(view)
        .enableFeature(gp.Feature.MULTISELECT_ENABLED)
        .setOAuthToken(token)
        .setDeveloperKey(GOOGLE.apiKey)
        .setCallback(function (data) {
          if (data.action === gp.Action.PICKED) resolve(data.docs || []);
          else if (data.action === gp.Action.CANCEL) resolve([]);
        })
        .build();
      picker.setVisible(true);
    });
  }

  function driveGet(url, token) {
    return fetch(url, { headers: { Authorization: "Bearer " + token } }).then(function (res) {
      if (!res.ok) throw new Error("Google Drive could not be reached. Try again.");
      return res.json();
    });
  }

  function listDriveFolder(folderId, token) {
    var out = [];
    function page(next) {
      var url = "https://www.googleapis.com/drive/v3/files?pageSize=200" +
        "&fields=" + encodeURIComponent("nextPageToken,files(id,name,mimeType,size)") +
        "&q=" + encodeURIComponent("'" + folderId + "' in parents and trashed = false") +
        (next ? "&pageToken=" + encodeURIComponent(next) : "");
      return driveGet(url, token).then(function (json) {
        out = out.concat(json.files || []);
        return json.nextPageToken ? page(json.nextPageToken) : out;
      });
    }
    return page("");
  }

  // Expands folders (including sub-folders) into the book files inside them.
  function collectDriveItems(items, token) {
    var found = [];
    return inSeries(items, function (item) {
      if (item.mimeType === FOLDER_MIME) {
        return listDriveFolder(item.id, token).then(function (children) {
          return collectDriveItems(children, token).then(function (more) {
            found = found.concat(more);
          });
        });
      }
      if (item.mimeType === DOC_MIME || SUPPORTED.test(item.name)) found.push(item);
      return null;
    }).then(function () { return found; });
  }

  // Google Docs have no file type, so they are exported as plain text.
  function downloadDriveItem(item, token) {
    var isDoc = item.mimeType === DOC_MIME;
    var url = isDoc
      ? "https://www.googleapis.com/drive/v3/files/" + item.id + "/export?mimeType=text%2Fplain"
      : "https://www.googleapis.com/drive/v3/files/" + item.id + "?alt=media";
    return fetch(url, { headers: { Authorization: "Bearer " + token } }).then(function (res) {
      if (!res.ok) throw new Error("This file could not be downloaded. Try again.");
      return res.blob();
    }).then(function (blob) {
      return new File([blob], isDoc ? item.name + ".txt" : item.name, { type: blob.type });
    });
  }

  function importFromDrive() {
    var status = "drive-note";
    var lang = $("lang").value;
    if (!navigator.onLine) { notice(status, "Google Drive needs internet. Connect, then try again."); return; }
    notice(status, "Opening Google Drive…");

    var token = null;
    loadGoogle().then(getDriveToken).then(function (t) {
      token = t;
      return pickDriveItems(t);
    }).then(function (docs) {
      if (!docs.length) { notice(status, "Nothing was chosen."); return null; }
      notice(status, "Finding books…");
      return collectDriveItems(docs, token).then(function (items) {
        if (!items.length) {
          notice(status, "No books were found in that selection.");
          return null;
        }
        var added = 0, results = [];
        var jobs = items.map(function (item, i) { return { item: item, n: i + 1 }; });
        return inSeries(jobs, function (job) {
          notice(status, "Downloading " + job.n + " of " + items.length + ": " + job.item.name);
          return downloadDriveItem(job.item, token).then(function (file) {
            return importFile(file, null, bookTitleFor(file, "", false), lang).then(function (msg) {
              added++;
              results.push(job.item.name + ": " + msg);
            });
          }).catch(function (err) {
            results.push(job.item.name + ": " + err.message);
          });
        }).then(function () {
          packCache = {};
          renderBookFilter();
          notice(status, added + " of " + items.length + " added.\n" + results.join("\n"));
        });
      });
    }).catch(function (err) {
      notice(status, err.message);
    });
  }

  // ---------- startup ----------
  function init() {
    applyTheme(localStorage.getItem("theme") || "auto");
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-choice]"), function (btn) {
      btn.addEventListener("click", function () {
        var mode = btn.getAttribute("data-theme-choice");
        try { localStorage.setItem("theme", mode); } catch (e) { /* storage blocked: theme still applies */ }
        applyTheme(mode);
      });
    });

    netState();
    window.addEventListener("online", netState);
    window.addEventListener("offline", netState);

    Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (btn) {
      btn.addEventListener("click", function () { showTab(btn.getAttribute("data-tab")); });
    });

    $("search-form").addEventListener("submit", function (e) { e.preventDefault(); runSearch(); });
    $("ask-form").addEventListener("submit", function (e) { e.preventDefault(); runAsk(); });
    $("clear-all").addEventListener("click", clearAllResults);
    $("collapse-all").addEventListener("click", toggleGroups);
    $("clear-answer").addEventListener("click", function () {
      $("answer").textContent = "";
      $("question").value = "";
      notice("ask-status", "");
    });
    $("add-form").addEventListener("submit", addBook);
    $("search-book").addEventListener("change", function () { pickBook(this.value); });
    $("ask-book").addEventListener("change", function () { pickBook(this.value); });
    $("book-all").addEventListener("click", function () { pickBook(""); });
    // The logo goes back to the Search tab at the top of the page.
    $("home-link").addEventListener("click", function (e) {
      e.preventDefault();
      if (!$("modal").hidden) closeViewer();
      showTab("search");
      window.scrollTo(0, 0);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (b) { b.setAttribute("role", "tab"); });
    ["search", "ask", "write", "books", "add"].forEach(function (t) { $("panel-" + t).setAttribute("role", "tabpanel"); });
    setCiteStyle(citeStyle());
    var writeListen = listenButton(function () { return $("ai-text").textContent; }, function () { return $("ai-lang").value; }, "Listen to text");
    $("ai-clear").parentNode.insertBefore(writeListen, $("ai-clear"));
    $("modal").querySelector(".cite-tools").appendChild(listenButton(
      function () { return viewer ? viewerText() : ""; },
      function () { return viewer && viewer.pack ? viewer.pack.lang : "en"; },
      "Listen to passage"));
    setupVoice("voice-q", "q", "status", runSearch);
    setupVoice("voice-question", "question", "ask-status", runAsk);
    $("voice-answers").checked = voiceAnswersOn();
    $("voice-answers").addEventListener("change", function () { setVoiceAnswers(this.checked); });
    if (!speechOk) $("voice-answers").closest(".voice-row").hidden = true;

    // Whole folder (computers). Hidden files such as .DS_Store are ignored.
    $("folder").addEventListener("change", function () {
      var input = this;
      var all = Array.prototype.filter.call(this.files || [], function (f) { return f.name.charAt(0) !== "."; });
      var books = all.filter(function (f) { return SUPPORTED.test(f.name); });
      if (!books.length) {
        notice("add-status", "No books were found in that folder.");
        input.value = "";
        return;
      }
      var skipped = all.length - books.length;
      addFiles(books, "", $("lang").value, "add-status").then(function () {
        if (skipped > 0) {
          $("add-status").textContent += "\n" + skipped + " other file(s) in the folder were ignored.";
        }
        input.value = "";
      });
    });

    $("drive-btn").addEventListener("click", importFromDrive);
    $("pick-files").addEventListener("click", function () { $("file").click(); });
    $("pick-folder").addEventListener("click", function () { $("folder").click(); });
    $("file").addEventListener("change", updateFileSummary);

    $("new-version-file").addEventListener("change", function () {
      var file = this.files[0];
      var target = pendingTarget;
      pendingTarget = null;
      if (!file || !target) return;
      notice("books-status", "Saving…");
      importFile(file, target).then(function (msg) {
        packCache = {};
        notice("books-status", msg);
        renderBooks();
        renderBookFilter();
      }).catch(function (err) { notice("books-status", err.message); });
    });

    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(function () {});   // asks the browser to keep saved books
    }
    $("modal-close").addEventListener("click", closeViewer);
    $("modal").addEventListener("click", function (e) {
      if (e.target.hasAttribute("data-close")) closeViewer();
    });
    $("modal-prev").addEventListener("click", function () { stepPassage(-1); });
    $("modal-next").addEventListener("click", function () { stepPassage(1); });
    $("match-prev").addEventListener("click", function () { stepMatch(-1); });
    $("match-next").addEventListener("click", function () { stepMatch(1); });
    $("modal-copy").addEventListener("click", copyPassage);
    $("modal-cite").addEventListener("click", copyCitation);
    $("modal-save").addEventListener("click", function () {
      if (!viewer) return;
      var hit = viewer.hit;
      var page = viewer.pack && !viewer.fromHit ? viewer.pack.chunks[viewer.idx].p : hit.page;
      saveQuote(hit.bookId, { book: hit.book, page: page, version: hit.version }, viewerText(), "modal-status");
    });
    $("modal-cite-style").addEventListener("change", function () { setCiteStyle(this.value); });
    $("notes-style").addEventListener("change", function () { setCiteStyle(this.value); });
    $("notes-download").addEventListener("click", downloadNotes);
    $("notes-clear").addEventListener("click", function () {
      if (!loadNotes().length) return;
      saveNotes([]);
      renderNotes();
      notice("notes-status", "Saved quotes cleared.");
    });
    document.addEventListener("keydown", function (e) {
      if ($("modal").hidden) return;
      if (e.key === "Escape") closeViewer();
      else trapFocus(e);
    });

    $("write-results").addEventListener("click", writeFromResults);
    buildLayoutControls();
    applyLayout();
    $("layout-restore").addEventListener("click", restoreLayout);
    wireClearButtons();
    $("ai-clear").addEventListener("click", function () {
      $("ai-text").textContent = "";
      $("ai-output").hidden = true;
      notice("ai-write-status", "");
    });
    $("ai-provider").addEventListener("change", function () {
      var p = providerById(this.value);
      $("ai-url-row").hidden = p.id !== "compatible";
      $("ai-model").value = p.model;
      $("ai-url").value = p.id === "compatible" ? "" : p.baseUrl;
    });
    $("ai-save").addEventListener("click", saveAi);
    $("ai-forget").addEventListener("click", forgetAiKey);
    $("ai-run").addEventListener("click", runWrite);
    $("ai-copy").addEventListener("click", copyAiText);
    $("ai-download").addEventListener("click", downloadAiText);
    fillAiSettings();
    updateWriter();

    setupInstall();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }

    showTab("search");
  }

  // ---------- install as an app ----------
  // Android/Chrome/Edge: the browser gives a real install prompt.
  // iPhone/iPad (Safari): no prompt exists, so the app shows the Share-menu steps.
  var deferredInstall = null;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
  }
  function isIos() { return /iPad|iPhone|iPod/.test(navigator.userAgent); }

  function setupInstall() {
    if (isStandalone()) return;                       // already installed and open
    var box = $("install-box"), btn = $("install-btn"), hint = $("install-hint");
    box.hidden = false;
    var ios = isIos();
    var iosText = "To install: tap the Share button, then Add to Home Screen.";
    var otherText = "Open your browser menu and choose Install app or Add to Home screen.";

    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredInstall = e;
    });
    window.addEventListener("appinstalled", function () {
      deferredInstall = null;
      box.hidden = true;
      hint.hidden = true;
    });

    btn.addEventListener("click", function () {
      if (deferredInstall) {
        hint.hidden = true;
        btn.setAttribute("aria-expanded", "false");
        deferredInstall.prompt();
        deferredInstall.userChoice.then(function () { deferredInstall = null; });
        return;
      }
      var open = hint.hidden;                         // toggle the short tip
      hint.textContent = ios ? iosText : otherText;
      hint.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  function showTab(name) {
    stopSpeaking();
    ["search", "ask", "write", "books", "add"].forEach(function (t) {
      $("panel-" + t).hidden = t !== name;
    });
    Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (name === "books") renderBooks();
    if (name === "search" || name === "ask") renderBookFilter();
    if (name === "write") { renderWriteSources(); updateWriter(); renderNotes(); }
  }

  init();
})();

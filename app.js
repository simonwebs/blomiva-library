(function () {
  var root = document.documentElement;
  var btn = document.getElementById("theme-toggle");
  var year = document.getElementById("year");

  if (year) year.textContent = new Date().getFullYear();

  function paintButton(theme) {
    if (!btn) return;
    var dark = theme === "dark";
    btn.querySelector("use").setAttribute("href", dark ? "icons.svg#i-sun" : "icons.svg#i-moon");
    btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }

  paintButton(root.getAttribute("data-theme"));

  if (btn) {
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
      paintButton(next);
    });
  }
})();

(function () {
  var el = document.getElementById("dl-count");
  if (!el) return;
  fetch("https://api.github.com/repos/simonwebs/blomiva-library/releases/latest")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.assets) return;
      var total = data.assets.reduce(function (n, a) { return n + a.download_count; }, 0);
      el.textContent = total.toLocaleString() + " downloads";
    })
    .catch(function () {});
})();
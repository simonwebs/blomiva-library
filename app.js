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
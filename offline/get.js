// Install and share page. Detects the device and shows the right install step.
(function () {
  "use strict";

  function $(id) { return document.getElementById(id); }
  var shareUrl = location.href.split("#")[0].split("?")[0];
  var shareText = "Install Blomiva Library and search your books offline:";
  var deferredInstall = null;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
  }

  function platform() {
    var ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
    if (/Android/.test(ua)) return "android";
    if (/Windows/.test(ua)) return "windows";
    if (/Macintosh/.test(ua)) return "mac";
    return "other";
  }

  function setSteps(list) {
    var ol = $("get-steps");
    ol.textContent = "";
    list.forEach(function (text) {
      var li = document.createElement("li");
      li.textContent = text;
      ol.appendChild(li);
    });
    ol.hidden = false;
  }

  function setNote(text) {
    $("get-note").textContent = text;
    $("get-note").hidden = false;
  }

  function showInstalled() {
    $("get-title").textContent = "Blomiva Library is installed";
    $("get-lede").textContent = "Open it from your home screen or app list. It works without internet.";
    $("get-install").hidden = true;
    $("get-steps").hidden = true;
    $("get-open").hidden = false;
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredInstall = e;
  });
  window.addEventListener("appinstalled", function () {
    deferredInstall = null;
    showInstalled();
  });

  function menuSteps(p) {
    if (p === "android") return ["Tap the menu (⋮) at the top right of Chrome or Samsung Internet.", "Tap Install app, or Add to Home screen."];
    if (p === "windows" || p === "mac") return ["Click the install icon at the right of the address bar.", "Or open the browser menu and choose Install Blomiva Library."];
    return ["Open the browser menu and choose Install app, or Add to Home screen."];
  }

  function setupInstall() {
    var p = platform();

    if (isStandalone()) { showInstalled(); return; }

    if (p === "ios") {
      $("get-lede").textContent = "Add it to your home screen in three taps. It opens like an app and works without internet.";
      setSteps([
        "Open this page in Safari.",
        "Tap the Share button (square with an arrow).",
        "Tap Add to Home Screen, then tap Add."
      ]);
      return;
    }

    $("get-install").hidden = false;
    $("get-install").addEventListener("click", function () {
      if (deferredInstall) {
        deferredInstall.prompt();
        deferredInstall.userChoice.then(function () { deferredInstall = null; });
        return;
      }
      setNote("Your browser has not offered the install button yet. Use these steps:");
      setSteps(menuSteps(p));
    });
  }

  function setupShare() {
    var full = shareText + " " + shareUrl;
    $("share-wa").href = "https://wa.me/?text=" + encodeURIComponent(full);
    $("share-fb").href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(shareUrl);

    $("share-copy").addEventListener("click", function () {
      function done() { $("share-status").textContent = "Link copied. Paste it anywhere you like."; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(done, fallbackCopy);
      } else {
        fallbackCopy();
      }
      function fallbackCopy() {
        var box = document.createElement("textarea");
        box.value = shareUrl;
        box.setAttribute("readonly", "");
        box.style.position = "fixed";
        box.style.opacity = "0";
        document.body.appendChild(box);
        box.select();
        try { document.execCommand("copy"); done(); }
        catch (e) { $("share-status").textContent = "Copy is not available here. Select the address in the browser bar instead."; }
        document.body.removeChild(box);
      }
    });

    if (navigator.share) {
      $("share-more").hidden = false;
      $("share-more").addEventListener("click", function () {
        navigator.share({ title: "Blomiva Library", text: shareText, url: shareUrl }).catch(function () {});
      });
    }
  }

  setupInstall();
  setupShare();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();

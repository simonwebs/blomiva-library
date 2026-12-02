import { WebApp } from "meteor/webapp";

// Update these when you publish a new version.
const LIBRARY = {
  name: "Blomiva Library",
  version: "1.0.0",
  fileName: "blomiva-library.tar.gz",
  downloadPath: "/downloads/blomiva-library.tar.gz",
  installPath: "/offline/get.html",
  updated: "2026-12-02",
};

WebApp.connectHandlers.use("/api/library", (req, res) => {
  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
  });
  res.end(JSON.stringify(LIBRARY));
});
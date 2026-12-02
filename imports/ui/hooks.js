import { useEffect, useState } from "react";

export const parseRoute = () =>
  (window.location.hash === "#portfolio" ? "portfolio" : "download");

export const useRoute = () => {
  const [route, setRoute] = useState(() => parseRoute());
  useEffect(() => {
    const onChange = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
};

export const useTheme = () => {
  const [theme, setTheme] = useState(() =>
    document.documentElement.getAttribute("data-theme") || "light"
  );
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch (e) {}
    setTheme(next);
  };
  return [theme, toggle];
};

export const useLibraryInfo = () => {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch("/api/library")
      .then((r) => { if (!r.ok) throw new Error("bad status"); return r.json(); })
      .then(setInfo)
      .catch(() => setError(true));
  }, []);
  return { info, error };
};
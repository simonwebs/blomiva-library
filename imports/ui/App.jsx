import React, { useEffect } from "react";
import "./styles.css";
import { useRoute, useTheme, useLibraryInfo } from "./hooks.js";
import { Header, Footer } from "./parts.jsx";
import { DownloadPage } from "./DownloadPage.jsx";
import { PortfolioPage } from "./PortfolioPage.jsx";

export const App = () => {
  const route = useRoute();
  const [theme, toggleTheme] = useTheme();
  const { info, error } = useLibraryInfo();

  useEffect(() => {
    document.title = route === "portfolio"
      ? "Simon S. Agbey | Portfolio"
      : "Blomiva Library: Search Your Books Offline";
    window.scrollTo(0, 0);
  }, [route]);

  return (
    <>
      <Header route={route} theme={theme} onToggle={toggleTheme} />
      <main>
        {route === "portfolio"
          ? <PortfolioPage />
          : <DownloadPage info={info} error={error} />}
      </main>
      <Footer />
    </>
  );
};
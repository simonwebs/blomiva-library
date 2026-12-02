import React from "react";
import { Icon } from "./icons.jsx";
import { CONTACT_EMAIL, BLOMIVA_URL } from "./content.js";

export const HeroArt = () => (
  <svg className="hero-art" viewBox="0 0 400 300" role="img" aria-label="Animated illustration of books and a search pulse">
    <circle className="ring" cx="200" cy="150" r="115" />
    <g className="float">
      <rect className="page" x="90" y="110" width="70" height="100" rx="8" />
      <line x1="105" y1="130" x2="145" y2="130" stroke="currentColor" strokeWidth="3" />
      <line x1="105" y1="145" x2="140" y2="145" stroke="currentColor" strokeWidth="3" />
    </g>
    <g className="float f2">
      <rect className="page" x="165" y="90" width="70" height="120" rx="8" />
      <line x1="180" y1="115" x2="220" y2="115" stroke="currentColor" strokeWidth="3" />
      <line x1="180" y1="130" x2="215" y2="130" stroke="currentColor" strokeWidth="3" />
    </g>
    <g className="float f3">
      <rect className="page" x="240" y="120" width="70" height="90" rx="8" />
    </g>
    <path className="draw" d="M120 235 C 180 265, 260 265, 300 230" />
  </svg>
);

export const Header = ({ route, theme, onToggle }) => (
  <header className="site-header">
    <div className="container bar">
      <a className="brand" href="#download" aria-label="Blomiva Library home">
        <span className="logo"><Icon name="book" size={20} /></span>
        <span>Blomiva Library</span>
      </a>
      <nav className="nav" aria-label="Main">
        <a href="#download" aria-current={route === "download" ? "page" : undefined}>Library</a>
        <a href="#portfolio" aria-current={route === "portfolio" ? "page" : undefined}>Portfolio</a>
      </nav>
      <div>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggle}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Light mode" : "Dark mode"}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} />
        </button>
      </div>
    </div>
  </header>
);

export const Footer = () => (
  <footer className="site-footer">
    <div className="container foot-grid">
      <div>
        <h3>Simon Agbey</h3>
        <p>Full stack developer and founder of Blomiva.com, building tools for schools, nonprofits and students.</p>
      </div>
      <div>
        <h3>Pages</h3>
        <ul className="foot-links">
          <li><a href="#download">Blomiva Library</a></li>
          <li><a href="#portfolio">Portfolio</a></li>
          <li><a href="/offline/get.html">Install on device</a></li>
        </ul>
      </div>
      <div>
        <h3>Contact</h3>
        <ul className="foot-links">
          <li><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></li>
          <li><a href={BLOMIVA_URL} target="_blank" rel="noopener noreferrer">Blomiva.com</a></li>
        </ul>
      </div>
    </div>
    <div className="container foot-bottom">
      © {new Date().getFullYear()} Simon Agbey. Blomiva Library.
    </div>
  </footer>
);
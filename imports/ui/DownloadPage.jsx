import React from "react";
import { Icon } from "./icons.jsx";
import { HeroArt } from "./parts.jsx";
import { LIBRARY_FEATURES, BLOMIVA_PLATFORM, BLOMIVA_URL } from "./content.js";

export const DownloadPage = ({ info, error }) => {
  const downloadHref = info ? info.downloadPath : "/downloads/blomiva-library.tar.gz";
  const installHref = info ? info.installPath : "/offline/get.html";
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <span className="eyebrow">Free · Works offline</span>
          <h1 id="hero-title">Search your books offline and get the exact page</h1>
          <p className="lead">
            Blomiva Library lets students, teachers and preachers search their books,
            ask questions, and write with cited sources, even without internet.
          </p>
          <div className="actions">
            <a className="btn primary" href={downloadHref} download>
              <Icon name="download" /> Download
            </a>
            <a className="btn" href={installHref}>
              <Icon name="devices" /> Install on device
            </a>
          </div>
          {error && <p className="error">Could not load file details. The download still works.</p>}
          {info && (
            <p className="meta">Version {info.version} · {info.fileName} · Updated {info.updated}</p>
          )}
        </div>
        <HeroArt />
      </section>

      <section className="section alt" aria-labelledby="features-title">
        <div className="container">
          <div className="section-head">
            <h2 id="features-title">Everything you need in one offline tool</h2>
            <p>Built to be fast, private and easy to use on any screen.</p>
          </div>
          <div className="grid">
            {LIBRARY_FEATURES.map((f) => (
              <article className="card" key={f.title}>
                <div className="badge"><Icon name={f.icon} /></div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="about-title">
        <div className="container">
          <div className="section-head">
            <h2 id="about-title">About Blomiva.com</h2>
            <p>
              Blomiva.com is a web-based management platform for schools, nonprofits and
              small businesses. It helps organizations run their daily work from one place:
            </p>
          </div>
          <ul className="chips">
            {BLOMIVA_PLATFORM.map((item) => (
              <li key={item}><Icon name="check" size={18} /><span>{item}</span></li>
            ))}
          </ul>
          <a className="text-link" href={BLOMIVA_URL} target="_blank" rel="noopener noreferrer">
            <Icon name="globe" size={18} /> Visit Blomiva.com
          </a>
        </div>
      </section>
    </>
  );
};
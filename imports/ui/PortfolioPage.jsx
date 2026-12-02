import React from "react";
import { Icon } from "./icons.jsx";
import { CONTACT_EMAIL, LINKEDIN_URL, PROJECTS, SKILLS, EXPERIENCE } from "./content.js";

export const PortfolioPage = () => (
  <>
    <section className="container pf-hero" aria-labelledby="pf-title">
      <div className="pf-inner">
        <div>
          <span className="eyebrow">Full Stack Developer · Accra, Ghana</span>
          <h1 id="pf-title">Simon Agbey | Portfolio</h1>
          <p className="lead">
            Founder and lead developer of Blomiva.com. I design, build and ship full stack products,
            from the database and server to offline-first interfaces that work on slow connections.
          </p>
          <div className="actions">
            <a className="btn primary" href={`mailto:${CONTACT_EMAIL}`}>
              <Icon name="mail" /> Email Simon
            </a>
            <a className="btn" href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="users" /> LinkedIn profile
            </a>
          </div>
        </div>
        <img
          className="pf-photo"
          src="/simonagbey.jpg"
          alt="Simon Agbey, full stack developer"
          width="600"
          height="750"
          fetchpriority="high"
          decoding="async"
        />
      </div>
    </section>

    <section className="section alt" aria-labelledby="projects-title">
      <div className="container">
        <div className="section-head">
          <h2 id="projects-title">Selected projects</h2>
          <p>Production work across school management, offline tools and cited writing.</p>
        </div>
        <div className="grid">
          {PROJECTS.map((p) => (
            <article className="card" key={p.title}>
              <div className="badge"><Icon name={p.icon} /></div>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
              <ul className="tags">
                {p.tags.map((t) => <li key={t}>{t}</li>)}
              </ul>
              {p.link && (
                <div className="card-links">
                  <a href={p.link.href}>{p.link.label}</a>
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>

    <section className="section" aria-labelledby="skills-title">
      <div className="container">
        <div className="section-head">
          <h2 id="skills-title">Skills</h2>
          <p>The tools I use from database to interface.</p>
        </div>
        <div className="grid">
          {SKILLS.map((s) => (
            <article className="card" key={s.title}>
              <h3>{s.title}</h3>
              <ul className="skills-list">
                {s.items.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>

    <section className="section alt" aria-labelledby="exp-title">
      <div className="container">
        <div className="section-head">
          <h2 id="exp-title">Experience</h2>
          <p>Building software since 2019, working across English- and French-speaking West Africa.</p>
        </div>
        <div className="timeline">
          {EXPERIENCE.map((e) => (
            <div className="item" key={e.title}>
              <h3>{e.title}</h3>
              <p>{e.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="section" aria-labelledby="contact-title">
      <div className="container">
        <div className="section-head">
          <h2 id="contact-title">Contact</h2>
          <p>Open to full stack projects and collaborations. Send an email and I'll reply.</p>
        </div>
        <div className="actions">
          <a className="btn primary" href={`mailto:${CONTACT_EMAIL}`}>
            <Icon name="mail" /> {CONTACT_EMAIL}
          </a>
        </div>
      </div>
    </section>
  </>
);
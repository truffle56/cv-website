function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildSection(titleText) {
  const section = el("section", "section");
  section.appendChild(el("h2", "section-title", titleText));
  return section;
}

function buildBullets(items) {
  const ul = el("ul", "list");
  items.forEach((item) => ul.appendChild(el("li", "", item)));
  return ul;
}

function renderCV(cv) {
  const root = document.getElementById("cv-root");
  root.innerHTML = "";

  // 1. Hero
  const hero = el("header", "section hero visible");
  hero.appendChild(el("h1", "hero-name", cv.name));
  hero.appendChild(el("p", "hero-headline", cv.headline));
  hero.appendChild(el("p", "hero-meta", `${cv.location} · ${cv.contact.phone}`));

  const links = el("nav", "contact-links");
  const linkItems = [
    { label: cv.contact.email, href: `mailto:${cv.contact.email}` },
    { label: "LinkedIn", href: cv.contact.linkedin },
    { label: "GitHub", href: cv.contact.github }
  ];
  linkItems.forEach(({ label, href }) => {
    const a = el("a", "", label);
    a.href = href;
    if (href.startsWith("http")) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    links.appendChild(a);
  });
  hero.appendChild(links);
  root.appendChild(hero);

  // 2. Professional Summary
  const summary = buildSection("Professional Summary");
  summary.appendChild(el("p", "", cv.summary));
  root.appendChild(summary);

  // 3. Work Experience
  const exp = buildSection("Work Experience");
  cv.experience.forEach((job) => {
    const entry = el("article", "entry");
    const header = el("div", "entry-header");
    header.appendChild(el("h3", "entry-title", job.role));
    header.appendChild(el("span", "entry-period", job.period));
    entry.appendChild(header);
    const sub = job.location ? `${job.company} — ${job.location}` : job.company;
    entry.appendChild(el("p", "entry-subtitle", sub));
    entry.appendChild(buildBullets(job.highlights));
    exp.appendChild(entry);
  });
  root.appendChild(exp);

  // 4. Projects
  const proj = buildSection("Projects");
  cv.projects.forEach((p) => {
    const entry = el("article", "entry");
    const header = el("div", "entry-header");
    header.appendChild(el("h3", "entry-title", p.name));
    header.appendChild(el("span", "entry-period", p.stack));
    entry.appendChild(header);
    entry.appendChild(buildBullets(p.highlights));
    proj.appendChild(entry);
  });
  root.appendChild(proj);

  // 5. Education
  const edu = buildSection("Education");
  const eduHeader = el("div", "entry-header");
  eduHeader.appendChild(el("h3", "entry-title", `${cv.education.institution} — ${cv.education.location}`));
  eduHeader.appendChild(el("span", "entry-period", cv.education.period));
  edu.appendChild(eduHeader);
  edu.appendChild(el("p", "entry-subtitle", cv.education.degree));

  const coursework = el("p", "kv-row");
  coursework.appendChild(el("span", "kv-label", "Relevant Coursework: "));
  coursework.appendChild(document.createTextNode(cv.education.coursework));
  edu.appendChild(coursework);

  const acadInterests = el("p", "kv-row");
  acadInterests.appendChild(el("span", "kv-label", "Academic Interests: "));
  acadInterests.appendChild(document.createTextNode(cv.education.interests));
  edu.appendChild(acadInterests);
  root.appendChild(edu);

  // 6. Technical Skills & Languages
  const skills = buildSection("Technical Skills & Languages");
  cv.skills.forEach((s) => {
    const row = el("p", "kv-row");
    row.appendChild(el("span", "kv-label", `${s.category}: `));
    row.appendChild(document.createTextNode(s.items));
    skills.appendChild(row);
  });
  const langRow = el("p", "kv-row");
  langRow.appendChild(el("span", "kv-label", "Languages: "));
  langRow.appendChild(document.createTextNode(cv.languages.map((l) => `${l.name} (${l.level})`).join(", ")));
  skills.appendChild(langRow);
  root.appendChild(skills);

  // 7. Certifications, Extracurriculars & Interests
  const extra = buildSection("Certifications, Activities & Interests");
  const certEntry = el("div", "entry");
  certEntry.appendChild(el("h3", "entry-title", "Certifications & Courses"));
  certEntry.appendChild(buildBullets(cv.certifications));
  extra.appendChild(certEntry);

  cv.extracurriculars.forEach((act) => {
    const entry = el("div", "entry");
    const header = el("div", "entry-header");
    header.appendChild(el("h3", "entry-title", act.role));
    header.appendChild(el("span", "entry-period", act.period));
    entry.appendChild(header);
    entry.appendChild(buildBullets(act.highlights));
    extra.appendChild(entry);
  });

  const intRow = el("p", "kv-row");
  intRow.appendChild(el("span", "kv-label", "Interests: "));
  intRow.appendChild(document.createTextNode(cv.interests));
  extra.appendChild(intRow);
  root.appendChild(extra);

  observeSections();
}

function observeSections() {
  const sections = document.querySelectorAll(".section:not(.hero)");
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );
  sections.forEach((s) => observer.observe(s));
}

function setupChat() {
  const toggle = document.getElementById("chat-toggle");
  const panel = document.getElementById("chat-panel");
  const close = document.getElementById("chat-close");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-input");
  const send = document.getElementById("chat-send");
  const messages = document.getElementById("chat-messages");
  const history = [];

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  close.addEventListener("click", () => setOpen(false));

  function appendMessage(role, text) {
    const msg = el("div", `chat-msg ${role}`, text);
    messages.appendChild(msg);
    messages.scrollTop = messages.scrollHeight;
    return msg;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    appendMessage("user", text);
    const pending = appendMessage("assistant", "Thinking...");
    send.disabled = true;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");

      pending.textContent = data.reply;
      history.push({ role: "user", text }, { role: "model", text: data.reply });
    } catch (err) {
      pending.textContent = err.message || "Unable to reach the assistant right now.";
    } finally {
      send.disabled = false;
      messages.scrollTop = messages.scrollHeight;
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  setupChat();
  try {
    const res = await fetch("cv.json");
    const cv = await res.json();
    renderCV(cv);
  } catch {
    document.getElementById("cv-root").textContent = "Failed to load CV data.";
  }
});

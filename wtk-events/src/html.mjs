export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    if (char === '"') return "&quot;";
    return "&#39;";
  });
}

const CSS = `
:root {
  --ink: #17211c;
  --navy: #0e2a47;
  --green: #0c6b45;
  --line: #d5dbd6;
  --paper: #f4f3ef;
  --quiet: #3d4a43;
  --danger: #8d1d1d;
  --today: #e7f2ec;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font: 16px/1.5 "Segoe UI", "Liberation Sans", sans-serif;
}
a { color: var(--navy); }
a:hover { color: var(--green); }
:focus-visible { outline: 3px solid var(--green); outline-offset: 2px; }
.skip {
  position: absolute;
  left: 12px;
  top: -40px;
  background: white;
  padding: 8px 12px;
}
.skip:focus { position: static; display: block; width: fit-content; margin: 8px auto; }
.wrap { width: min(1080px, calc(100% - 32px)); margin: 0 auto; }
.site {
  background: var(--navy);
  color: white;
}
.site a { color: white; text-decoration: none; }
.site-inner { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; padding: 22px 0 18px; }
.eyebrow { margin: 0; letter-spacing: 0.04em; text-transform: uppercase; font-size: 12px; color: #d5e4dc; }
.site-title { margin: 2px 0 0; font-size: 28px; line-height: 1.2; font-weight: 650; }
.site nav a { text-decoration: underline; text-underline-offset: 3px; }
main { padding: 22px 0 48px; }
h1 { font-size: 32px; line-height: 1.2; margin: 0 0 8px; }
h2 { font-size: 22px; margin: 28px 0 10px; }
.toolbar, .switch, .filters, .meta, .actions, .row, .admin-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.toolbar { justify-content: space-between; margin: 8px 0 16px; }
.switch a, button, .button, .switch span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--navy);
  background: white;
  color: var(--navy);
  text-decoration: none;
  font: inherit;
  cursor: pointer;
}
.switch a[aria-current="page"], button, .button.primary { background: var(--navy); color: white; }
.button.danger { background: var(--danger); border-color: var(--danger); color: white; }
button:hover, .button:hover, .switch a:hover { filter: brightness(1.08); }
.search { display: flex; gap: 8px; flex: 1 1 280px; }
.search input { flex: 1; }
label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: var(--quiet); }
input, select, textarea {
  font: inherit;
  color: var(--ink);
  background: white;
  border: 1px solid #8d9992;
  padding: 8px 10px;
  min-height: 44px;
  width: 100%;
}
textarea { min-height: 160px; resize: vertical; }
.filters {
  align-items: end;
  background: white;
  border: 1px solid var(--line);
  padding: 14px;
  margin-bottom: 18px;
}
fieldset { flex-basis: 100%; border: 0; margin: 0; padding: 0; }
legend { font-size: 14px; color: var(--quiet); }
.checks { display: flex; flex-wrap: wrap; gap: 8px 14px; }
.checks label { flex-direction: row; align-items: center; min-height: 44px; color: var(--ink); }
.checks input { width: auto; min-height: 0; }
.event-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; }
.event-card, .panel, .detail {
  background: white;
  border: 1px solid var(--line);
  padding: 16px;
}
.event-card h2, .event-card h2 a { margin: 0; font-size: 22px; text-decoration: none; }
.when { margin: 0 0 4px; color: var(--quiet); }
.badge {
  display: inline-block;
  background: var(--today);
  color: var(--navy);
  padding: 2px 8px;
  font-size: 13px;
  font-weight: 650;
}
.chip { display: inline-flex; align-items: center; gap: 6px; }
.dot { width: 0.7rem; height: 0.7rem; border-radius: 50%; display: inline-block; }
.empty { background: white; border: 1px solid var(--line); padding: 20px; }
.month { width: 100%; border-collapse: collapse; table-layout: fixed; background: white; }
.month th, .month td { border: 1px solid var(--line); vertical-align: top; padding: 4px; }
.month th { text-align: left; font-weight: 650; background: #eef2ef; }
.month td { height: 8.4rem; }
.month td.today { background: var(--today); }
.month .num { display: inline-block; min-width: 1.5rem; font-weight: 650; text-decoration: none; }
.month .wd { display: none; }
.month .event {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  overflow: hidden;
  white-space: normal;
  font-size: 12px;
  line-height: 1.3;
  text-decoration: none;
}
.more { font-size: 12px; }
.mark { display: none; }
.month-agenda { display: none; list-style: none; margin: 12px 0 0; padding: 0; }
.month-agenda li { background: white; border: 1px solid var(--line); margin-bottom: 8px; padding: 10px 12px; }
.month-agenda a { font-weight: 650; }
.hero-image { width: 100%; max-height: 420px; object-fit: cover; border: 1px solid var(--line); }
.facts { display: grid; grid-template-columns: 11rem 1fr; gap: 6px 12px; margin: 16px 0; }
.facts dt { color: var(--quiet); }
.facts dd { margin: 0; }
.prose { white-space: pre-wrap; }
.alert { background: #f8e8e8; color: var(--danger); padding: 10px 12px; margin: 0 0 12px; }
.ok { background: var(--today); padding: 10px 12px; margin: 0 0 12px; }
.grid { display: grid; gap: 12px; grid-template-columns: 1fr 1fr; }
.span-2 { grid-column: 1 / -1; }
.admin-table { width: 100%; border-collapse: collapse; background: white; }
.admin-table th, .admin-table td { border-bottom: 1px solid var(--line); text-align: left; padding: 10px 8px; vertical-align: top; }
.footer { color: var(--quiet); font-size: 14px; padding-bottom: 28px; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); border: 0; }
.error-text { color: var(--danger); font-size: 14px; }
@media (max-width: 720px) {
  .wrap { width: min(100% - 24px, 1080px); }
  h1 { font-size: 26px; }
  .site-title { font-size: 24px; }
  .grid, .facts { grid-template-columns: 1fr; }
  .month td { height: auto; min-height: 2.4rem; }
  .month .event, .month .more { display: none; }
  .mark { display: inline-block; width: 0.45rem; height: 0.45rem; margin-left: 2px; border-radius: 50%; background: var(--green); vertical-align: middle; }
  .month-agenda { display: block; }
  .search { flex-basis: 100%; }
}
`;

export function layout({ title, body, admin = false }) {
  return `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <style>${CSS}</style>
</head>
<body>
  <a class="skip" href="#tresc">Przejdź do treści</a>
  <header class="site">
    <div class="wrap site-inner">
      <div>
        <p class="eyebrow">Wydział Technologii Kosmicznych AGH</p>
        <p class="site-title"><a href="${admin ? "/admin" : "/"}">${admin ? "Panel kalendarza" : "Kalendarz wydarzeń"}</a></p>
      </div>
      <nav>${admin ? '<a href="/">Kalendarz publiczny</a>' : '<a href="/admin">Panel</a>'}</nav>
    </div>
  </header>
  <main id="tresc" class="wrap">${body}</main>
  <footer class="wrap footer">Wydział Technologii Kosmicznych AGH. Kalendarz pokazuje wydarzenia organizowane lub współorganizowane przez Wydział.</footer>
</body>
</html>`;
}

export function chip(name, color) {
  const safe = /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#3f3f46";
  return `<span class="chip"><span class="dot" style="background:${safe}"></span>${esc(name)}</span>`;
}

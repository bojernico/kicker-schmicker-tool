// PROTOTYPE ONLY — Three variants of the active tournament workspace, switchable via ?variant=.

const names = {
  A: "Leitstand",
  B: "Anzeigetafel",
  C: "Turnierliste",
};

const initialState = {
  tournament: "softaware 2026 Q3",
  status: "Aktiv",
  players: [
    { id: 1, name: "Anna", active: true, games: 12, wins: 8, diff: 18 },
    { id: 2, name: "David", active: true, games: 11, wins: 7, diff: 13 },
    { id: 3, name: "Mira", active: true, games: 12, wins: 7, diff: 8 },
    { id: 4, name: "Jonas", active: true, games: 10, wins: 5, diff: 2 },
    { id: 5, name: "Leonie", active: true, games: 8, wins: 4, diff: -3 },
    { id: 6, name: "Paul", active: false, games: 9, wins: 3, diff: -12 },
  ],
  match: null,
  recent: [
    { no: 31, teamA: "Anna · Jonas", teamB: "Mira · David", score: "5:3", time: "Heute, 11:42" },
    { no: 30, teamA: "Leonie · David", teamB: "Anna · Paul", score: "4:5", time: "Heute, 11:21" },
    { no: 29, teamA: "Mira · Paul", teamB: "Jonas · Leonie", score: "5:2", time: "Gestern, 16:08" },
  ],
  note: "Bereit für das nächste Spiel",
};

let state = structuredClone(initialState);
let variant = getVariant();

function getVariant() {
  const key = new URLSearchParams(location.search).get("variant")?.toUpperCase();
  return names[key] ? key : "A";
}

function icon(name, size = 20) {
  const paths = {
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 16 4-5 4 3 5-7"/>',
    archive: '<path d="M21 8v13H3V8M1 3h22v5H1zM10 12h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    rotate: '<path d="M20 7h-5V2"/><path d="M20 7a9 9 0 1 0 2 5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6"/>',
    check: '<path d="m20 6-11 11-5-5"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="m12 8 3 2-1 4h-4l-1-4 3-2ZM4 10l5 .5M15 10.5l5-1M10 14l-2 5M14 14l2 5"/>',
    more: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

function initials(name) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2);
}

function activePlayers() {
  return state.players.filter((player) => player.active);
}

function ranking() {
  return [...state.players].sort((a, b) => (b.wins / b.games) - (a.wins / a.games) || (b.diff / b.games) - (a.diff / a.games));
}

function nav(active = "Turnier") {
  const items = [
    ["Turnier", "trophy"], ["Rangliste", "chart"], ["Spielerpool", "users"], ["Archiv", "archive"],
  ];
  return `<nav class="nav">${items.map(([label, glyph]) => `<button class="nav-item ${active === label ? "active" : ""}">${icon(glyph, 19)}<span>${label}</span></button>`).join("")}</nav>`;
}

function logo(compact = false) {
  return `<div class="logo"><span class="logo-mark">S<span>/</span></span>${compact ? "" : '<span class="logo-word">softaware<span>kick</span></span>'}</div>`;
}

function statusPill() {
  return `<span class="status"><i></i>${state.status}</span>`;
}

function avatar(player, index = 0) {
  return `<span class="avatar avatar-${index % 6}">${initials(player.name)}</span>`;
}

function generateMatch() {
  if (state.match || activePlayers().length < 4) return;
  const picked = [...activePlayers()].sort((a, b) => a.games - b.games || a.id - b.id).slice(0, 4);
  state.match = { no: 32, teamA: [picked[0], picked[3]], teamB: [picked[1], picked[2]], scoreA: 0, scoreB: 0 };
  state.note = "Paarung fair aus 5 aktiven Spielern erzeugt";
  render();
}

function setScore(side, score) {
  if (!state.match) return;
  state.match[side] = Number(score);
  const other = side === "scoreA" ? "scoreB" : "scoreA";
  if (Number(score) === 5 && state.match[other] === 5) state.match[other] = 4;
  render();
}

function finishMatch() {
  const m = state.match;
  if (!m || (m.scoreA !== 5 && m.scoreB !== 5) || m.scoreA === m.scoreB) return;
  state.recent.unshift({
    no: m.no,
    teamA: m.teamA.map((p) => p.name).join(" · "),
    teamB: m.teamB.map((p) => p.name).join(" · "),
    score: `${m.scoreA}:${m.scoreB}`,
    time: "Gerade eben",
  });
  [...m.teamA, ...m.teamB].forEach((player) => player.games++);
  const winners = m.scoreA > m.scoreB ? m.teamA : m.teamB;
  winners.forEach((player) => player.wins++);
  state.match = null;
  state.note = "Spiel #32 abgeschlossen — Statistiken neu berechnet";
  render();
}

function deleteLast() {
  if (state.match) {
    state.match = null;
    state.note = "Offenes Spiel gelöscht";
  } else if (state.recent.length) {
    const removed = state.recent.shift();
    state.note = `Spiel #${removed.no} gelöscht — nächstes Löschen geht weiter zurück`;
  }
  render();
}

function togglePlayer(id) {
  if (state.match) {
    state.note = "Aktivstatus gesperrt: offenes Spiel zuerst abschließen oder löschen";
  } else {
    const player = state.players.find((entry) => entry.id === id);
    player.active = !player.active;
    state.note = `${player.name} ist jetzt ${player.active ? "aktiv" : "inaktiv"}`;
  }
  render();
}

function reset() {
  state = structuredClone(initialState);
  render();
}

function scoreControl(side) {
  const value = state.match?.[side] ?? 0;
  return `<div class="score-control" data-score-side="${side}">
    ${[0, 1, 2, 3, 4, 5].map((score) => `<button data-action="score" data-side="${side}" data-value="${score}" class="${value === score ? "selected" : ""}">${score}</button>`).join("")}
  </div>`;
}

function matchup(compact = false) {
  if (!state.match) {
    return `<div class="empty-match ${compact ? "compact" : ""}">
      <span class="empty-ball">${icon("ball", compact ? 26 : 34)}</span>
      <div><strong>Kein offenes Spiel</strong><p>Die nächste Paarung berücksichtigt Einsätze, Pausen und Wiederholungen.</p></div>
      <button class="button primary" data-action="generate">${icon("plus", 18)} Nächstes Spiel erzeugen</button>
    </div>`;
  }
  const m = state.match;
  const valid = (m.scoreA === 5 || m.scoreB === 5) && m.scoreA !== m.scoreB;
  return `<div class="matchup ${compact ? "compact" : ""}">
    <div class="match-team team-a">
      <span class="team-label">TEAM LIMETTE</span>
      ${m.teamA.map((p, i) => `<div class="match-player">${avatar(p, i)}<b>${p.name}</b></div>`).join("")}
    </div>
    <div class="score-zone">
      <div class="score-display"><span>${m.scoreA}</span><i>:</i><span>${m.scoreB}</span></div>
      <span class="score-hint">Ergebnis bis 5</span>
    </div>
    <div class="match-team team-b">
      <span class="team-label">TEAM ANTHRAZIT</span>
      ${m.teamB.map((p, i) => `<div class="match-player"><b>${p.name}</b>${avatar(p, i + 2)}</div>`).join("")}
    </div>
    <div class="score-pickers">${scoreControl("scoreA")}${scoreControl("scoreB")}</div>
    <div class="match-actions">
      <button class="button ghost danger" data-action="delete">${icon("trash", 17)} Löschen</button>
      <button class="button primary" data-action="finish" ${valid ? "" : "disabled"}>${icon("check", 17)} Spiel abschließen</button>
    </div>
  </div>`;
}

function recentRows(limit = 3) {
  return state.recent.slice(0, limit).map((game) => `<div class="recent-row">
    <span class="match-number">#${game.no}</span><span>${game.teamA}</span><strong>${game.score}</strong><span>${game.teamB}</span><time>${game.time}</time>
  </div>`).join("");
}

function playerList() {
  return state.players.map((player, i) => `<button class="player-toggle ${player.active ? "is-active" : ""}" data-action="toggle-player" data-id="${player.id}">
    ${avatar(player, i)}<span><strong>${player.name}</strong><small>${player.games} Spiele · ${Math.round((player.wins / player.games) * 100)} %</small></span><i></i>
  </button>`).join("");
}

function rankingRows(limit = 5) {
  return ranking().slice(0, limit).map((player, i) => `<div class="rank-row">
    <span class="rank-position">${player.games < 10 ? "—" : i + 1}</span>${avatar(player, i)}<span class="rank-name"><b>${player.name}</b>${player.games < 10 ? "<small>Vorläufig</small>" : ""}</span><strong>${Math.round((player.wins / player.games) * 100)} %</strong><span class="diff ${player.diff >= 0 ? "positive" : ""}">${player.diff > 0 ? "+" : ""}${player.diff}</span>
  </div>`).join("");
}

function header(title = state.tournament) {
  return `<header class="topbar">${logo()}<div class="top-title"><strong>${title}</strong>${statusPill()}</div><button class="icon-button">${icon("more")}</button></header>`;
}

function variantA() {
  return `<div class="variant variant-a">
    <aside class="sidebar">${logo()}${nav()}<div class="sidebar-foot"><span class="user-dot">SA</span><div><b>softaware</b><small>Gemeinsamer Zugang</small></div></div></aside>
    <main class="workspace">
      <header class="workspace-head"><div><p>AKTIVES TURNIER</p><h1>${state.tournament}</h1></div><div>${statusPill()}<button class="button ghost">Turnier verwalten</button></div></header>
      <div class="notice">${icon("ball", 18)}<span>${state.note}</span><button data-action="reset">Zurücksetzen</button></div>
      <section class="hero-card">
        <div class="section-title"><div><span>SPIEL #${state.match?.no ?? 32}</span><h2>${state.match ? "Offenes Spiel" : "Nächste Paarung"}</h2></div><span class="fairness">Faire Paarung · 5 aktiv</span></div>
        ${matchup()}
      </section>
      <section class="lower-grid">
        <div class="panel"><div class="panel-head"><div><span>TEILNEHMER</span><h3>Heute dabei</h3></div><b>${activePlayers().length}/${state.players.length}</b></div><div class="player-list">${playerList()}</div></div>
        <div class="panel"><div class="panel-head"><div><span>ZWISCHENSTAND</span><h3>Rangliste</h3></div><button>Alle anzeigen →</button></div><div class="ranking">${rankingRows()}</div></div>
      </section>
    </main>
  </div>`;
}

function variantB() {
  return `<div class="variant variant-b">
    ${header()}
    <div class="scoreboard-shell">
      <div class="scoreboard-meta"><span>NÄCHSTES MATCH · EIN TISCH</span><span>${activePlayers().length} Spieler aktiv</span></div>
      <section class="scoreboard-main">${matchup()}</section>
      <div class="scoreboard-note"><span>${state.note}</span><button data-action="reset">Demo zurücksetzen</button></div>
      <section class="bench">
        <div class="bench-head"><div><span>SPIELERBANK</span><h2>Wer ist heute dabei?</h2></div><p>Ein Klick ändert den Aktivstatus.<br/>Bei offenem Spiel ist die Auswahl gesperrt.</p></div>
        <div class="bench-players">${state.players.map((player, i) => `<button class="bench-player ${player.active ? "active" : ""}" data-action="toggle-player" data-id="${player.id}">${avatar(player, i)}<strong>${player.name}</strong><span>${player.active ? "Bereit" : "Pause"}</span></button>`).join("")}</div>
      </section>
      <section class="ticker"><span>LETZTE SPIELE</span><div>${state.recent.slice(0, 3).map((g) => `<p><b>#${g.no}</b> ${g.teamA} <strong>${g.score}</strong> ${g.teamB}</p>`).join("")}</div><button data-action="delete">${icon("trash", 16)} Letztes löschen</button></section>
    </div>
  </div>`;
}

function variantC() {
  return `<div class="variant variant-c">
    ${header("Turnierverwaltung")}
    <div class="tabs"><button class="active">Spiele</button><button>Teilnehmer</button><button>Rangliste</button><button>Einstellungen</button></div>
    <main class="table-workspace">
      <section class="table-main">
        <div class="compact-title"><div><span>${statusPill()} QUARTALSTURNIER</span><h1>${state.tournament}</h1><p>Gestartet am 1. Juli 2026 · ${state.recent.length + 29} Spiele</p></div><button class="button primary" data-action="generate" ${state.match ? "disabled" : ""}>${icon("plus", 17)} Spiel erzeugen</button></div>
        <div class="inline-alert"><b>Systemstatus</b><span>${state.note}</span><button data-action="reset">Reset</button></div>
        ${state.match ? `<div class="open-row"><div><span>OFFENES SPIEL #${state.match.no}</span><b>${state.match.teamA.map(p => p.name).join(" + ")}</b><i>gegen</i><b>${state.match.teamB.map(p => p.name).join(" + ")}</b></div><div>${scoreControl("scoreA")}${scoreControl("scoreB")}</div><button class="button primary small" data-action="finish" ${((state.match.scoreA === 5 || state.match.scoreB === 5) && state.match.scoreA !== state.match.scoreB) ? "" : "disabled"}>Abschließen</button><button class="icon-button danger" data-action="delete">${icon("trash", 18)}</button></div>` : ""}
        <div class="data-table">
          <div class="data-head"><span>SPIEL</span><span>TEAM A</span><span>ERGEBNIS</span><span>TEAM B</span><span>ZEITPUNKT</span><span></span></div>
          ${state.recent.map((game) => `<div class="data-row"><span>#${game.no}</span><b>${game.teamA}</b><strong>${game.score}</strong><b>${game.teamB}</b><time>${game.time}</time><button>${icon("more", 17)}</button></div>`).join("")}
        </div>
      </section>
      <aside class="right-rail">
        <div class="rail-block"><div class="rail-title"><span>TEILNEHMER</span><b>${activePlayers().length} aktiv</b></div>${playerList()}</div>
        <div class="rail-block"><div class="rail-title"><span>TOP 3</span><button>Rangliste →</button></div>${rankingRows(3)}</div>
      </aside>
    </main>
  </div>`;
}

function stateInspector() {
  const relevant = {
    variant,
    activePlayerIds: activePlayers().map((player) => player.id),
    openMatch: state.match ? {
      no: state.match.no,
      teamA: state.match.teamA.map((p) => p.name),
      teamB: state.match.teamB.map((p) => p.name),
      score: [state.match.scoreA, state.match.scoreB],
    } : null,
    recentMatchNos: state.recent.map((game) => game.no),
    systemMessage: state.note,
  };
  return `<details class="state-inspector"><summary>Prototyp-Zustand ansehen</summary><pre>${JSON.stringify(relevant, null, 2)}</pre></details>`;
}

function switcher() {
  return `<div class="prototype-switcher" role="navigation" aria-label="Prototyp-Varianten">
    <button data-action="prev" aria-label="Vorherige Variante">←</button>
    <span><small>UI-PROTOTYP</small><b>${variant} — ${names[variant]}</b></span>
    <button data-action="next" aria-label="Nächste Variante">→</button>
  </div>`;
}

function render() {
  const variants = { A: variantA, B: variantB, C: variantC };
  document.querySelector("#app").innerHTML = `${variants[variant]()}${stateInspector()}${switcher()}`;
  document.body.dataset.variant = variant;
}

function cycle(direction) {
  const keys = Object.keys(names);
  const index = keys.indexOf(variant);
  variant = keys[(index + direction + keys.length) % keys.length];
  const params = new URLSearchParams(location.search);
  params.set("variant", variant);
  history.replaceState(null, "", `${location.pathname}?${params}`);
  render();
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const actions = {
    generate: generateMatch,
    finish: finishMatch,
    delete: deleteLast,
    reset,
    "toggle-player": () => togglePlayer(Number(button.dataset.id)),
    score: () => setScore(button.dataset.side, button.dataset.value),
    prev: () => cycle(-1),
    next: () => cycle(1),
  };
  actions[button.dataset.action]?.();
});

addEventListener("keydown", (event) => {
  const tag = document.activeElement?.tagName;
  if (["INPUT", "TEXTAREA"].includes(tag) || document.activeElement?.isContentEditable) return;
  if (event.key === "ArrowLeft") cycle(-1);
  if (event.key === "ArrowRight") cycle(1);
});

addEventListener("popstate", () => { variant = getVariant(); render(); });
render();

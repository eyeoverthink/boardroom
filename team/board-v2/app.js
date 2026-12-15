"use strict";

// Boardroom v2. The call is the screen. Speech stays on the recording.
// A decision replays from one artifact. A kill stays dead.

const FALLBACK_SEATS = [
  { slug: "exec-ceo", name: "CEO", title: "Chief Executive", lane: "Priorities, wedge, what not to build", color: "#d8b36a", kind: "sdk", initials: "CEO" },
  { slug: "exec-cto", name: "CTO", title: "Chief Technology", lane: "Build truth, verified diffs, smallest correct change", color: "#7fb8d8", kind: "sdk", initials: "CTO" },
  { slug: "exec-cio", name: "CIO", title: "Chief Information", lane: "Evidence, provenance, zero-leak", color: "#9fd8a5", kind: "sdk", initials: "CIO" },
  { slug: "cmo", name: "CMO", title: "Chief Media", lane: "Posters, ads, shorts, longs, film \u2014 concept to crew", color: "#d88fb4", kind: "sdk", initials: "CMO" },
  { slug: "maintenance", name: "Wrench", title: "Maintenance", lane: "Ground-up diagnosis, evidence before theory", color: "#b4a5d8", kind: "sdk", initials: "MNT" },
  { slug: "wildcard", name: "Wildcard", title: "Unaligned advisor", lane: "The unconventional read, candor without padding", color: "#d87f7f", kind: "ollama", model: "hf.co/bofenghuang/violet twists-qwen3-8b", endpoint: "http://127.0.0.1:11434/v1/chat/completions", initials: "WLD" },
];

// Five fixed marks. Index 0 is the floor chair opposite the lens, and it is not a mark.
// Homes are roster order. Taking the floor swaps that seat with the floor chair only.
const SLOTS = [
  { id: "opposite", x: 50, anchor: "top" },
  { id: "m1", n: 1, x: 12, anchor: "top" },
  { id: "m2", n: 2, x: 88, anchor: "top" },
  { id: "m3", n: 3, x: 10, anchor: "mid" },
  { id: "m4", n: 4, x: 90, anchor: "mid" },
  { id: "m5", n: 5, x: 16, anchor: "bottom" },
];

const MECHANISM = "GET /api/seats";
const DEAD_LINE = "Killed. It stays dead.";

const state = {
  seats: FALLBACK_SEATS.map(copySeat),
  source: "fallback",
  runtime: "unknown",
  floor: null,
  line: "",
  objects: [
    {
      id: "d-replay",
      kind: "decision",
      slug: "exec-ceo",
      from: "CEO",
      text: "A decision replays from one artifact.",
      speech: "A decision replays from one artifact. This object is the whole recording. The check is replay of this object alone.",
      check: "replay(artifact) reads only this object",
      status: "live",
    },
    {
      id: "c-ship",
      kind: "claim",
      slug: "exec-cto",
      from: "CTO",
      text: "v2 ships as a static room with no build step.",
      speech: "A claim that ships names its check. This check is node --check team/board-v2/app.js.",
      check: "node --check team/board-v2/app.js",
      status: "live",
    },
    {
      id: "d-kill",
      kind: "decision",
      slug: "exec-ceo",
      from: "CEO",
      text: "Chat chrome.",
      speech: "Chat chrome.",
      check: "no restore path \u2014 a kill stays on the table",
      status: "killed",
    },
  ],
  failures: [],
  recording: null,
  linkDown: false,
};

let loadGen = 0;

function copySeat(s) {
  return {
    slug: String(s.slug || ""),
    name: String(s.name || s.slug || ""),
    title: String(s.title || ""),
    lane: String(s.lane || ""),
    color: String(s.color || "#9aa78c"),
    initials: String(s.initials || ""),
    kind: String(s.kind || ""),
    model: s.model ? String(s.model) : undefined,
    endpoint: s.endpoint ? String(s.endpoint) : undefined,
  };
}

function $(id) { return document.getElementById(id); }

function leaveFailure(repro) {
  const existing = state.failures.find((f) => f.id === repro.id);
  if (existing) {
    existing.text = repro.text;
    existing.detail = repro.detail;
    existing.mechanism = repro.mechanism;
    existing.check = repro.check;
    return;
  }
  state.failures.push(repro);
}

function remember(take, speech) {
  if (!state.recording) {
    state.recording = {
      id: "rec-tape",
      kind: "recording",
      check: "plate clamps to two lines; the full line stays on this recording",
      takes: [],
    };
  }
  state.recording.takes.push({ take: take, speech: String(speech) });
  state.line = String(speech);
}

// One artifact in. Nothing else is read. A killed artifact cannot come back.
function callFromArtifact(artifact) {
  const speech = artifact.status === "killed"
    ? DEAD_LINE
    : String(artifact.speech || artifact.text || "");
  return {
    floor: artifact.slug ? String(artifact.slug) : null,
    speech: speech,
    take: artifact.id,
  };
}

function replay(artifact) {
  if (!artifact) return;
  if (artifact.kind !== "decision" && artifact.kind !== "claim") return;
  const call = callFromArtifact({
    id: artifact.id,
    kind: artifact.kind,
    slug: artifact.slug,
    status: artifact.status,
    speech: artifact.speech,
    text: artifact.text,
  });
  state.floor = call.floor;
  remember(call.take, call.speech);
  render();
}

function kill(artifact) {
  if (!artifact || artifact.status === "killed") return;
  if (artifact.kind !== "decision" && artifact.kind !== "claim") return;
  artifact.status = "killed";
  replay(artifact);
}

function giveFloor(seat) {
  state.floor = seat.slug;
  remember(seat.slug, seat.lane || seat.name);
  render();
}

function layout() {
  const seats = state.seats.slice(0, SLOTS.length);
  const placed = seats.slice();
  const floorIdx = placed.findIndex((s) => s.slug === state.floor);
  if (floorIdx > 0) {
    const home = placed[0];
    placed[0] = placed[floorIdx];
    placed[floorIdx] = home;
  }
  return SLOTS.map((slot, i) => ({
    slot: slot,
    seat: placed[i] || null,
    floor: !!(placed[i] && placed[i].slug === state.floor),
  }));
}

function slateText() {
  if (state.source === "live" && state.runtime === "up") return "roster: live from /api/seats \u00b7 runtime up";
  if (state.source === "live") return "roster: live from /api/seats \u00b7 runtime down";
  if (state.failures.some((f) => f.id === "repro-seats")) return "roster: six hardcoded seats \u00b7 /api/seats unreachable";
  return "roster: six hardcoded seats";
}

function objectColor(artifact) {
  if (artifact.status === "killed") return "#d87f7f";
  if (artifact.kind === "repro") return "#b4a5d8";
  if (artifact.kind === "recording") return "#9aa78c";
  if (artifact.kind === "claim") return "#7fb8d8";
  return "#d8b36a";
}

function objectLabel(artifact) {
  if (artifact.kind === "recording") return "recording";
  if (artifact.kind === "repro") return "repro \u00b7 stays";
  const who = artifact.from ? " \u00b7 " + artifact.from : "";
  if (artifact.status === "killed") return artifact.kind + who + " \u00b7 dead";
  if (artifact.kind === "claim") {
    return String(artifact.check || "").trim()
      ? "claim \u00b7 " + artifact.from + " \u00b7 ships"
      : "claim \u00b7 " + artifact.from + " \u00b7 no check";
  }
  return "decision" + who;
}

function renderSlots() {
  const root = $("slots");
  root.replaceChildren();
  for (const placed of layout()) {
    const slot = document.createElement("div");
    slot.className = "slot " + placed.slot.anchor;
    slot.style.left = placed.slot.x + "%";
    slot.dataset.slot = placed.slot.id;
    if (placed.slot.n) {
      const mark = document.createElement("i");
      mark.className = "mark";
      mark.textContent = String(placed.slot.n);
      slot.appendChild(mark);
    }
    if (placed.seat) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seat plate" + (placed.floor ? " floor" : "");
      btn.style.setProperty("--seat", placed.seat.color);
      btn.dataset.slug = placed.seat.slug;
      btn.setAttribute("aria-pressed", placed.floor ? "true" : "false");

      const role = document.createElement("div");
      role.className = "role";
      role.textContent = placed.seat.title || placed.seat.slug;

      const name = document.createElement("div");
      name.className = "name";
      name.textContent = placed.seat.name;

      btn.appendChild(role);
      btn.appendChild(name);
      btn.addEventListener("click", () => giveFloor(placed.seat));
      slot.appendChild(btn);
      if (placed.floor && state.line) {
        const line = document.createElement("p");
        line.className = "spoken";
        line.textContent = state.line;
        slot.appendChild(line);
      }
    }
    root.appendChild(slot);
  }
}

function addProof(parent, artifact) {
  if (artifact.mechanism) {
    const m = document.createElement("p");
    m.className = "proof";
    m.textContent = "mechanism: " + artifact.mechanism;
    parent.appendChild(m);
  }
  if (artifact.check) {
    const c = document.createElement("p");
    c.className = "proof";
    c.textContent = "check: " + artifact.check;
    parent.appendChild(c);
  }
}

function renderObject(artifact) {
  const el = document.createElement("article");
  el.className = "object " + artifact.kind + (artifact.status === "killed" ? " killed" : "");
  el.dataset.id = artifact.id;
  el.style.setProperty("--object-color", objectColor(artifact));

  const header = document.createElement("header");
  header.textContent = objectLabel(artifact);
  el.appendChild(header);

  const body = document.createElement("p");
  body.className = "body";
  if (artifact.kind === "recording") {
    const takes = artifact.takes || [];
    const latest = takes.length ? takes[takes.length - 1] : null;
    body.textContent = latest ? latest.speech : "";
    el.appendChild(body);
    const meta = document.createElement("p");
    meta.className = "meta";
    meta.textContent = "takes: " + takes.length + (latest ? " \u00b7 from " + latest.take : "");
    el.appendChild(meta);
  } else {
    body.textContent = artifact.text || "";
    el.appendChild(body);
    if (artifact.detail) {
      const detail = document.createElement("p");
      detail.className = "detail";
      detail.textContent = artifact.detail;
      el.appendChild(detail);
    }
  }
  addProof(el, artifact);

  if (artifact.kind === "decision" || artifact.kind === "claim") {
    const actions = document.createElement("div");
    actions.className = "actions";
    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.className = "replay";
    replayBtn.textContent = "Replay";
    replayBtn.addEventListener("click", () => replay(artifact));
    actions.appendChild(replayBtn);
    if (artifact.status !== "killed") {
      const killBtn = document.createElement("button");
      killBtn.type = "button";
      killBtn.className = "kill";
      killBtn.textContent = "Kill";
      killBtn.addEventListener("click", () => kill(artifact));
      actions.appendChild(killBtn);
    }
    el.appendChild(actions);
  }
  return el;
}

function renderObjects() {
  const root = $("objects");
  root.replaceChildren();
  const items = state.objects.concat(state.recording ? [state.recording] : [], state.failures);
  for (const artifact of items) root.appendChild(renderObject(artifact));
}

function renderLink() {
  const link = $("link");
  link.hidden = !state.linkDown;
  $("mechanism").textContent = "mechanism: " + MECHANISM;
}

function render() {
  $("slate").textContent = slateText();
  renderSlots();
  renderObjects();
  renderLink();
}


async function loadDecisions() {
  try {
    const r = await fetch("/api/decisions", { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return;
    const data = await r.json();
    const live = (data.decisions || []).map((d) => ({
      id: "live-" + d.id,
      kind: "decision",
      slug: d.seat,
      status: "live",
      text: d.text,
      check: d.check || "no check named",
      at: d.at,
      liveCaptured: true,
    }));
    // replace prior live-captured objects, keep the artifact objects
    state.objects = state.objects.filter((o) => !o.liveCaptured).concat(live);
    renderObjects();
  } catch {}
}

async function loadSeats() {
  const gen = ++loadGen;
  try {
    const r = await fetch("/api/seats", {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });
    if (gen !== loadGen) return;
    if (!r.ok) throw new Error(MECHANISM + " " + r.status);
    let data;
    try { data = await r.json(); }
    catch { throw new Error(MECHANISM + " did not return JSON"); }
    if (!data || !Array.isArray(data.seats) || data.seats.length === 0) {
      throw new Error(MECHANISM + " returned no seats");
    }
    state.seats = data.seats.map(copySeat);
    state.source = "live";
    state.runtime = data.runtime === "up" ? "up" : "down";
    state.linkDown = state.runtime !== "up";
    if (state.runtime !== "up") {
      leaveFailure({
        id: "repro-runtime",
        kind: "repro",
        text: 'fetch("/api/seats")',
        mechanism: MECHANISM,
        detail: "runtime down",
        check: "live seats kept; runtime is down",
      });
    }
  } catch (error) {
    if (gen !== loadGen) return;
    state.seats = FALLBACK_SEATS.map(copySeat);
    state.source = "fallback";
    state.runtime = "down";
    state.linkDown = true;
    leaveFailure({
      id: "repro-seats",
      kind: "repro",
      text: 'fetch("/api/seats")',
      mechanism: MECHANISM,
      detail: String(error && error.message ? error.message : error),
      check: "fallback seats length is 6",
    });
  }
  if (gen !== loadGen) return;
  if (state.floor && !state.seats.some((s) => s.slug === state.floor)) {
    state.floor = state.seats[0] ? state.seats[0].slug : null;
  }
  render();
}

function boot() {
  $("reconnect").addEventListener("click", () => { loadSeats(); });
  replay(state.objects[0]);
  loadSeats();
  loadDecisions();
  setInterval(loadDecisions, 15000);
}

function assertReplay() {
  if (FALLBACK_SEATS.length !== 6) throw new Error("check failed: fallback seats length is 6");
  const live = callFromArtifact({
    id: "d-replay",
    slug: "exec-ceo",
    status: "live",
    speech: "A decision replays from one artifact.",
    text: "other",
  });
  if (live.take !== "d-replay" || live.floor !== "exec-ceo" || live.speech !== "A decision replays from one artifact.") {
    throw new Error("check failed: a decision must replay from one artifact");
  }
  const dead = callFromArtifact({
    id: "d-kill",
    slug: "exec-ceo",
    status: "killed",
    speech: "Chat chrome.",
    text: "Chat chrome.",
  });
  if (dead.speech !== DEAD_LINE) throw new Error("check failed: a kill stays dead");
  const claim = state.objects.find((o) => o.id === "c-ship");
  if (!claim || String(claim.check || "").trim() !== "node --check team/board-v2/app.js") {
    throw new Error("check failed: a claim that ships must name its check");
  }
  const savedFloor = state.floor;
  state.floor = "maintenance";
  const placed = layout();
  state.floor = savedFloor;
  if (placed.length !== 6 || placed.filter((p) => p.slot.n).length !== 5) {
    throw new Error("check failed: five fixed marks");
  }
  if (placed[0].slot.id !== "opposite" || placed[0].seat.slug !== "maintenance" || !placed[0].floor) {
    throw new Error("check failed: floor must sit opposite the lens");
  }
  if (placed[1].seat.slug !== "exec-cto" || placed[4].slot.n !== 4 || placed[4].seat.slug !== "exec-ceo" || placed[5].slot.n !== 5) {
    throw new Error("check failed: marks must stay put");
  }
}

assertReplay();
if (typeof document !== "undefined") boot();

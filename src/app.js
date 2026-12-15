// Boardroom client — seats, conversation, and the table.
const state = {
  seats: [],
  addressed: new Set(),
  busy: new Set(),
  cards: [],
  history: {}, // per-seat conversation history for local-model seats
};

const $ = (id) => document.getElementById(id);
const uid = () => "c" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  return r.json();
}

// ---- seats rail ------------------------------------------------------------
async function loadSeats() {
  const data = await api("/api/seats");
  state.seats = data.seats;
  const rs = $("runtime-state");
  rs.textContent = data.runtime === "up" ? "the team is seated" : "the team is assembling";
  rs.classList.toggle("up", data.runtime === "up");
  renderSeats();
  if (data.runtime !== "up") setTimeout(loadSeats, 4000);
}

function renderSeats() {
  const el = $("seats");
  el.innerHTML = "";
  for (const s of state.seats) {
    const div = document.createElement("div");
    div.className = "seat" + (state.addressed.has(s.slug) ? " addressed" : "");
    div.style.setProperty("--seat-color", s.color);
    div.innerHTML = `
      <div class="seat-avatar">${s.initials}</div>
      <div style="min-width:0">
        <div class="seat-name">${s.name}</div>
        <div class="seat-title">${s.title}</div>
        <div class="seat-lane">${s.lane}</div>
      </div>
      <div class="seat-status ${state.busy.has(s.slug) ? "busy" : ""}"></div>`;
    div.onclick = () => {
      state.addressed.has(s.slug) ? state.addressed.delete(s.slug) : state.addressed.add(s.slug);
      renderSeats();
      renderAddressing();
    };
    el.appendChild(div);
  }
}

function renderAddressing() {
  const names = state.seats.filter((s) => state.addressed.has(s.slug)).map((s) => s.name);
  $("addressing-label").textContent = names.length ? `addressing: ${names.join(" · ")}` : "addressing: no one";
}


// ---- plain-language routing ------------------------------------------------
// when nobody is picked, the room decides who should answer — in words anyone understands
const ROUTE_CUES = [
  { slug: "maintenance", words: ["broken", "not working", "error", "bug", "crash", "fix", "doesn't work", "wont work", "won't work", "stopped", "down", "slow", "freezes", "stuck"], why: "it sounded like something is broken" },
  { slug: "cmo", words: ["video", "poster", "image", "picture", "ad ", "advert", "shorts", "youtube", "logo", "post ", "content", "design", "brand", "film", "movie"], why: "it sounded like making media or marketing material" },
  { slug: "exec-cio", words: ["is it true", "verify", "prove", "proof", "check if", "audit", "real", "correct", "accurate", "sure about"], why: "it sounded like something needs checking or proving" },
  { slug: "exec-cto", words: ["build", "make it", "create the", "add a feature", "code", "implement", "ship", "how hard"], why: "it sounded like something needs building" },
  { slug: "wildcard", words: ["unfiltered", "honest opinion", "no filter", "wildcard", "controversial"], why: "it sounded like you want an unfiltered take" },
];

function routeByKeywords(text) {
  const t = text.toLowerCase();
  for (const cue of ROUTE_CUES) {
    if (cue.words.some((w) => t.includes(w))) {
      const seat = state.seats.find((s) => s.slug === cue.slug);
      if (seat) return { seat, why: cue.why };
    }
  }
  const ceo = state.seats.find((s) => s.slug === "exec-ceo") || state.seats[0];
  return { seat: ceo, why: "it sounded like a decision or a question about what matters" };
}

// the model proposes, the gate disposes: the server asks the local seat which
// officer fits, accepts only exact real slugs, and we fall back to keyword
// cues when the router declines — never to nothing.
async function routePlainLanguage(text) {
  try {
    const res = await fetch("/api/route", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(22000),
    }).then((r) => r.json());
    if (res.routed) {
      const seat = state.seats.find((s) => s.slug === res.slug);
      if (seat) {
        const how = res.via === "hdc-gate"
          ? "the room knew instantly whose lane this is — it cost nothing"
          : "the room thought it over and chose " + seat.name + "'s lane";
        return { seat, why: how };
      }
    }
  } catch {}
  return routeByKeywords(text);
}

// ---- conversation ----------------------------------------------------------
function addMsg(who, text, opts = {}) {
  const convo = $("convo");
  const div = document.createElement("div");
  div.className = "msg" + (opts.user ? " user" : "") + (opts.error ? " error" : "");
  div.style.setProperty("--msg-color", opts.color || "var(--ink-dim)");
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  div.innerHTML = `
    <div class="msg-head">
      <span class="msg-who">${who}</span>
      <span class="msg-meta">${time}${opts.ms ? ` · ${(opts.ms / 1000).toFixed(1)}s` : ""}</span>
    </div>
    <div class="msg-body"></div>`;
  div.querySelector(".msg-body").textContent = text;
  if (opts.plain) {
    const strip = document.createElement("div");
    strip.className = "msg-plain";
    strip.textContent = "in plain terms: " + opts.plain;
    div.appendChild(strip);
  }
  if (opts.note) div.classList.add("note");
  if (!opts.user && !opts.error && !opts.note) {
    const pin = document.createElement("button");
    pin.className = "msg-pin";
    pin.textContent = "pin to the table";
    pin.onclick = () => addCard(text, opts.who || who, opts.color, null, null);
    div.appendChild(pin);
  }
  convo.appendChild(div);
  convo.scrollTop = convo.scrollHeight;
  return div;
}

function addTyping(name) {
  const convo = $("convo");
  const div = document.createElement("div");
  div.className = "typing";
  div.dataset.typing = name;
  const started = Date.now();
  const explain = () => {
    const secs = Math.round((Date.now() - started) / 1000);
    let what = `${name} is thinking`;
    if (secs > 20) what = `${name} is still working — reading real files and checking its work`;
    if (secs > 90) what = `${name} is doing something big — building or verifying can take several minutes. it has not forgotten you`;
    div.textContent = `${what} (${secs}s)`;
  };
  explain();
  div._timer = setInterval(explain, 1000);
  convo.appendChild(div);
  convo.scrollTop = convo.scrollHeight;
}
function clearTyping() {
  document.querySelectorAll(".typing").forEach((e) => { clearInterval(e._timer); e.remove(); });
}

async function send() {
  const input = $("input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  let targets = state.seats.filter((s) => state.addressed.has(s.slug));
  let routed = null;
  if (targets.length === 0) {
    routed = await routePlainLanguage(text);
    targets = [routed.seat];
  }
  addMsg("you", text, { user: true });
  if (routed) {
    addMsg("the room", "you didn't pick anyone, so I asked " + routed.seat.name + " — " + routed.why + ". tap a face on the left if you'd rather choose yourself.", { note: true });
  }
  for (const seat of targets) {
    state.busy.add(seat.slug);
    renderSeats();
    addTyping(seat.name);
  }
  $("send").disabled = true;
  await Promise.all(targets.map(async (seat) => {
    try {
      const hist = state.history[seat.slug] || [];
      const posted = await api("/api/turn", { seat: seat.slug, text, history: hist });
      const result = posted.turnId ? await pollTurn(posted.turnId) : posted;
      clearTyping();
      if (result.error && !result.reply) {
        addMsg(seat.name, result.error, { error: true, color: seat.color, ms: result.ms });
      } else {
        addMsg(seat.name, result.reply, { color: seat.color, ms: result.ms, who: seat.name, plain: result.plain });
        if (seat.kind === "ollama") {
          state.history[seat.slug] = [...hist, { role: "user", content: text }, { role: "assistant", content: result.reply }].slice(-20);
        }
      }
    } catch (e) {
      addMsg(seat.name, "the seat did not answer — runtime trouble", { error: true, color: seat.color });
    } finally {
      state.busy.delete(seat.slug);
      clearTyping();
      renderSeats();
    }
  }));
  $("send").disabled = false;
  $("input").focus();
}

// ---- the table -------------------------------------------------------------

async function pollTurn(turnId) {
  for (;;) {
    await new Promise((r) => setTimeout(r, 2500));
    try {
      const rec = await fetch("/api/turns/" + turnId).then((r) => r.json());
      if (rec.status === "done" || rec.status === "error") return rec;
    } catch {}
  }
}

// reattach to turns that were still running when the page last reloaded —
// results are on disk server-side; nothing is lost by closing the tab
async function reattachInflight() {
  for (let i = 0; i < 20 && !state.seats.length; i++) await new Promise((r) => setTimeout(r, 250));
  try {
    const { inflight } = await fetch("/api/inflight").then((r) => r.json());
    for (const [slug, turnId] of Object.entries(inflight || {})) {
      const seat = state.seats.find((x) => x.slug === slug);
      if (!seat) continue;
      state.busy.add(slug);
      renderSeats();
      addTyping(seat.name);
      pollTurn(turnId).then((result) => {
        clearTyping();
        if (result.error && !result.reply) {
          addMsg(seat.name, result.error, { error: true, color: seat.color, ms: result.ms });
        } else {
          addMsg(seat.name, result.reply, { color: seat.color, ms: result.ms, who: seat.name, plain: result.plain });
        }
        state.busy.delete(slug);
        clearTyping();
        renderSeats();
      });
    }
  } catch {}
}

async function loadBoard() {
  const data = await api("/api/board");
  state.cards = data.cards || [];
  renderCards();
}

let saveTimer = null;
function saveBoard() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api("/api/board", { cards: state.cards }), 600);
}

function addCard(text, from, color, x, y) {
  const t = $("table");
  const card = {
    id: uid(),
    text: String(text).slice(0, 1200),
    from: from || "note",
    color: color || "#9cb873",
    x: x ?? 40 + Math.random() * (t.clientWidth - 300),
    y: y ?? 30 + Math.random() * (t.clientHeight - 220),
  };
  state.cards.push(card);
  renderCard(card);
  saveBoard();
}

function renderCards() {
  $("table").innerHTML = "";
  for (const c of state.cards) renderCard(c);
}

function renderCard(c) {
  const div = document.createElement("div");
  div.className = "card";
  div.style.left = c.x + "px";
  div.style.top = c.y + "px";
  div.style.setProperty("--card-color", c.color);
  div.innerHTML = `
    <div class="card-head">
      <span class="card-from">${c.from}</span>
      <span class="card-x" title="remove">×</span>
    </div>
    <div class="card-body"></div>`;
  div.querySelector(".card-body").textContent = c.text;
  div.querySelector(".card-x").onclick = (e) => {
    e.stopPropagation();
    state.cards = state.cards.filter((k) => k.id !== c.id);
    div.remove();
    saveBoard();
  };

  // drag
  let drag = null;
  div.onpointerdown = (e) => {
    if (e.target.classList.contains("card-x") || div.classList.contains("editing")) return;
    drag = { dx: e.clientX - c.x, dy: e.clientY - c.y };
    div.setPointerCapture(e.pointerId);
  };
  div.onpointermove = (e) => {
    if (!drag) return;
    c.x = Math.max(0, e.clientX - drag.dx);
    c.y = Math.max(0, e.clientY - drag.dy);
    div.style.left = c.x + "px";
    div.style.top = c.y + "px";
  };
  div.onpointerup = () => { if (drag) { drag = null; saveBoard(); } };

  // edit on double click
  div.ondblclick = (e) => {
    e.stopPropagation();
    const body = div.querySelector(".card-body");
    div.classList.add("editing");
    body.contentEditable = "true";
    body.focus();
    body.onblur = () => {
      c.text = body.textContent.slice(0, 1200);
      div.classList.remove("editing");
      body.contentEditable = "false";
      saveBoard();
    };
  };
  $("table").appendChild(div);
}

// double-click empty table space pins a fresh note
$("table").addEventListener("dblclick", (e) => {
  if (e.target.id !== "table") return;
  const r = e.target.getBoundingClientRect();
  addCard("", "note", "#9cb873", e.clientX - r.left - 110, e.clientY - r.top - 20);
  const cards = document.querySelectorAll(".card");
  const last = cards[cards.length - 1];
  if (last) {
    const ev = new MouseEvent("dblclick", { bubbles: true });
    last.dispatchEvent(ev);
  }
});

// ---- boot ------------------------------------------------------------------
$("send").onclick = send;
$("input").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
});
loadSeats();
loadBoard();
reattachInflight();
renderAddressing();
window.addEventListener("resize", renderCards);

// ---- the stage: dual pane, camera, footage ---------------------------------
const stage = $("stage");
$("stage-open").onclick = () => { stage.classList.toggle("hidden"); };
$("stage-close").onclick = () => stage.classList.add("hidden");
document.querySelectorAll(".stage-tab").forEach((t) => {
  t.onclick = () => {
    document.querySelectorAll(".stage-tab").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".stage-pane").forEach((x) => x.classList.remove("active"));
    t.classList.add("active");
    $("pane-" + t.dataset.tab).classList.add("active");
    if (t.dataset.tab === "footage") loadFootage();
  };
});

// poor-man's live view: poll the control-plane screenshot while the camera tab is open
let cameraTimer = null;
function pollCamera() {
  const img = $("camera-feed");
  const tick = () => {
    if (!stage.classList.contains("hidden") && $("pane-camera").classList.contains("active")) {
      img.src = "/ui/see.png?t=" + Date.now();
    }
  };
  tick();
  cameraTimer = setInterval(tick, 2500);
}
pollCamera();

async function refreshCameraStatus() {
  try {
    const s = await api("/ui/status");
    $("camera-status").textContent = s.up ? (s.recording ? "recording" : "browser up") : "browser asleep — first action wakes it";
  } catch { $("camera-status").textContent = "control plane offline"; }
}
refreshCameraStatus();
setInterval(refreshCameraStatus, 8000);

$("record-stop").onclick = async () => {
  const r = await api("/ui/record/stop", {});
  $("camera-status").textContent = r.file ? `kept: ${r.file}` : (r.error || "no footage");
  if (r.file) loadFootage();
};

async function loadFootage() {
  const data = await api("/api/media");
  const list = $("footage-list");
  list.innerHTML = "";
  const items = (data.media || []).slice().reverse();
  if (!items.length) {
    list.innerHTML = '<div class="camera-note" style="padding:18px">no footage yet — agents record every driven session; stop & keep footage after a run</div>';
    return;
  }
  for (const m of items) {
    const div = document.createElement("div");
    div.className = "footage-item";
    div.innerHTML = `<video src="/api/media-file/${m.file}" controls preload="metadata"></video>
      <div class="footage-meta"><span>${m.kind || "footage"}</span><span>${(m.recorded || "").slice(0, 16).replace("T", " ")}</span></div>`;
    list.appendChild(div);
  }
}

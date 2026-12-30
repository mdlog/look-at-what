const $ = (id) => document.getElementById(id);
const video = $("video");
const voice = new Audio();
const screen = $("screen");
const words = $("words");
const what = $("what");

const state = { clips: [], relatives: [], names: {}, clip: null, done: new Set(), speaking: -1, answers: true, asked: false, gate: -1, answeredAt: 0 };
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function show(text, answer = false) {
  if (words.textContent === text) return;
  words.textContent = text;
  words.toggleAttribute("data-answer", answer);
  words.toggleAttribute("data-long", text.length > 44);
}

/** The words being spoken in the film right now, a few at a time. */
function heard(t) {
  const all = state.clip.words;
  const i = all.findLastIndex((w) => w.start <= t);
  if (i < 0 || t - all[i].end > 1.4 || all[i].end <= state.answeredAt) return "";
  let from = i;
  while (from > 0 && i - from < 7 && all[from].start - all[from - 1].end < 0.7 && !/[.!?]$/.test(all[from - 1].text)) from--;
  return all.slice(from, i + 1).map((w) => w.text).join(" ");
}

function playLabel() {
  const playing = !video.paused || state.speaking >= 0;
  $("play").textContent = playing ? "Pause" : "Play";
}

/** Says one line. A held line stops the film first; a line in a gap lowers its sound. */
async function say(i, hold) {
  const line = state.clip.lines[i];
  state.speaking = i;
  state.done.add(i);
  if (hold) video.pause(); else video.volume = 0.25;
  voice.src = line.audio;
  show(line.text, true);
  playLabel();
  const finished = new Promise((done) => { voice.onended = done; voice.onerror = done; voice.onabort = done; });
  try { await voice.play(); await finished; } catch { /* the line stays readable on screen */ }
  if (state.speaking !== i) return;
  state.speaking = -1;
  state.answeredAt = video.currentTime;
  video.volume = 1;
  show("");
  if (hold && !video.ended) await video.play().catch(() => {});
  playLabel();
}

function tick() {
  requestAnimationFrame(tick);
  const { clip } = state;
  if (!clip || video.paused || state.speaking >= 0) return;
  const t = video.currentTime;
  if (state.gate >= 0 && t >= clip.lines[state.gate].at) {
    video.pause();
    show("");
    what.hidden = false;
    $("guess").hidden = state.still || clip.id !== state.guess?.clip || localStorage.getItem("guessed") !== null;
    what.focus();
    playLabel();
    return;
  }
  if (state.answers && state.gate < 0) {
    const next = clip.lines.findIndex((l, i) => !state.done.has(i) && t >= l.at);
    if (next >= 0) { say(next, clip.lines[next].mode === "hold"); return; }
  }
  show(heard(t));
}

function stop() {
  voice.pause();
  state.speaking = -1;
  video.volume = 1;
  what.hidden = true;
  $("guess").hidden = true;
}

function seek(t) {
  stop();
  state.gate = -1;
  state.answeredAt = 0;
  video.currentTime = t;
  state.done = new Set(state.clip.lines.flatMap((l, i) => (l.at < t - 0.05 ? [i] : [])));
}

function open(id, at = 0, play = false) {
  const clip = state.clips.find((c) => c.id === id);
  if (!clip) return;
  stop();
  if (state.clip !== clip) { state.clip = clip; video.src = clip.video; }
  seek(at);
  state.gate = !state.asked && !clip.silent && at === 0 && clip.lines.length ? 0 : -1;
  $("now").textContent = `${clip.title}, ${clip.year}. ${clip.silent ? "A silent film: every voice you hear is ours." : "Real sound from the day."}`;
  drawReels();
  drawScript();
  show(play ? "" : "The picture is covered. Press play and listen.");
  if (play) video.play().catch(() => {});
  playLabel();
}

function lineButton(clip, i, label) {
  const line = clip.lines[i];
  const button = el("button", { type: "button" }, el("span", { className: "where", textContent: label }), el("span", { textContent: line.text }));
  button.addEventListener("click", () => {
    open(clip.id, Math.max(0, line.at - (line.mode === "hold" ? 1.5 : 1)), true);
    screen.scrollIntoView({ block: "center" });
  });
  return el("li", {}, button);
}

function drawReels() {
  $("reels").replaceChildren(...state.clips.map((clip) => {
    const button = el("button", { type: "button" }, clip.title, el("span", { textContent: `${clip.year}, ${time(clip.duration)}, ${clip.silent ? "silent film" : "with sound"}` }));
    if (clip === state.clip) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => { open(clip.id, 0, true); screen.scrollIntoView({ block: "center" }); });
    return el("li", {}, button);
  }));
}

function drawScript() {
  const { clip } = state;
  $("script-title").textContent = `Everything it says in “${clip.title}”`;
  $("script").replaceChildren(...clip.lines.map((l, i) => lineButton(clip, i, l.phrase ? `${time(l.moment)} “${l.phrase}”` : time(l.moment))));
  const n = clip.skipped.length;
  $("script-note").textContent = n ? `${n === 1 ? "One moment is" : `${n} moments are`} left unanswered, because the frames did not support any line it wrote.` : "Choose a line to hear it in place.";
}

$("play").addEventListener("click", () => {
  if (state.speaking >= 0) { stop(); video.pause(); }
  else if (video.paused) {
    if (!what.hidden) return what.click();
    if (video.ended) seek(0);
    video.play().catch(() => {});
  } else video.pause();
});
what.addEventListener("click", () => {
  const i = state.gate;
  what.hidden = true;
  $("guess").hidden = true;
  state.gate = -1;
  state.asked = true;
  $("play").focus();
  say(i, true);
});
/** One guess per browser, taken before the answer. The count shows after it was spoken, so it does not talk over it. */
function drawGuess({ ask, choices }) {
  $("guess-ask").textContent = ask;
  $("choices").replaceChildren(...choices.map((text, choice) => {
    const button = el("button", { type: "button", textContent: text });
    button.addEventListener("click", async () => {
      localStorage.setItem("guessed", String(choice));
      const counted = api("api/guess", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choice }) }).catch(() => undefined);
      const answered = new Promise((done) => voice.addEventListener("ended", done, { once: true }));
      what.click();
      const [count] = await Promise.all([counted, answered]);
      if (count) $("guessed").textContent = `You picked “${text.toLowerCase().replace("i can", "I can")}”. Got it from the sound alone so far: ${count.right} of ${count.all}.`;
    });
    return button;
  }));
}
$("picture").addEventListener("click", () => {
  const covered = screen.toggleAttribute("data-covered");
  $("picture").setAttribute("aria-pressed", String(!covered));
  $("picture").textContent = covered ? "Show the picture" : "Cover the picture";
});
$("answers").addEventListener("click", () => {
  state.answers = !state.answers;
  if (!state.answers && state.speaking >= 0) { const held = video.paused; stop(); if (held) video.play().catch(() => {}); }
  $("answers").setAttribute("aria-pressed", String(state.answers));
  $("answers").textContent = state.answers ? "Answers on" : "Answers off";
});
for (const event of ["play", "pause", "ended"]) video.addEventListener(event, playLabel);

/** On a slow line, silence would sound like a broken page. */
let slow;
const loaded = () => { clearTimeout(slow); $("loading").textContent = ""; };
video.addEventListener("waiting", () => { clearTimeout(slow); slow = setTimeout(() => { $("loading").textContent = "Loading the film."; }, 900); });
for (const event of ["playing", "pause", "canplay"]) video.addEventListener(event, loaded);

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "No answer. Try again in a minute.");
  return data;
}

/** The copy without a server knows one name, spoken in advance. */
async function prepared() {
  const ready = await (await fetch("name.json")).json();
  if ($("name-input").value.trim().toLowerCase() !== ready.name.toLowerCase()) throw new Error(`This is the backup copy, and it can only say ${ready.name}. Type that name to hear it.`);
  return ready;
}

$("name-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const relative = state.relatives[0];
  const status = $("name-status");
  status.textContent = "Saying it in every video.";
  try {
    const { name, videos } = state.still ? await prepared() : await api("api/name", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ who: relative.id, name: $("name-input").value }) });
    stop();
    video.pause();
    const rows = [];
    for (const change of videos) {
      const clip = state.clips.find((c) => c.id === change.clip);
      clip.lines = clip.lines.map((l, i) => ({ ...l, ...change.lines[i], audio: state.still ? change.lines[i].audio.slice(1) : change.lines[i].audio }));
      rows.push(...change.changed.map((i) => lineButton(clip, i, `${clip.title}, ${clip.year}`)));
    }
    drawScript();
    $("changed").replaceChildren(...rows);
    status.textContent = `${name} is now in ${rows.length} lines across ${videos.length} videos. Choose one to hear it.`;
  } catch (error) { status.textContent = error.message; }
});

$("find-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = $("find-status");
  status.textContent = "Looking.";
  try {
    const { found } = await api(`api/ask?q=${encodeURIComponent($("find-input").value)}`);
    const rows = found.flatMap((f) => {
      const clip = state.clips.find((c) => c.id === f.clip);
      const i = clip ? clip.lines.findIndex((l) => Math.abs(l.moment - f.at) < 0.05) : -1;
      return i < 0 ? [] : [lineButton(clip, i, `${clip.title}, ${clip.year}`)];
    });
    $("found").replaceChildren(...rows);
    status.textContent = rows.length ? `${rows.length} moments, closest first.` : "Nothing like that in these videos. Try other words.";
  } catch (error) { status.textContent = error.message; }
});

api("api/log").then(({ notes }) => {
  if (!notes.length) return;
  const when = new Intl.DateTimeFormat("en", { weekday: "short", hour: "numeric", minute: "2-digit" });
  $("notes").replaceChildren(...notes.map((n) => el("li", {}, el("time", { dateTime: n.at, textContent: when.format(new Date(n.at)) }), el("span", { textContent: n.text }))));
  $("log").hidden = false;
}).catch(() => {});

const saved = localStorage.getItem("colours");
for (const radio of document.querySelectorAll('input[name="colours"]')) {
  if (radio.value === saved) { radio.checked = true; document.documentElement.dataset.colours = saved; }
  radio.addEventListener("change", () => { document.documentElement.dataset.colours = radio.value; localStorage.setItem("colours", radio.value); });
}

try {
  Object.assign(state, await api("api/clips").catch(async () => ({ ...(await (await fetch("clips.json")).json()), still: true })));
  if (state.still) {
    $("find").hidden = true;
    for (const clip of state.clips) { clip.video = clip.video.slice(1); for (const line of clip.lines) line.audio = line.audio.slice(1); }
  }
  if (state.guess) drawGuess(state.guess);
  const relative = state.relatives[0];
  if (relative) { $("name").hidden = false; $("name-title").textContent = `Who is ${relative.hint}?`; }
  open(state.clips[0].id);
  tick();
} catch (error) { show("The videos did not load. Reload the page to try again."); console.error(error); }

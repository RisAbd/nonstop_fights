// Кнопки «!драка / !го / !босс» для чата nons_t0p (16.12.2026, по просьбе хозяина).
// Команда уходит в чат ТОЛЬКО по клику: текст вставляется в поле ввода Twitch и жмётся «Отправить».
// Состояние — по ответам бота nons_t0p в чате; таймеры хранятся в localStorage (переживают F5).
// Вид — как плашки на его стриме: тёмная плашка со светлой рамкой, справа команда цветным значком.
(() => {
  const CH = "nons_t0p";
  const ME = ((document.cookie.match(/(?:^|;\s*)login=([^;]+)/) || [])[1] || "").toLowerCase();   // ник вошедшего в Twitch (cookie login)
  const KEY = "nonsButtons:" + ME;
  const FIGHT_CD = 15 * 60e3, BOSS_REST = 45 * 60e3, GATHER = 60e3, DUEL = 60e3;
  const st = Object.assign({ fightCd: 0, bossRest: 0, bossGather: 0, bossJoined: 0, duelUntil: 0, duelFrom: "", seen: {}, table: null },
    JSON.parse(localStorage.getItem(KEY) || "{}"));
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));
  const now = () => Date.now();
  const onChannel = () => new RegExp(`^/(popout/)?${CH}(/|$)`, "i").test(location.pathname);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const me = ME ? esc(ME) : "(?!x)x";   // не вошёл в Twitch — личные ответы бота не разбираем

  // ---------- разбор строк чата (t — время строки: живые = сейчас, история — по метке времени, если она видна) ----------
  function onLine(user, text, t) {
    user = (user || "").toLowerCase();
    let m;
    if (user === CH) {
      // «кд ещё N мин» — бот округляет вверх, так что это верхняя граница; точное время (от своей !драка) не трогаем,
      // если оно в эту минуту попадает, иначе верим боту
      if ((m = text.match(new RegExp(`@?${me}\\b.*кд на !драка ещё (\\d+) мин`, "i")))) { const hi = t + (+m[1]) * 60e3; if (!(st.fightCd > hi - 60e3 && st.fightCd <= hi)) st.fightCd = hi; }
      else if (new RegExp(`${me} готов выскочить`, "i").test(text)) st.fightCd = Math.max(st.fightCd, t + FIGHT_CD);
      else if (new RegExp(`@${me}\\b.*соперника не нашлось.*откат не списан`, "i").test(text)) st.fightCd = 0;
      if ((m = text.match(new RegExp(`@${me}, (\\S+) предлагает выскочить по разам`, "i")))) { st.duelUntil = t + DUEL; st.duelFrom = m[1]; }
      if (new RegExp(`${me}.*(вызов сгорел|не вышел)|@${me}.*тебе никто не кидал`, "i").test(text)) st.duelUntil = 0;
      if ((m = text.match(/Сбор на стримера!.*пишите !босс в течение (\d+)\s*с/i))) {
        st.bossGather = t + (+m[1]) * 1000; st.bossRest = 0;
        st.bossJoined = new RegExp(`@${me} зовёт`, "i").test(text) ? t : 0;   // позвал сам — уже в толпе
      } else if (/Стример снова на районе!/i.test(text)) { st.bossGather = 0; st.bossRest = 0; st.bossJoined = 0; }   // отдых кончился, сбора ещё нет
      if ((m = text.match(/стример отдыхает ещё (\d+) мин/i))) {   // тоже округлено вверх
        const hi = t + (+m[1]) * 60e3; if (!(st.bossRest > hi - 60e3 && st.bossRest <= hi)) st.bossRest = hi; st.bossGather = 0;
      }
      if (/Толпа из \d+ чел\. идёт на стримера/i.test(text)) {   // бой ~10 с, потом отдых ~45 мин (уточнит «отдыхает ещё N мин»)
        st.bossGather = 0; st.bossRest = t + BOSS_REST;   // по чату ровно 45:00 от «Толпа…» до «снова на районе»
        if (new RegExp(`\\b${me}\\b`, "i").test(text)) st.bossJoined = t;
      }
      if (/стримера уже вызвали/i.test(text) && new RegExp(`@${me}`, "i").test(text)) st.bossJoined = t;
      if ((m = text.match(/Топ сезона\s*(\d+)\s*:\s*(.+)$/i))) {   // ответ на !таблица
        const rows = [...m[2].matchAll(/(\d+)\.\s*(\S+)\s+(\d+)/g)].map((r) => [+r[1], r[2], +r[3]]);
        if (rows.length) st.table = { t, season: +m[1], rows };
      }
    } else if (user === ME) {
      // бот часто молчит, когда драка состоялась сразу (соперник уже ждал) — считаем её от своей команды;
      // не вышло — бот ответит «кд ещё N мин» или «соперника не нашлось», и таймер поправится
      if (/^!драка(?=\s|$)/i.test(text) && !(st.fightCd > t)) st.fightCd = t + FIGHT_CD;
      if (/^!го(?=\s|$)/i.test(text)) st.duelUntil = 0;   // (?=\s|$), а не \b: \b в JS после кириллицы не срабатывает
      if (/^!босс(?=\s|$)/i.test(text) && st.bossGather > t) st.bossJoined = t;
    }
  }

  // время строки из видимой метки (настройка Twitch «Показывать время»), иначе null
  function lineTime(line) {
    const ts = line.querySelector("[data-a-target='chat-timestamp'], .chat-line__timestamp");
    const m = ts && ts.textContent.match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const d = new Date(); let h = +m[1]; const mi = +m[2];
    const cand = [h, (h + 12) % 24].map((hh) => { const x = new Date(d); x.setHours(hh, mi, 0, 0); if (x > d) x.setDate(x.getDate() - 1); return x.getTime(); });
    return Math.max(...cand);   // 12-часовой формат: берём ближайшее прошедшее
  }

  function readLine(line, live) {
    const u = line.querySelector("[data-a-user]")?.getAttribute("data-a-user")
      || line.querySelector(".chat-author__display-name")?.textContent || "";
    const body = line.querySelector("[data-a-target='chat-line-message-body'], .message") || line;
    const text = (body.innerText || body.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return;
    const key = (u + "|" + text).slice(0, 200);
    if (live) { onLine(u, text, now()); }
    else { const t = lineTime(line); if (t && !st.seen[key]) { st.seen[key] = 1; onLine(u, text, t); } }
  }
  const LINE = ".chat-line__message, [data-a-target='chat-line-message']";
  function parseNode(n) {
    if (!(n instanceof HTMLElement)) return;
    const line = n.matches(LINE) ? n : n.querySelector(LINE);
    if (line) { readLine(line, true); save(); }
  }
  let historyDone = false; const t0 = Date.now();
  function readHistory() {   // при загрузке: восстановить таймеры по уже показанному чату (если видны метки времени)
    const lines = document.querySelectorAll(LINE);
    if (!lines.length && Date.now() - t0 < 6000) return;   // чат ещё грузится — подождать до 6 с
    historyDone = true;
    lines.forEach((l) => readLine(l, false));
    const keys = Object.keys(st.seen); if (keys.length > 300) st.seen = Object.fromEntries(keys.slice(-300).map((k) => [k, 1]));
    save();
  }
  new MutationObserver((ms) => { if (!onChannel() || !historyDone) return; for (const m of ms) for (const n of m.addedNodes) parseNode(n); })
    .observe(document.documentElement, { childList: true, subtree: true });

  // ---------- отправка по клику ----------
  // 17.12: раньше кнопка «Отправить» жалась через 80 мс — Twitch ещё не успевал принять текст, и команда оставалась в поле.
  // Теперь: ждём, пока текст появится в поле и кнопка станет активной (до 1,5 с), жмём; не ушло — Enter.
  const clean = (el) => (el.innerText || el.value || "").replace(/[\u200b\ufeff]/g, "").trim();
  function pressEnter(input) {
    input.focus();
    for (const type of ["keydown", "keypress", "keyup"])
      input.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  }
  function send(cmd) {
    const input = document.querySelector("[data-a-target='chat-input']");
    if (!input) return flash("нет поля чата");
    const before = clean(input);
    if (before && before !== cmd) return flash("в поле ввода уже есть текст — очисти его");
    input.focus();
    if (!before) {   // если команда уже стоит в поле (прошлый клик не отправился) — просто отправить её
      if (input.isContentEditable) document.execCommand("insertText", false, cmd);   // вчера так работало; beforeinput Slate глотает без вставки
      else { input.value = cmd; input.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    let tries = 0;
    const tryClick = () => {
      const btn = document.querySelector("[data-a-target='chat-send-button']");
      const ready = clean(input) === cmd && btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true";
      if (ready) { btn.click(); setTimeout(() => { if (clean(input) === cmd) pressEnter(input); }, 600); return; }
      if (++tries < 15) setTimeout(tryClick, 100);
      else if (clean(input) === cmd) pressEnter(input);
    };
    setTimeout(tryClick, 60);
  }

  // ---------- вид: плашки как на стриме ----------
  const css = `
  #nons-buttons{display:flex;gap:5px;padding:5px 10px 7px;background:transparent}
  #nons-buttons .nb{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:3px;height:24px;padding:0 2px 0 7px;
    border-radius:8px;border:2px solid #c4b8ab;background:#3a2a1b;color:#fbf3e8;
    font:900 11.5px/1 "Inter","Roobert",sans-serif;letter-spacing:-.2px;font-variant-numeric:tabular-nums;cursor:pointer;user-select:none;
    box-shadow:0 1px 3px rgba(0,0,0,.35)}
  #nons-buttons .nb:hover{filter:brightness(1.12)}
  #nons-buttons .nb .lbl{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:1.35;padding:1px 0}
  #nons-buttons .nb .cmd{flex:none;line-height:1.2;padding:3px 5px;border-radius:5px;font-weight:900;color:#2a1d05;background:#f3c052}
  #nons-buttons .nb.go{background:#1e3b63;border-color:#b6c3d4}
  #nons-buttons .nb.off{cursor:default}
  #nons-buttons .nb.hot{animation:nbpulse 1s ease-in-out infinite}
  #nons-buttons .nb.gather{animation:nbgather 1.6s ease-in-out infinite}
  @keyframes nbgather{50%{border-color:#f3c052;background:#4d3721;box-shadow:0 0 8px 1px rgba(243,192,82,.55)}}
  @keyframes nbpulse{50%{box-shadow:0 0 10px 2px rgba(243,192,82,.85)}}
  #nons-buttons .note{display:none}
  #nons-buttons .tbl{position:relative;flex:none;align-self:center;width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;
    font-size:13px;cursor:pointer;opacity:.45;user-select:none}
  #nons-buttons .tbl:hover{opacity:1}
  #nons-buttons .tbl .pop{display:none;position:absolute;right:0;top:28px;z-index:9999;min-width:220px;padding:8px 10px;border-radius:10px;
    border:2px solid #c4b8ab;background:#3a2a1b;color:#fbf3e8;font:600 12px/1.5 "Inter","Roobert",sans-serif;font-variant-numeric:tabular-nums;
    box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:default;text-align:left}
  #nons-buttons .tbl:hover .pop{display:block}
  #nons-buttons .tbl .pop .hd{font-weight:900;color:#f3c052;margin-bottom:4px;white-space:nowrap}
  #nons-buttons .tbl .pop .row{display:flex;gap:8px;white-space:nowrap}
  #nons-buttons .tbl .pop .row .n{width:18px;opacity:.7;text-align:right}
  #nons-buttons .tbl .pop .row .nm{flex:1}
  #nons-buttons .tbl .pop .row.me{color:#f3c052;font-weight:900}
  #nons-buttons .tbl .pop .ft{margin-top:4px;opacity:.6;font-size:11px;white-space:nowrap}
  #nons-buttons.top{justify-content:flex-end;gap:8px;padding:8px 0 0}
  #nons-buttons.top .nb{flex:0 0 156px;height:34px;padding:0 4px 0 12px;gap:8px;border-width:2.5px;border-radius:12px;font-size:14px;letter-spacing:0}
  #nons-buttons.top .nb .cmd{padding:4px 9px;border-radius:7px}
  #nons-buttons.abs{position:absolute;right:0;top:calc(100% + 4px);z-index:10;padding:0}
  #nons-buttons.top .nb.go{flex:0 1 auto;max-width:240px}   /* «го» — по ширине ника */`;
  let panel, note, noteT = 0;
  const B = {};
  function flash(s) { if (note) { note.textContent = s; noteT = now() + 3500; } }
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function mk(id, cls, cmd) {
    const b = document.createElement("div");
    b.className = "nb " + cls;
    b.innerHTML = `<span class="lbl"></span><span class="cmd">${cmd}</span>`;
    b.addEventListener("click", () => { if (!b.classList.contains("off")) send(cmd); });
    B[id] = b; return b;
  }
  function build() {
    if (!document.getElementById("nons-buttons-css")) { const s = document.createElement("style"); s.id = "nons-buttons-css"; s.textContent = css; document.head.append(s); }
    panel = document.createElement("div"); panel.id = "nons-buttons";
    note = document.createElement("div"); note.className = "note";
    const tbl = document.createElement("div");
    tbl.className = "tbl"; tbl.textContent = "📊";
    tbl.innerHTML = '📊<div class="pop"></div>';
    tbl.addEventListener("click", (e) => { if (!e.target.closest(".pop")) send("!таблица"); });
    tbl.addEventListener("mouseenter", renderTable);
    panel.append(tbl, mk("go", "go", "!го"), mk("fight", "fight", "!драка"), mk("boss", "boss", "!босс"), note);   // «го» слева: появляется/прячется, не сдвигая остальные
  }
  function renderTable() {   // последняя таблица, которую бот показывал в чате
    const pop = panel && panel.querySelector(".tbl .pop"); if (!pop) return;
    const T = st.table;
    if (!T) { pop.innerHTML = '<div class="hd">Таблица</div><div class="ft">Ещё не видел в чате. Клик — спросить у бота (!таблица)</div>'; return; }
    const ago = Math.round((now() - T.t) / 60000);
    const h = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    pop.innerHTML = `<div class="hd">Топ сезона ${T.season}</div>` +
      T.rows.map(([n, nm, sc]) => `<div class="row${nm.toLowerCase() === ME ? " me" : ""}"><span class="n">${n}.</span><span class="nm">${h(nm)}</span><span>${sc}</span></div>`).join("") +
      `<div class="ft">${ago < 1 ? "только что" : ago + " мин назад"} · клик — обновить</div>`;
  }
  function place() {
    if (!onChannel()) { document.getElementById("nons-buttons")?.remove(); return; }
    if (!panel) build();
    // 16.12, хозяин: на странице канала — под кнопками Subscribe/Gift/Bits (справа, в линию); во всплывающем чате — под кнопками чата
    const hdr = document.querySelector("[data-target='channel-header-right']");
    const host = hdr && (hdr.closest(".metadata-layout__support") || hdr);
    if (host) {
      panel.classList.add("top");
      if (!panel.classList.contains("abs") && panel.previousElementSibling !== host) host.after(panel);
      if (panel.classList.contains("abs")) { if (panel.parentElement !== host) host.append(panel); return; }
      // офлайн-раскладка Twitch ставит соседа в строку, а не под кнопки — тогда вешаем панель под кнопками поверх
      const hb = host.getBoundingClientRect(), pb = panel.getBoundingClientRect();
      if (!panel.classList.contains("abs") && pb.top < hb.bottom - 2) { host.style.position = "relative"; panel.classList.add("abs"); host.append(panel); }
      return;
    }
    const sendBtn = document.querySelector("[data-a-target='chat-send-button']");
    const row = sendBtn && (sendBtn.closest(".chat-input__buttons-container") || sendBtn.parentElement?.parentElement);
    if (!row) return;
    panel.classList.remove("top");
    if (panel.previousElementSibling !== row) row.after(panel);
  }
  function paint(id, { off, hot, gather, label, title, hide }) {
    const b = B[id]; if (!b) return;
    b.style.display = hide ? "none" : "";
    b.classList.toggle("off", !!off); b.classList.toggle("hot", !!hot); b.classList.toggle("gather", !!gather);
    b.querySelector(".lbl").textContent = label; b.title = title || "";
  }
  function tick() {
    if (!historyDone && onChannel()) readHistory();
    place();
    if (!panel || !panel.isConnected) return;
    const t = now();
    paint("fight", st.fightCd > t ? { off: true, label: mmss(st.fightCd - t), title: "перезарядка драки (по ответу бота)" } : { label: "Готова" });
    paint("go", st.duelUntil > t ? { hot: true, label: `@${st.duelFrom}`, title: `тебя вызвали на дуэль — ${mmss(st.duelUntil - t)}` } : { hide: true, label: "" });
    if (st.bossGather > t && !st.bossJoined) paint("boss", { gather: true, label: mmss(st.bossGather - t), title: "идёт сбор на босса — жми, чтобы присоединиться" });
    else if (st.bossGather > t) paint("boss", { off: true, label: "В толпе" });
    else if (st.bossRest > t) paint("boss", { off: true, label: mmss(st.bossRest - t), title: "до появления стримера" });
    else paint("boss", { label: "Готов" });
    if (note && noteT && t > noteT) { note.textContent = ""; noteT = 0; }
  }
  setInterval(tick, 1000);
})();

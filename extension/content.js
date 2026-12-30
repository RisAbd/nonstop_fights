// Кнопки «!драка / !го / !босс» для чата nons_t0p (16.12.2026, по просьбе хозяина).
// Команда уходит в чат ТОЛЬКО по клику: текст вставляется в поле ввода Twitch и жмётся «Отправить».
// Состояние — по ответам бота nons_t0p в чате; таймеры хранятся в localStorage (переживают F5).
// Вид — как плашки на его стриме: тёмная плашка со светлой рамкой, справа команда цветным значком.
(() => {
  // 26.12: при переустановке дополнения старый скрипт в открытой вкладке продолжает жить и держит свой ряд кнопок —
  // у каждого запуска своё «поколение»; старые видят чужое поколение и сами гасятся, а их ряд прячется стилем.
  const GEN = Math.random().toString(36).slice(2);
  document.documentElement.dataset.nbGen = GEN;
  const alive = () => document.documentElement.dataset.nbGen === GEN;
  const CH = "nons_t0p";
  const ME = ((document.cookie.match(/(?:^|;\s*)login=([^;]+)/) || [])[1] || "").toLowerCase();   // ник вошедшего в Twitch (cookie login)
  const KEY = "nonsButtons:" + ME;
  const FIGHT_CD = 15 * 60e3, BOSS_REST = 45 * 60e3, GATHER = 60e3, DUEL = 60e3;
  const DUEL_CD = 30 * 60e3;   // откат дуэли у обоих после боя — по логам чата ~30 мин (бот «у X кд на дуэль ещё N мин» уточняет)
  const BOTS = /^(nons_t0p|streamelements|nightbot|moobot|wizebot|fossabot|soundalerts|sery_bot|botrixoficial|.*bot)$/i;
  const st = Object.assign({ fightCd: 0, bossRest: 0, bossGather: 0, bossJoined: 0, duelUntil: 0, duelFrom: "", seen: {}, table: null,
                             users: {}, ucd: {}, myDuelCd: 0, offers: {},
                             auto: { fight: { on: false, min: 0 }, boss: { on: false }, duel: { on: false } }, lastFightAt: 0, bossAvailAt: 0, bossGatherAt: 0,
                             bossAutoDone: 0, lastBotAt: 0, descFightMin: 0, crowd: [], fought: {} },
    JSON.parse(localStorage.getItem(KEY) || "{}"));
  // 26.12: настройки автоматики — в своём ключе. Раньше лежали в общем состоянии, и вторая вкладка nons
  // при сохранении затирала их своим старым; теперь пишутся только при изменении и подхватываются всеми вкладками
  const AKEY = "nonsButtonsAuto:" + ME;
  const loadAuto = () => { try { const a = JSON.parse(localStorage.getItem(AKEY) || "null"); if (a && a.fight && a.boss) st.auto = Object.assign({ duel: { on: false } }, a); } catch (e) {} };
  const saveAuto = () => localStorage.setItem(AKEY, JSON.stringify(st.auto));
  if (localStorage.getItem(AKEY)) loadAuto(); else saveAuto();
  window.addEventListener("storage", (e) => { if (e.key === AKEY) loadAuto(); });
  const save = () => {
    const t = Date.now();
    for (const [k, v] of Object.entries(st.users)) if (t - v.t > 4 * 3600e3) delete st.users[k];   // кто не писал 4 ч — забыть
    for (const [k, v] of Object.entries(st.ucd)) if (v < t) delete st.ucd[k];
    for (const [k, v] of Object.entries(st.offers)) if (t - v.t > 120e3) delete st.offers[k];
    for (const [k, v] of Object.entries(st.fought || {})) if (t - v > 12 * 3600e3) delete st.fought[k];
    const { auto, ...rest } = st; localStorage.setItem(KEY, JSON.stringify(rest));
  };
  const now = () => Date.now();
  // 26.12, хозяин: кнопки — только на странице канала, где идёт стрим (не в отдельном окне чата и не на /videos, /about…)
  const onChannel = () => new RegExp(`^/${CH}/?$`, "i").test(location.pathname);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const me = ME ? esc(ME) : "(?!x)x";   // не вошёл в Twitch — личные ответы бота не разбираем

  // ---------- разбор строк чата (t — время строки: живые = сейчас, история — по метке времени, если она видна) ----------
  function duelDone(a, b, t) {   // дуэль состоялась — у обоих откат
    for (const x of [a, b]) if (x) { st.ucd[x] = Math.max(st.ucd[x] || 0, t + DUEL_CD); if (x === ME) st.myDuelCd = Math.max(st.myDuelCd, t + DUEL_CD); fought(x, t); }
  }
  let waitFight = null;   // кто сейчас ждёт соперника по !драка
  // 26.12: кто дрался после того, как бот показал таблицу, — значит, рейтинг уже другой
  function fought(x, t) { if (x) st.fought[x.toLowerCase()] = Math.max(st.fought[x.toLowerCase()] || 0, t); }
  // approx — строка из истории чата: время по метке «23:25», с точностью до минуты
  function onLine(user, text, t, disp, approx) {
    user = (user || "").toLowerCase();
    let m;
    if (user && user !== ME && !BOTS.test(user)) st.users[user] = { n: disp || (st.users[user] || {}).n || user, t: Math.max(t, (st.users[user] || {}).t || 0) };
    if (user && user !== CH && /^!босс(?=\s|$)/i.test(text) && st.bossGather > t && !st.crowd.includes(user)) st.crowd.push(user);   // в толпе на сборе
    // !драка, пока кто-то ждёт соперника, — бой с ним (бот при этом молчит); иначе бот сам скажет «готов выскочить» или «кд»
    if (user && user !== CH && /^!драка(?=\s|$)/i.test(text) && waitFight && waitFight.who !== user && t - waitFight.t < 200e3) { fought(user, t); waitFight = null; }
    if (user === CH) {
      st.lastBotAt = Math.max(st.lastBotAt, t);
      // 26.12: стримера уложили до конца эфира — бот пишет это только в ответ на !босс; кнопку гасим до следующего эфира
      if (/стример в больнице до конца эфира/i.test(text)) st.bossDead = t;
      if (/Сбор на стримера!|Стример снова на районе!/i.test(text)) st.bossDead = 0;
      if ((m = text.match(/^@?(\w+):? готов выскочить с любым/i))) { fought(m[1], t); waitFight = { who: m[1].toLowerCase(), t }; }
      if ((m = text.match(/^@?(\w+):? не дождался соперника.*выходит @?(\w+)/i))) { fought(m[1], t); fought(m[2], t); waitFight = null; }
      if ((m = text.match(/^@?(\w+):?,? 3 поражения подряд/i))) fought(m[1], t);
      if (/Стример снова на районе!/i.test(text)) st.bossAvailAt = t;
      // 26.12: этот сбор уже известен по живой строке (точно до секунды) — строка истории с временем до минуты его не трогает,
      // иначе после F5/обновления дополнения посреди сбора он «кончался» раньше времени
      const sameGather = approx && /Сбор на стримера!/i.test(text) && st.bossGatherAt && Math.abs(st.bossGatherAt - t) < 60e3;
      if (!sameGather && (m = text.match(/Сбор на стримера!\s*@?(\w+)/i))) { st.bossGatherAt = t; st.crowd = [m[1].toLowerCase()]; }   // позвавший — первый в толпе
      // дуэли (для кнопки «Дуэль»): кто кого вызвал, кто принял, у кого откат
      if ((m = text.match(/@(\w+):?, (\w+):? предлагает выскочить по разам/i))) st.offers[m[1].toLowerCase()] = { from: m[2].toLowerCase(), t };
      if ((m = text.match(/(\w+):? принял другую дуэль/i))) duelDone(m[1].toLowerCase(), null, t);
      if ((m = text.match(/у @?(\w+) кд на дуэль ещё (\d+) мин/i))) { const x = m[1].toLowerCase(), hi = t + (+m[2]) * 60e3; if (!(st.ucd[x] > hi - 60e3 && st.ucd[x] <= hi)) st.ucd[x] = hi; }
      if ((m = text.match(new RegExp(`@${me}\\b.*кд на !дуэль ещё (\\d+) мин`, "i")))) { const hi = t + (+m[1]) * 60e3; if (!(st.myDuelCd > hi - 60e3 && st.myDuelCd <= hi)) st.myDuelCd = hi; }
      // «кд ещё N мин» — бот округляет вверх, так что это верхняя граница; точное время (от своей !драка) не трогаем,
      // если оно в эту минуту попадает, иначе верим боту
      if ((m = text.match(new RegExp(`@?${me}\\b.*кд на !драка ещё (\\d+) мин`, "i")))) { const hi = t + (+m[1]) * 60e3; if (!(st.fightCd > hi - 60e3 && st.fightCd <= hi)) st.fightCd = hi;
        if (st.lastFightAt && t - st.lastFightAt < 60e3 && st.prevFightAt != null) { st.lastFightAt = st.prevFightAt; st.prevFightAt = null; } }   // 26.12: на откате — боя не было
      else if (new RegExp(`${me} готов выскочить`, "i").test(text)) st.fightCd = Math.max(st.fightCd, t + FIGHT_CD);
      else if (new RegExp(`@${me}\\b.*соперника не нашлось.*откат не списан`, "i").test(text)) st.fightCd = 0;
      if ((m = text.match(new RegExp(`@${me}, (\\S+) предлагает выскочить по разам`, "i"))) && !(approx && st.duelFrom === m[1] && Math.abs(st.duelUntil - DUEL - t) < 60e3)) { st.duelUntil = t + DUEL; st.duelFrom = m[1]; }
      if (new RegExp(`${me}.*(вызов сгорел|не вышел)|@${me}.*тебе никто не кидал`, "i").test(text)) st.duelUntil = 0;
      if (!sameGather && (m = text.match(/Сбор на стримера!.*пишите !босс в течение (\d+)\s*с/i))) {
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
    }
    if (user !== CH && /^!го(?=\s|$)/i.test(text)) {   // принял вызов — бой
      const o = st.offers[user]; if (o && t - o.t < 70e3) { duelDone(user, o.from, t); delete st.offers[user]; }
    }
    if (user === ME) {
      // бот часто молчит, когда драка состоялась сразу (соперник уже ждал) — считаем её от своей команды;
      // не вышло — бот ответит «кд ещё N мин» или «соперника не нашлось», и таймер поправится
      if (/^!драка(?=\s|$)/i.test(text) && !(st.fightCd > t)) st.fightCd = t + FIGHT_CD;
      if (/^!драка(?=\s|$)/i.test(text) && t > st.lastFightAt) { if (t - st.lastFightAt > 15e3) st.prevFightAt = st.lastFightAt; st.lastFightAt = t; }   // <15 с — это эхо автодраки   // и ручная, и автодрака — отсюда считается следующая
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
    const tsEl = line.querySelector("[data-a-target='chat-timestamp'], .chat-line__timestamp");
    const key = (u + "|" + text).slice(0, 200) + "|" + (tsEl ? tsEl.textContent.trim() : "");
    const disp = (line.querySelector(".chat-author__display-name")?.textContent || "").trim();
    if (live) { if (tsEl) st.seen[key] = 1; onLine(u, text, now(), disp); }
    else { const t = lineTime(line); if (t && !st.seen[key]) { st.seen[key] = 1; onLine(u, text, t, disp, true); }
      // уже разобранную строку повторно не разбираем, но «в больнице» — состояние на весь эфир, без привязки ко времени:
      // берём и из неё (иначе после обновления дополнения кнопка «забывала» больницу)
      else if (t && u.toLowerCase() === CH && /стример в больнице до конца эфира/i.test(text) && !st.bossDead && !(st.bossGatherAt > t)) st.bossDead = t; }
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
  new MutationObserver((ms) => { if (!alive() || !onChannel() || !historyDone) return; for (const m of ms) for (const n of m.addedNodes) parseNode(n); })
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
  // 26.12: черновик в поле чата. Поле Twitch — редактор Slate: команды браузера (delete, selectAll) его не очищают,
  // а сам редактор — да. Он живёт в коде страницы, поэтому туда ставится маленький мост: событие nb-draft →
  // «take» (забрать текст и очистить поле) или «put:текст» (дописать в конец), ответ — в data-атрибутах поля.
  (() => {
    if (document.getElementById("nons-draft-bridge")) return;
    const sc = document.createElement("script"); sc.id = "nons-draft-bridge";
    sc.textContent = `(() => { if (window.__nbDraft) return; window.__nbDraft = 1;
      const ed = (i) => { const k = Object.keys(i).find((k) => k.startsWith("__reactFiber")); let f = i[k];
        for (let d = 0; f && d < 60; d++, f = f.return) { const pr = f.memoizedProps || {};
          for (const v of Object.values(pr)) if (v && typeof v === "object" && typeof v.insertText === "function" && typeof v.apply === "function" && Array.isArray(v.children)) return v; }
        return null; };
      document.addEventListener("nb-draft", (e) => { const i = document.querySelector("[data-a-target='chat-input']"); if (!i) return;
        const E = ed(i); if (!E) { i.dataset.nbRes = "no"; return; }
        try { const all = { anchor: E.start([]), focus: E.end([]) };
          if (e.detail === "take") { i.dataset.nbDraft = E.string([]); E.delete({ at: all }); }
          else if (String(e.detail).startsWith("put:")) { E.select(E.end([])); E.insertText(String(e.detail).slice(4)); }
          i.dataset.nbRes = "ok"; } catch (x) { i.dataset.nbRes = "err"; } });
    })();`;
    (document.head || document.documentElement).append(sc);
  })();
  const draftOp = (input, op) => { delete input.dataset.nbRes; document.dispatchEvent(new CustomEvent("nb-draft", { detail: op })); return input.dataset.nbRes === "ok"; };
  // печатает ли хозяин сейчас: поле в фокусе и клавиши нажимались последние 10 с
  let typedAt = 0;
  document.addEventListener("keydown", (e) => { if (e.target.closest?.("[data-a-target='chat-input']")) typedAt = Date.now(); }, true);
  const typing = (input) => (document.activeElement === input || input.contains(document.activeElement)) && Date.now() - typedAt < 10e3;

  // ---------- отправка напрямую в чат Twitch (IRC по WebSocket), мимо поля ввода ----------
  // 26.12, хозяин: «нельзя ли напрямую, чтобы вообще с текстовым полем не работать». Своё соединение с чатом от его
  // имени (сессия Twitch из cookie auth-token, как у веб-клиента) — команда уходит сразу, черновик в поле не трогается.
  // Нет сессии или соединения — запасной путь через поле ввода (ниже).
  const IRC = { ws: null, ready: false, retryAt: 0, failed: 0 };
  const authToken = () => { try { return decodeURIComponent((document.cookie.match(/(?:^|;\s*)auth-token=([^;]+)/) || [])[1] || ""); } catch (e) { return ""; } };
  function ircKeep(t) {   // держать соединение, пока открыта страница канала
    if (IRC.ws || !ME || t < IRC.retryAt) return;
    const tk = authToken(); if (!tk) { IRC.retryAt = t + 60e3; return; }
    let ws; try { ws = new WebSocket("wss://irc-ws.chat.twitch.tv/"); } catch (e) { IRC.retryAt = t + 30e3; return; }
    IRC.ws = ws; IRC.ready = false;
    ws.onopen = () => { ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands"); ws.send("PASS oauth:" + tk); ws.send("NICK " + ME); ws.send("JOIN #" + CH); };
    ws.onmessage = (e) => {
      for (const ln of String(e.data).split("\r\n")) {
        if (ln.startsWith("PING")) ws.send("PONG" + ln.slice(4));
        else if (/ (USERSTATE|ROOMSTATE) #/.test(ln)) { IRC.ready = true; IRC.failed = 0; }
        else if (ME && ln.includes(` :${CH}!`) && ln.includes(" PRIVMSG ")) {   // вызов на дуэль мне — запомнить id сообщения
          const id = (ln.match(/(?:^@|;)id=([^; ]+)/) || [])[1], body = ln.slice(ln.indexOf(" :", ln.indexOf(" PRIVMSG ")) + 2);
          if (id && new RegExp(`@${me}, \\S+ предлагает выскочить по разам`, "i").test(body)) { IRC.offerId = id; IRC.offerAt = Date.now(); }
        }
        else if (/ NOTICE \* :(Login authentication failed|Improperly formatted auth)/i.test(ln)) { IRC.failed = 9; ws.close(); }
      }
    };
    ws.onclose = () => { IRC.ws = null; IRC.ready = false; IRC.failed++; IRC.retryAt = Date.now() + Math.min(300e3, 5e3 * 2 ** Math.min(IRC.failed, 6)); };
  }
  const ircSend = (text, replyTo) => { if (!IRC.ready || !IRC.ws || IRC.ws.readyState !== 1) return false;
    IRC.ws.send(`${replyTo ? `@reply-parent-msg-id=${replyTo} ` : ""}PRIVMSG #${CH} :${text}`); return true; };

  // auto — команду шлёт автоматика. 26.12: автоответ на дуэль не ушёл, пока хозяин набирал своё сообщение. Теперь:
  // в поле остался текст, а хозяин не печатает — текст убирается, команда уходит, текст возвращается.
  // Печатает — его не трогаем; автоматика пробует снова через 2 с. Возвращает true, если команда пошла на отправку.
  function send(cmd, auto) {
    // 26.12: «!го» — ответом (reply) на сообщение бота с вызовом, как это делают руками
    // 31.12, хозяин: «!го» ответом (reply) не срабатывает — шлём обычным сообщением, без reply-parent-msg-id
    if (ircSend(cmd, "")) return true;   // напрямую в чат — поле ввода не нужно
    const input = document.querySelector("[data-a-target='chat-input']");
    if (!input) { if (!auto) flash("Нет поля ввода чата"); return false; }
    let before = clean(input), draft = "";
    if (before && before !== cmd) {
      if (typing(input)) { if (!auto) flash("Ты печатаешь в чате"); return false; }
      // забрать черновик через редактор; поле на экране обновится чуть позже — по DOM сразу не проверять (иначе черновик терялся)
      if (!draftOp(input, "take")) { if (!auto) flash("Поле ввода не пустое"); return false; }
      draft = input.dataset.nbDraft || ""; before = "";
    }
    const restore = () => { if (!draft) return; const d = draft; draft = "";
      let n = 0; const w = () => { if (!clean(input) || ++n > 20) { if (clean(input) === cmd || !clean(input)) { draftOp(input, "take"); draftOp(input, "put:" + d); } } else setTimeout(w, 150); }; w(); };
    input.focus();
    const typed = /@\S+$/.test(cmd) ? cmd + " " : cmd;   // 26.12: «@ник» без пробела держит открытой подсказку ников Twitch — первый клик не отправлялся
    if (!before) {   // если команда уже стоит в поле (прошлый клик не отправился) — просто отправить её
      if (draft && draftOp(input, "put:" + typed)) {}   // черновик забран через редактор — команду туда же, тем же путём
      else if (input.isContentEditable) document.execCommand("insertText", false, typed);   // вчера так работало; beforeinput Slate глотает без вставки
      else { input.value = typed; input.dispatchEvent(new Event("input", { bubbles: true })); }
    }
    let tries = 0;
    const tryClick = () => {
      const btn = document.querySelector("[data-a-target='chat-send-button']");
      const ready = clean(input) === cmd && btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true";
      if (ready) { btn.click(); setTimeout(() => { if (clean(input) === cmd) pressEnter(input); setTimeout(restore, 300); }, 600); return; }
      if (++tries < 15) setTimeout(tryClick, 100);
      else { if (clean(input) === cmd) pressEnter(input); setTimeout(restore, 900); }
    };
    setTimeout(tryClick, 60);
    return true;
  }
  // автоматика: отправить и повторять — через 2 с, если поле занято твоим текстом; через 5 с, если отправили, а своей строки в чате нет
  function autoSend(key, cmd, t) {
    if (t < autoTry[key]) return;
    autoTry[key] = t + (send(cmd, true) ? 5e3 : 2e3);
  }

  // ---------- вид: плашки как на стриме ----------
  const css = `
  #nons-buttons{display:flex;gap:5px;padding:5px 10px 7px;background:transparent}
  #nons-buttons{flex-wrap:wrap;row-gap:6px}
  /* 26.12: текст в кнопке не обрезать и шрифт не уменьшать — кнопка растёт под текст; не влезает ряд — переносится */
  #nons-buttons .nb{flex:1 0 auto;display:flex;align-items:center;justify-content:space-between;gap:3px;height:24px;padding:0 2px 0 7px;
    border-radius:5px;border:2px solid #c4b8ab;background:#3a2a1b;color:#fbf3e8;
    font:800 11.5px/1 "Golos Text","Inter","Roobert",sans-serif;letter-spacing:-.2px;font-variant-numeric:tabular-nums;cursor:pointer;user-select:none;
    box-shadow:0 1px 3px rgba(0,0,0,.35)}
  #nons-buttons .nb:hover{filter:brightness(1.12)}
  #nons-buttons .nb .lbl{flex:none;white-space:nowrap;line-height:1.35;padding:1px 0}
  #nons-buttons .nb .cmd{flex:none;line-height:1.2;padding:3px 5px;border-radius:3px;font-weight:800;color:#2a1d05;background:#f3c052}
  #nons-buttons .nb.go{background:#1e3b63;border-color:#b6c3d4}
  #nons-buttons .nb.off{cursor:default}
  #nons-buttons .nb.dead{filter:grayscale(.85) brightness(.8);justify-content:flex-start}   /* неактивна: тёмная и серая, а не бледная на белом */
  #nons-buttons .nb.dead .cmd{order:-1}   /* «!босс» — первым словом фразы, как на плашках стрима */
  #nons-buttons .nb.hot{animation:nbpulse 1s ease-in-out infinite}
  #nons-buttons .nb.auto.hot{animation:nbspin 2.2s linear infinite,nbpulse 1s ease-in-out infinite}
  /* сбор на босса — как плашка сбора на стриме: винный фон, «• 7 чел. • 0:15» золотом, полоска времени; пока не вписался — пульсирует */
  #nons-buttons .nb.gather{--bg:#5c1d25;background:var(--bg);border-color:#d9c8c5;justify-content:flex-start}
  #nons-buttons .nb.call{animation:nbgather 1.6s ease-in-out infinite}
  /* 27.12: уже в толпе — зелёная, со ✓, не мигает и не нажимается (от «Сбор» отличается сразу) */
  #nons-buttons .nb.gather.joined{--bg:#1f4a2a;border-color:#9fd38a}
  #nons-buttons .nb.gather.joined .lbl{color:#c9f2b8}
  #nons-buttons .nb.gather.joined .cmd{background:#9fd38a;color:#173a20}
  @keyframes nbgather{50%{filter:brightness(1.18)}}
  #nons-buttons .nb .ext{flex:none;color:#f3c052;white-space:nowrap}
  #nons-buttons .nb .ext:empty{display:none}
  #nons-buttons .nb.boss > .bar{position:absolute;left:7px;bottom:1px;height:2px;width:0;border-radius:1px;background:#f3c052;pointer-events:none;z-index:1}
  /* автокаст (как у питомца в WoW): по рамке бегут два золотых огонька */
  @property --nba{syntax:"<angle>";inherits:false;initial-value:0deg}
  #nons-buttons .nb.auto,#nons-buttons .nb.auto.duel{border-color:transparent;
    background:linear-gradient(var(--bg,#3a2a1b),var(--bg,#3a2a1b)) padding-box,
      conic-gradient(from var(--nba),#8a7560 0deg,#ffe08a 28deg,#fff8dc 36deg,#ffe08a 44deg,#8a7560 80deg 180deg,#ffe08a 208deg,#fff8dc 216deg,#ffe08a 224deg,#8a7560 260deg) border-box;
    animation:nbspin 2.2s linear infinite;position:relative;overflow:hidden}
  /* 26.12: свечение не наружу (выглядело как «нажми меня»), а внутрь — белое, ~4px от рамки, бежит вместе с огоньками */
  #nons-buttons .nb.auto::after{content:"";position:absolute;inset:0;pointer-events:none;
    background:conic-gradient(from var(--nba),transparent 0deg 10deg,rgba(255,255,255,.9) 36deg,transparent 62deg 190deg,rgba(255,255,255,.9) 216deg,transparent 242deg);
    mask:linear-gradient(to bottom,#000,transparent 4px),linear-gradient(to top,#000,transparent 4px),
      linear-gradient(to right,#000,transparent 4px),linear-gradient(to left,#000,transparent 4px);
    animation:nbspin 2.2s linear infinite}
  #nons-buttons .nb.auto > *{position:relative;z-index:1}
  #nons-buttons .nb.auto.call{animation:nbspin 2.2s linear infinite,nbgather 1.6s ease-in-out infinite}   /* автобосс на сборе: огоньки не пропадают */
  /* жёлтые уголки-линии по углам (~10px по каждой стороне) — «эту кнопку можно поставить на автомат» (правый клик) */
  #nons-buttons .nb.fight,#nons-buttons .nb.boss{position:relative}
  #nons-buttons .nb.fight > *,#nons-buttons .nb.boss > *,#nons-buttons .nb.duel > *{position:relative;z-index:1}
  #nons-buttons .nb.fight::before,#nons-buttons .nb.boss::before,#nons-buttons .nb.duel::before{content:"";position:absolute;inset:0;border:2px solid #ffd84a;border-radius:3px;pointer-events:none;z-index:2;
    --lw:10px;--lh:6px;mask:linear-gradient(#000 0 0) top left/var(--lw) var(--lh) no-repeat,linear-gradient(#000 0 0) top right/var(--lw) var(--lh) no-repeat,
      linear-gradient(#000 0 0) bottom left/var(--lw) var(--lh) no-repeat,linear-gradient(#000 0 0) bottom right/var(--lw) var(--lh) no-repeat}
  @keyframes nbspin{to{--nba:360deg}}
  #nons-autopop{display:none;position:fixed;z-index:100000;width:230px;padding:10px;border-radius:10px;border:2px solid #c4b8ab;background:#2b1f14;
    color:#fbf3e8;font:600 12.5px/1.45 "Golos Text","Inter","Roobert",sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.5)}
  #nons-autopop.open{display:block}
  #nons-autopop .hd{font-weight:900;color:#f3c052;margin-bottom:6px}
  #nons-autopop .row{display:flex;align-items:center;gap:6px;margin:6px 0}
  #nons-autopop input{width:56px;padding:3px 6px;border-radius:4px;border:1px solid #6f5a44;background:#3a2a1b;color:#fbf3e8;font:600 13px "Golos Text","Inter",sans-serif}
  #nons-autopop input:focus,#nons-duelpop input:focus{outline:none;box-shadow:none;border-color:#a8977f}
  #nons-autopop input::selection,#nons-duelpop input::selection{background:rgba(251,243,232,.25);color:inherit}
  #nons-autopop input.bad{border-color:#e5533d}
  #nons-autopop input.rng{width:100%;padding:0;margin:2px 0 6px;border:0;background:none;accent-color:#f3c052;cursor:pointer}
  #nons-autopop input.rng:focus{outline:none}
  #nons-autopop .err{color:#ff8a75;font-size:11.5px;min-height:15px}
  #nons-autopop .txt{opacity:.8;font-size:11.5px}
  #nons-autopop .btns{display:flex;gap:6px;margin-top:6px}
  #nons-autopop button{flex:1;padding:5px 8px;border-radius:7px;border:2px solid #c4b8ab;background:#3a2a1b;color:#fbf3e8;font:900 12px "Golos Text","Inter",sans-serif;cursor:pointer}
  #nons-autopop button.go{background:#f3c052;color:#2a1d05;border-color:#f3c052}
  @keyframes nbpulse{50%{box-shadow:0 0 10px 2px rgba(243,192,82,.85)}}
  #nons-buttons .note{display:none}
  #nons-buttons .tbl{position:relative;flex:none;align-self:center;width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;
    font-size:13px;cursor:pointer;opacity:.45;user-select:none}
  #nons-buttons .tbl:hover{opacity:1}
  #nons-buttons .tbl .pop{display:none;position:absolute;right:0;top:28px;z-index:9999;min-width:220px;padding:8px 10px;border-radius:10px;
    border:2px solid #c4b8ab;background:#3a2a1b;color:#fbf3e8;font:600 12px/1.5 "Golos Text","Inter","Roobert",sans-serif;font-variant-numeric:tabular-nums;
    box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:default;text-align:left}
  #nons-buttons .tbl:hover .pop{display:block}
  #nons-buttons .tbl .pop .hd{font-weight:900;color:#f3c052;margin-bottom:4px;white-space:nowrap}
  #nons-buttons .tbl .pop .row{display:flex;gap:8px;white-space:nowrap}
  #nons-buttons .tbl .pop .row .n{width:18px;opacity:.7;text-align:right}
  #nons-buttons .tbl .pop .row .nm{flex:1}
  #nons-buttons .tbl .pop .row.me{color:#f3c052;font-weight:900}
  #nons-buttons .tbl .pop .ft{margin-top:4px;opacity:.6;font-size:11px;white-space:nowrap}
  #nons-buttons .tbl .pop .ft.old{opacity:1;color:#ff9b7a}
  #nons-buttons .nb.duel{position:relative;--bg:#1e3b63;background:var(--bg);border-color:#b6c3d4}   /* как плашка дуэли на стриме */
  #nons-duelpop{display:none;position:fixed;z-index:100000;width:250px;padding:8px;border-radius:10px;
    border:2px solid #c4b8ab;background:#2b1f14;color:#fbf3e8;font:600 12.5px/1.4 "Golos Text","Inter","Roobert",sans-serif;font-variant-numeric:tabular-nums;
    box-shadow:0 6px 18px rgba(0,0,0,.5);cursor:default;letter-spacing:0}
  #nons-duelpop.open{display:block}
  #nons-duelpop input{width:100%;box-sizing:border-box;padding:5px 8px;margin-bottom:6px;border-radius:6px;border:1px solid #c4b8ab;
    background:#3a2a1b;color:#fbf3e8;font:600 12.5px "Golos Text","Inter","Roobert",sans-serif;outline:none}
  #nons-duelpop .lst{max-height:230px;overflow-y:auto}
  #nons-duelpop .u{display:flex;justify-content:space-between;gap:8px;padding:4px 6px;border-radius:5px;cursor:pointer;white-space:nowrap}
  #nons-duelpop .u:hover,#nons-duelpop .u.sel{background:#4d3721}
  #nons-duelpop .u .nm{overflow:hidden;text-overflow:ellipsis}
  #nons-duelpop .u .s{flex:none;color:#9fd38a}
  #nons-duelpop .u.cd{cursor:default;opacity:.5}
  #nons-duelpop .u.cd .s{color:#fbf3e8}
  #nons-duelpop .hint{opacity:.6;font-size:11px;margin-top:6px}
  #nons-buttons.top{justify-content:flex-end;gap:8px;padding:8px 0 0}
  #nons-buttons.top .nb{flex:0 0 auto;min-width:160px;height:34px;padding:0 4px 0 12px;gap:8px;border-width:2.5px;border-radius:7px;font-size:14px;letter-spacing:0}
  #nons-buttons.top .nb .cmd{padding:4px 9px;border-radius:4px}
  #nons-buttons.top .nb.fight::before,#nons-buttons.top .nb.boss::before,#nons-buttons.top .nb.duel::before{border-radius:4.5px;--lw:14px;--lh:8px}
  /* 26.12: пока автоматика выключена — уголки еле видны (не рекламировать), включена — в полную силу */
  #nons-buttons .nb.fight::before,#nons-buttons .nb.boss::before,#nons-buttons .nb.duel::before{opacity:.4;transition:opacity .3s}
  #nons-buttons .nb.fight.auto::before,#nons-buttons .nb.boss.auto::before,#nons-buttons .nb.duel.auto::before{opacity:1}
  #nons-buttons.abs{position:absolute;right:0;top:calc(100% + 4px);z-index:10;padding:0}
  #nons-buttons.top .nb.go{max-width:none}   /* «го» — по ширине ника */`;
  let panel, note, noteT = 0;
  const B = {};
  function flash(s) { if (note) { note.textContent = s; noteT = now() + 3500; } }
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function mk(id, cls, cmd) {
    const b = document.createElement("div");
    b.className = "nb " + cls;
    b.innerHTML = `<span class="lbl"></span><span class="cmd">${cmd}</span>` + (id === "boss" ? '<span class="ext"></span><span class="bar"></span>' : "");
    const autoable = id === "fight" || id === "boss";
    // 26.12: как автокаст в WoW — правый клик включает/выключает автоматику сразу, Ctrl+клик — её настройки
    b.addEventListener("click", (e) => {
      if (autoable && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openAuto(id, b); return; }
      if (!b.classList.contains("off")) send(cmd);
    });
    if (autoable) b.addEventListener("contextmenu", (e) => { e.preventDefault(); toggleAuto(id); });
    B[id] = b; return b;
  }
  function build() {
    const style = document.getElementById("nons-buttons-css") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "nons-buttons-css" }));
    // 26.12: шрифт как на плашках у nons — Golos Text с Google Fonts; не загрузился — остаётся Inter (шрифт Twitch)
    if (!document.getElementById("nons-buttons-font")) document.head.append(Object.assign(document.createElement("link"),
      { id: "nons-buttons-font", rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Golos+Text:wght@600;700;800;900&display=swap" }));
    style.textContent = css + `#nons-buttons:not([data-gen="${GEN}"]),#nons-duelpop:not([data-gen="${GEN}"]){display:none!important}`;   // ряд старой копии — спрятать
    panel = document.createElement("div"); panel.id = "nons-buttons"; panel.dataset.gen = GEN;
    note = document.createElement("div"); note.className = "note";
    const tbl = document.createElement("div");
    tbl.className = "tbl"; tbl.textContent = "📊";
    tbl.innerHTML = '📊<div class="pop"></div>';
    tbl.addEventListener("click", (e) => { if (!e.target.closest(".pop")) send("!таблица"); });
    tbl.addEventListener("mouseenter", renderTable);
    panel.append(tbl, mkDuel(), mk("fight", "fight", "!драка"), mk("boss", "boss", "!босс"), note);   // 26.12: «!го» — внутри «Дуэль», пока висит вызов
  }
  // ---------- автодраки / автобосс (26.12, хозяин; nons на стриме: «делай что хочешь») ----------
  // Автодрака: «!драка» раз в N минут (N ≥ 20; по умолчанию — откат драки из описания канала + 5, не нашлось — 35),
  // считая от последней драки — ручной или авто; на откате ждёт ответа бота. Автобосс: сбор начался — через 30 с вступает
  // сам; стример «снова на районе», а за минуту никто не позвал — зовёт сам. Шлёт только когда канал в эфире.
  const MIN_AUTO = 17;   // 27.12, хозяин: «пусть будет от 17 минут»
  function fightDefault() { return st.descFightMin ? st.descFightMin + 5 : 35; }
  let descTried = false;
  function readDesc() {   // «!драка — 30 мин» в панели «Откаты» под стримом; нет на странице — один раз спросить у Twitch
    const txt = [...document.querySelectorAll("[data-test-selector='channel_panel_test_selector'], .channel-panels, [class*='panel']")]
      .map((e) => e.innerText || "").join("\n");
    const m = txt.match(/!драка\s*[—–-]\s*(\d{1,3})\s*мин/i);
    if (m) { st.descFightMin = +m[1]; return; }
    if (descTried) return; descTried = true;
    fetch("https://gql.twitch.tv/gql", { method: "POST", headers: { "Client-ID": "kimne78kx3ncx6brgo4mv6wki5h1ko", "Content-Type": "text/plain" },
      body: JSON.stringify({ query: `{user(login:"${CH}"){panels{... on DefaultPanel{description}}}}` }) })
      .then((r) => r.json()).then((j) => {
        const d = ((j.data && j.data.user && j.data.user.panels) || []).map((p) => (p && p.description) || "").join("\n");
        const mm = d.match(/!драка\s*[—–-]\s*(\d{1,3})\s*мин/i); if (mm) { st.descFightMin = +mm[1]; save(); }
      }).catch(() => {});
  }
  let live = { v: null, at: 0 };
  function liveNow() {   // в эфире ли канал: спросить у Twitch раз в 2 мин; не ответил — по странице / по боту в чате
    const t = now();
    if (t - live.at > 120e3) { live.at = t;
      fetch("https://gql.twitch.tv/gql", { method: "POST", headers: { "Client-ID": "kimne78kx3ncx6brgo4mv6wki5h1ko", "Content-Type": "text/plain" },
        body: JSON.stringify({ query: `{user(login:"${CH}"){stream{id}}}` }) })
        .then((r) => r.json()).then((j) => { live.v = !!(j.data && j.data.user && j.data.user.stream); if (live.v === false && st.bossDead) st.bossDead = 0; }).catch(() => { live.v = null; });
    }
    if (live.v !== null) return live.v;
    if (document.querySelector(".live-time, [data-a-target='animated-channel-viewers-count']")) return true;
    return t - st.lastBotAt < 20 * 60e3;
  }
  // nons открыт в двух вкладках — автоматика работает только в одной
  const LOCK = "nonsAuto:" + ME;
  function autoLeader(t) {
    let l = {}; try { l = JSON.parse(localStorage.getItem(LOCK) || "{}"); } catch (e) {}
    if (l.gen && l.gen !== GEN && t - l.t < 5e3) return false;
    localStorage.setItem(LOCK, JSON.stringify({ gen: GEN, t })); return true;
  }
  let apop, autoTry = { fight: 0, boss: 0, duel: 0 };
  function openAuto(id, b) {
    if (!apop) { apop = document.createElement("div"); apop.id = "nons-autopop"; apop.dataset.gen = GEN; document.body.append(apop);
      document.addEventListener("mousedown", (e) => { if (apop.classList.contains("open") && !apop.contains(e.target) && !e.target.closest("#nons-buttons")) apop.classList.remove("open"); }); }
    const r = b.getBoundingClientRect();
    apop.style.top = (r.bottom + 6) + "px"; apop.style.left = Math.max(8, Math.min(r.left, innerWidth - 240)) + "px";
    const A = st.auto[id], on = A.on;
    if (id === "fight") {
      const v = A.min || fightDefault();
      apop.innerHTML = `<div class="hd">Автодраки</div>
        <div class="row">Интервал: <input type="number" min="${MIN_AUTO}" step="1" value="${v}"> мин</div>
        <div class="txt nx"></div>
        <div class="err"></div>
        <div class="btns">${on ? '<button class="stop">Стоп</button><button class="go">Сохранить</button>' : '<button class="go">Запуск</button>'}</div>`;
      const inp = apop.querySelector("input"), err = apop.querySelector(".err");
      const start = () => {
        const n = Math.round(+inp.value);
        if (!(n >= MIN_AUTO)) { inp.classList.add("bad"); err.textContent = `Минимум ${MIN_AUTO} мин`; return; }
        st.auto.fight = { on: true, min: n }; saveAuto(); apop.classList.remove("open"); flash(`Автодраки: каждые ${n} мин`); tick();
      };
      apop.querySelector(".go").onclick = start;
      inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") start(); if (e.key === "Escape") apop.classList.remove("open"); });
      inp.addEventListener("input", () => { inp.classList.remove("bad"); err.textContent = "";
        const n = Math.round(+inp.value); if (n >= MIN_AUTO) { st.auto.fight.min = n; saveAuto(); } });   // своё значение помнится и без «Запуск»
      setTimeout(() => inp.select(), 0);
    } else if (id === "duel") {
      apop.innerHTML = `<div class="hd">Автоответ на дуэль</div>
        <div class="row">Ответ через: <b class="dv">${duelDelay()} с</b></div>
        <input class="rng" type="range" min="10" max="50" step="1" value="${duelDelay()}">
        <div class="txt">На вызов отвечает !го, если ты не ответил сам.</div>
        <div class="btns">${on ? '<button class="stop">Стоп</button>' : '<button class="go">Запуск</button>'}</div>`;
      const rng = apop.querySelector(".rng"), dv = apop.querySelector(".dv");
      rng.addEventListener("input", () => { st.auto.duel.delay = +rng.value; dv.textContent = rng.value + " с"; saveAuto(); });   // помнится сразу
      const go = apop.querySelector(".go"); if (go) go.onclick = () => { st.auto.duel = { on: true, delay: duelDelay() }; saveAuto(); apop.classList.remove("open"); flash("Автоответ на дуэль включён"); tick(); };
    } else {
      apop.innerHTML = `<div class="hd">Автобосс</div>
        <div class="txt">Вступает в сбор через 30 с.<br>Если после появления стримера сбора нет 1 мин, начинает сам.</div>
        <div class="btns">${on ? '<button class="stop">Стоп</button>' : '<button class="go">Запуск</button>'}</div>`;
      const go = apop.querySelector(".go"); if (go) go.onclick = () => { st.auto.boss = { on: true }; saveAuto(); apop.classList.remove("open"); flash("Автобосс включён"); tick(); };
    }
    const stop = apop.querySelector(".stop"); if (stop) stop.onclick = () => { st.auto[id] = Object.assign({}, st.auto[id], { on: false }); saveAuto(); apop.classList.remove("open"); flash(id === "fight" ? "Автодраки выключены" : id === "boss" ? "Автобосс выключен" : "Автоответ на дуэль выключен"); tick(); };
    apop.dataset.id = id; apop.classList.add("open"); autoInfo(now());
  }
  function toggleAuto(id) {
    const A = st.auto[id];
    if (id === "fight") st.auto.fight = { on: !A.on, min: A.min || fightDefault() };
    else st.auto[id] = Object.assign({}, A, { on: !A.on });   // настройки (задержка дуэли) сохраняются
    saveAuto(); apop?.classList.remove("open");
    flash(id === "fight" ? (st.auto.fight.on ? `Автодраки: каждые ${st.auto.fight.min} мин` : "Автодраки выключены")
        : id === "boss" ? (st.auto.boss.on ? "Автобосс включён" : "Автобосс выключен")
        : (st.auto.duel.on ? "Автоответ на дуэль включён" : "Автоответ на дуэль выключен"));
    tick();
  }
  const hhmm = (ms) => new Date(ms).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  function autoInfo(t) {   // живая строка в окне автодраки: от какой драки считаем и когда следующая
    const el = apop && apop.classList.contains("open") && apop.dataset.id === "fight" && apop.querySelector(".nx"); if (!el) return;
    const last = "Последняя драка: " + (st.lastFightAt ? hhmm(st.lastFightAt) : "нет данных");
    if (!st.auto.fight.on) { el.textContent = last; return; }
    const nx = nextAutoFight(t);
    el.innerHTML = last + "<br>Следующая: " + (nx > t ? `${hhmm(nx)} (через ${mmss(nx - t)})` : "сейчас");
  }
  function autoStep(t) {
    if (!(st.auto.fight.on || st.auto.boss.on || st.auto.duel.on) || !autoLeader(t) || !liveNow()) return;
    // 26.12: автоответ на дуэль — тебя вызвали, а ты за 30 с сам не ответил: «!го» (сами никого не вызываем)
    // повтор раз в 5 с, пока свой «!го» не появится в чате (тогда вызов снят) или вызов не сгорит
    if (st.auto.duel.on && st.duelUntil > t && t - (st.duelUntil - DUEL) >= duelDelay() * 1e3) autoSend("duel", "!го", t);
    const F = st.auto.fight;
    if (F.on) {
      const next = Math.max(st.lastFightAt + (F.min || fightDefault()) * 60e3, st.fightCd);
      // отсчёт — сразу от отправки: если свою строку в чате не увидим, не слать «!драка» каждую минуту
      if (t >= next && t - autoTry.fight > 60e3) { if (send("!драка", true)) { autoTry.fight = t; st.prevFightAt = st.lastFightAt; st.lastFightAt = t; save(); } }
    }
    if (st.bossDead && t - st.bossDead > 16 * 3600e3) st.bossDead = 0;   // на всякий случай: больше суток эфир не идёт
    if (st.auto.boss.on && !st.bossJoined && !st.bossDead) {
      // сбор идёт, сам не в толпе — через 30 с после начала сбора вступить
      // повтор раз в 5 с, пока свой «!босс» не появится в чате (тогда «в толпе») или сбор не кончится
      if (st.bossGather > t && t - st.bossGatherAt >= 30e3) autoSend("boss", "!босс", t);
      // стример свободен уже минуту (свежо — не старше 10 мин), сбора нет — позвать самому
      else if (!(st.bossGather > t) && !(st.bossRest > t) && st.bossAvailAt > st.bossGatherAt && t - st.bossAvailAt >= 60e3 &&
               t - st.bossAvailAt < 10 * 60e3 && st.bossAutoDone !== st.bossAvailAt) { if (send("!босс", true)) st.bossAutoDone = st.bossAvailAt; }
    }
  }
  const duelDelay = () => Math.min(50, Math.max(10, st.auto.duel.delay || 30));   // 26.12: через сколько секунд автоответ (ползунок 10–50, по умолчанию 30)
  function nextAutoFight(t) { const F = st.auto.fight; return Math.max(st.lastFightAt + (F.min || fightDefault()) * 60e3, st.fightCd); }

  // ---------- «Дуэль»: выбрать соперника из тех, кто сейчас пишет в чат ----------
  // 25.12, хозяин: кнопка дуэли со списком сидящих в чате, мини-поиск, у кого откат — видно.
  // Полный список зрителей Twitch даёт только модераторам, поэтому список — кто писал в чат (как автодополнение по @).
  let dpop, dinput, dlist, dsel = 0;
  function mkDuel() {
    const b = document.createElement("div");
    b.className = "nb duel";
    b.innerHTML = `<span class="lbl">Дуэль</span><span class="cmd">!дуэль</span>`;
    dpop = document.createElement("div"); dpop.id = "nons-duelpop"; dpop.dataset.gen = GEN;   // в body поверх всего: внутри шапки его перекрывали теги стрима
    dpop.innerHTML = '<input type="text" placeholder="ник…" spellcheck="false"><div class="lst"></div><div class="hint">Enter: первый в списке. Esc: закрыть.</div>';
    dinput = dpop.querySelector("input"); dlist = dpop.querySelector(".lst");
    document.body.append(dpop);
    const placePop = () => { const r = b.getBoundingClientRect(); dpop.style.top = (r.bottom + 6) + "px"; dpop.style.left = Math.max(8, Math.min(r.left, innerWidth - 260)) + "px"; };
    b.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); dpop.classList.remove("open"); openAuto("duel", b); return; }
      if (st.duelUntil > now()) { dpop.classList.remove("open"); send("!го"); return; }   // висит вызов — принять
      if (dpop.classList.toggle("open")) { placePop(); dinput.value = ""; dsel = 0; renderDuel(); setTimeout(() => dinput.focus(), 0); }
    });
    b.addEventListener("contextmenu", (e) => { e.preventDefault(); toggleAuto("duel"); });
    window.addEventListener("scroll", () => { if (dpop.classList.contains("open")) placePop(); }, true);
    dinput.addEventListener("input", () => { dsel = 0; renderDuel(); });
    dinput.addEventListener("keydown", (e) => {
      e.stopPropagation();   // чтобы горячие клавиши Twitch не перехватывали ввод
      const rows = [...dlist.querySelectorAll(".u:not(.cd)")];
      if (e.key === "Escape") dpop.classList.remove("open");
      else if (e.key === "ArrowDown") { dsel = Math.min(dsel + 1, rows.length - 1); renderDuel(true); e.preventDefault(); }
      else if (e.key === "ArrowUp") { dsel = Math.max(dsel - 1, 0); renderDuel(true); e.preventDefault(); }
      else if (e.key === "Enter" && rows[dsel]) { challenge(rows[dsel].dataset.login); e.preventDefault(); }
    });
    dlist.addEventListener("click", (e) => { const r = e.target.closest(".u"); if (r && !r.classList.contains("cd")) challenge(r.dataset.login); });
    document.addEventListener("mousedown", (e) => { if (dpop.classList.contains("open") && !b.contains(e.target) && !dpop.contains(e.target)) dpop.classList.remove("open"); });
    B.duel = b; return b;
  }
  function challenge(login) {
    dpop.classList.remove("open");
    if (st.myDuelCd > now()) flash("Откат дуэли");
    // ник как в чате (регистр), но если отображаемое имя не латиницей (локализованное) — логин: бот принимает только буквы/цифры/_
    const n = (st.users[login] || {}).n || "";
    send(`!дуэль @${n.toLowerCase() === login ? n : login}`);
  }
  function duelRows() {
    const t = now(), q = (dinput.value || "").trim().toLowerCase().replace(/^@/, "");
    const horizon = q ? 4 * 3600e3 : 3600e3;   // без поиска — кто писал за час; с поиском — за 4 часа
    return Object.entries(st.users)
      .filter(([k, v]) => t - v.t < horizon && (!q || k.includes(q) || v.n.toLowerCase().includes(q)))
      .map(([k, v]) => ({ login: k, name: v.n, seen: v.t, cd: Math.max(0, (st.ucd[k] || 0) - t) }))
      .sort((a, b) => (a.cd > 0) - (b.cd > 0) || (a.cd > 0 ? a.cd - b.cd : b.seen - a.seen))
      .slice(0, 80);
  }
  function renderDuel(keyNav) {
    if (!dpop || !dpop.classList.contains("open")) return;
    const top = dlist.scrollTop;   // раз в секунду список перерисовывается (таймеры) — не сбивать прокрутку
    const h = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const rows = duelRows(); let i = 0;
    dlist.innerHTML = rows.length ? rows.map((r) => {
      const cls = r.cd > 0 ? "u cd" : "u" + (i++ === dsel ? " sel" : "");
      return `<div class="${cls}" data-login="${h(r.login)}" title="${r.cd > 0 ? "Откат дуэли: " + mmss(r.cd) : "Вызвать @" + h(r.name)}">` +
        `<span class="nm">${h(r.name)}</span><span class="s">${r.cd > 0 ? mmss(r.cd) : "свободен"}</span></div>`;
    }).join("") : '<div class="hint">' + (dinput.value ? "Нет совпадений" : "Список пуст") + "</div>";
    dlist.scrollTop = top;
    const sel = dlist.querySelector(".u.sel"); if (keyNav && sel) sel.scrollIntoView({ block: "nearest" });
  }
  function renderTable() {   // последняя таблица, которую бот показывал в чате
    const pop = panel && panel.querySelector(".tbl .pop"); if (!pop) return;
    const T = st.table;
    if (!T) { pop.innerHTML = '<div class="hd">Таблица</div><div class="ft">Нет данных. Клик: запросить (!таблица)</div>'; return; }
    const ago = Math.round((now() - T.t) / 60000);
    const agoTxt = ago < 1 ? "только что" : ago < 60 ? ago + " мин назад" : Math.floor(ago / 60) + " ч " + (ago % 60) + " мин назад";
    const moved = T.rows.filter(([, nm]) => (st.fought[nm.toLowerCase()] || 0) > T.t).length;   // из топа дрались после получения
    const h = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    pop.innerHTML = `<div class="hd">Топ сезона ${T.season}</div>` +
      T.rows.map(([n, nm, sc]) => `<div class="row${nm.toLowerCase() === ME ? " me" : ""}"><span class="n">${n}.</span><span class="nm">${h(nm)}</span><span>${sc}</span></div>`).join("") +
      (moved ? `<div class="ft old">Устарела</div>` : "") +   // 27.12, хозяин: без «кто дрался» — просто «устарела»
      `<div class="ft">Получена ${agoTxt}. Клик: обновить</div>`;
  }
  function place() {
    if (!onChannel()) { document.getElementById("nons-buttons")?.remove(); document.getElementById("nons-duelpop")?.classList.remove("open"); return; }
    if (!panel) build();
    // 16.12, хозяин: под кнопками Subscribe/Gift/Bits (справа, в линию). Шапки нет (грузится, режим театра) — кнопок нет; в чат не ставим никогда
    const hdr = document.querySelector("[data-target='channel-header-right']");
    const host = hdr && (hdr.closest(".metadata-layout__support") || hdr);
    if (!host) { if (panel.isConnected) panel.remove(); return; }
    panel.classList.add("top");
    if (!panel.classList.contains("abs") && panel.previousElementSibling !== host) host.after(panel);
    if (panel.classList.contains("abs")) { if (panel.parentElement !== host) host.append(panel); return; }
    // офлайн-раскладка Twitch ставит соседа в строку, а не под кнопки — тогда вешаем панель под кнопками поверх
    const hb = host.getBoundingClientRect(), pb = panel.getBoundingClientRect();
    if (!panel.classList.contains("abs") && pb.top < hb.bottom - 2) { host.style.position = "relative"; panel.classList.add("abs"); host.append(panel); }
  }
  function paint(id, { off, hot, gather, call, auto, dead, joined, label, title, hide, ext, bar }) {
    const b = B[id]; if (!b) return;
    b.style.display = hide ? "none" : "";
    b.classList.toggle("off", !!off); b.classList.toggle("hot", !!hot); b.classList.toggle("gather", !!gather); b.classList.toggle("call", !!call);
    const e = b.querySelector(".ext"); if (e) e.textContent = ext || "";
    const br = b.querySelector(".bar"); if (br) br.style.width = bar ? `calc((100% - 14px) * ${Math.max(0, Math.min(1, bar))})` : "0";
    b.classList.toggle("auto", !dead && !!(auto || (id === "boss" && st.auto.boss.on)));   // в больнице — без огоньков
    b.classList.toggle("dead", !!dead);
    b.classList.toggle("joined", !!joined);
    b.querySelector(".lbl").textContent = label; b.title = title || "";
  }
  function tick() {
    if (alive() && onChannel()) ircKeep(Date.now());
    else if (IRC.ws && !onChannel()) IRC.ws.close();   // ушёл со страницы канала — соединение не держим
    if (panel) panel.dataset.irc = IRC.ready ? "on" : "off";   // для проверки: команды идут напрямую или через поле
    if (!alive()) { try { IRC.ws && IRC.ws.close(); } catch (e) {} clearInterval(timer); panel?.remove(); dpop?.remove(); apop?.remove(); return; }   // поставлена новая версия — эта копия уходит
    if (!historyDone && onChannel()) readHistory();
    place();
    if (!panel || !panel.isConnected) return;
    const t = now();
    if (!st.descFightMin && onChannel()) readDesc();
    autoStep(t); autoInfo(t);
    {   // 26.12: на кнопке — всегда настоящий откат драки; когда следующая автодрака — только в подсказке
      const A = st.auto.fight.on, nx = A ? nextAutoFight(t) : 0;
      const tip = A ? `Автодраки: каждые ${st.auto.fight.min} мин, следующая через ${mmss(nx - t)}` : "";
      paint("fight", st.fightCd > t ? { auto: A, off: true, label: mmss(st.fightCd - t), title: "Откат драки" + (tip ? "\n" + tip : "") }
                                   : { auto: A, label: "Готова", title: tip });
    }
    if (st.bossGather > t) {   // 26.12: как плашка сбора на стриме — «Сбор [!босс] • 7 чел. • 0:15», полоска оставшегося времени
      const left = st.bossGather - t, g = { gather: true, ext: `• ${Math.max(1, st.crowd.length)} чел. • ${mmss(left)}`, bar: left / GATHER };
      paint("boss", st.bossJoined ? Object.assign(g, { off: true, joined: true, label: "✓ В толпе", title: "Ты в толпе" })
                                  : Object.assign(g, { call: true, label: "Сбор", title: "Сбор на босса" }));
    }
    else if (st.bossDead) paint("boss", { off: true, dead: true, label: "в больнице 🤕", title: "Стример в больнице до конца эфира" });   // «[!босс] в больнице 🤕»
    else if (st.bossRest > t) paint("boss", { off: true, label: mmss(st.bossRest - t), title: "Отдых стримера" });
    else paint("boss", { label: "Готов" });
    if (B.duel) {
      const ch = st.duelUntil > t;   // тебя вызвали: кнопка — «@ник [!го]», клик принимает (как плашка на стриме)
      B.duel.querySelector(".lbl").textContent = ch ? `@${st.duelFrom}` : st.myDuelCd > t ? mmss(st.myDuelCd - t) : "Дуэль";
      B.duel.querySelector(".cmd").textContent = ch ? "!го" : "!дуэль";
      B.duel.classList.toggle("hot", ch);
      B.duel.title = ch ? `Вызов от ${st.duelFrom}, осталось ${mmss(st.duelUntil - t)}` + (st.auto.duel.on ? `\nАвтоответ через ${mmss(Math.max(0, st.duelUntil - DUEL + duelDelay() * 1e3 - t))}` : "")
                        : st.myDuelCd > t ? "Откат дуэли" : "Вызов на дуэль";
      B.duel.classList.toggle("auto", !!st.auto.duel.on);
      renderDuel();
    }
    if (note && noteT && t > noteT) { note.textContent = ""; noteT = 0; }
  }
  const timer = setInterval(tick, 1000);
})();

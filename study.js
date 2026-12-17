/* nosce study layer: consent, anonymous id, saving finished tests, feedback, withdrawal.
   Lives beside the app; the app only calls window.nosceStudy.onSave(state, results) from save().
   Talks to Supabase's REST API with the public anon key. Insert-only: nothing can be read back. */
(function () {
  "use strict";
  var CFG = window.NOSCE_CONFIG || {};
  var KEY = "nosce-study-v1";
  var APP_KEY = "nosce-v1";
  var enabled = !!(CFG.supabaseUrl && CFG.anonKey);

  var TXT = {
    de: {
      title: "Willkommen zur Testrunde",
      lead: "Danke, dass du nosce ausprobierst. Das ist eine frühe Version für Freunde und Familie.",
      what: "Was gespeichert wird",
      whatList: [
        "Deine Antworten und Ergebnisse, sobald du einen Test abschließt.",
        "Freiwillig: Altersgruppe und Geschlecht, und was du ins Feedback schreibst.",
        "Kein Name, keine E-Mail. Du bekommst nur eine zufällige Kennung."
      ],
      why: "Wozu",
      whyText: "Um die App zu verbessern und erste Vergleichswerte (Normen) zu bilden. Ergebnisse werden nur zusammengefasst und anonym ausgewertet, eventuell auch für Forschung.",
      where: "Wo",
      whereText: "In einer Datenbank in Frankfurt (Supabase, EU). Der Anbieter führt kurzzeitig technische Logs. Nur der Projektverantwortliche kann die Daten lesen.",
      rights: "Deine Rechte",
      rightsText: "Die Teilnahme ist freiwillig. Du kannst jederzeit unten über „Feedback & Daten“ alles löschen, was von dir gespeichert wurde.",
      note: "nosce ist kein klinischer Test und stellt keine Diagnose.",
      contact: "Kontakt: ",
      age: "Altersgruppe (freiwillig)",
      gender: "Geschlecht (freiwillig)",
      none: "keine Angabe",
      genders: ["weiblich", "männlich", "divers"],
      adult: "Ich bin mindestens 18 Jahre alt.",
      agree: "Ich habe das gelesen und bin einverstanden, dass meine Antworten wie beschrieben gespeichert werden.",
      yes: "Einverstanden, los geht's",
      no: "Nur ausprobieren, nichts speichern",
      needBoth: "Bitte bestätige beide Punkte oder wähle „Nur ausprobieren“.",
      fbBtn: "Feedback & Daten",
      fbTitle: "Feedback",
      fbLead: "Was war unklar, schön, nervig? Jede Zeile hilft.",
      rating: "Wie gefällt dir nosce bisher?",
      msg: "Deine Nachricht",
      send: "Senden",
      sent: "Danke! Angekommen.",
      fail: "Gerade nicht erreichbar. Ich versuche es später automatisch nochmal.",
      close: "Schließen",
      dataTitle: "Deine Daten",
      code: "Deine zufällige Kennung",
      noSave: "Du probierst ohne Speichern aus. Es wird nichts gesendet.",
      join: "Doch mitmachen",
      del: "Alle meine Daten löschen",
      delAsk: "Wirklich alles löschen? Das lässt sich nicht rückgängig machen.",
      delDone: "Gelöscht. Ab jetzt wird nichts mehr gespeichert.",
      delFail: "Löschen hat nicht geklappt. Bitte später erneut versuchen.",
      saved: "Gespeichert"
    },
    en: {
      title: "Welcome to the test round",
      lead: "Thanks for trying nosce. This is an early version for friends and family.",
      what: "What is saved",
      whatList: [
        "Your answers and results, once you finish a test.",
        "Optional: age group and gender, and whatever you write as feedback.",
        "No name, no email. You only get a random code."
      ],
      why: "Why",
      whyText: "To improve the app and build first comparison values (norms). Results are only analysed in aggregate and anonymously, possibly also for research.",
      where: "Where",
      whereText: "In a database in Frankfurt (Supabase, EU). The provider keeps short-lived technical logs. Only the project lead can read the data.",
      rights: "Your rights",
      rightsText: "Taking part is voluntary. You can delete everything saved from you at any time under \u201cFeedback & data\u201d at the bottom.",
      note: "nosce is not a clinical test and gives no diagnosis.",
      contact: "Contact: ",
      age: "Age group (optional)",
      gender: "Gender (optional)",
      none: "prefer not to say",
      genders: ["female", "male", "diverse"],
      adult: "I am at least 18 years old.",
      agree: "I have read this and agree that my answers are saved as described.",
      yes: "I agree, let's start",
      no: "Just try it, save nothing",
      needBoth: "Please confirm both points or choose \u201cJust try it\u201d.",
      fbBtn: "Feedback & data",
      fbTitle: "Feedback",
      fbLead: "What was unclear, nice, annoying? Every line helps.",
      rating: "How do you like nosce so far?",
      msg: "Your message",
      send: "Send",
      sent: "Thank you! Received.",
      fail: "Not reachable right now. I'll retry automatically later.",
      close: "Close",
      dataTitle: "Your data",
      code: "Your random code",
      noSave: "You are trying it without saving. Nothing is sent.",
      join: "Join after all",
      del: "Delete all my data",
      delAsk: "Really delete everything? This cannot be undone.",
      delDone: "Deleted. Nothing will be saved from now on.",
      delFail: "Deleting did not work. Please try again later.",
      saved: "Saved"
    }
  };
  var AGES = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
  var GENDER_CODES = ["female", "male", "diverse"];

  /* ---------- storage ---------- */
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && typeof s === "object") { return s; } } catch (e) { /* fresh */ }
    return { pid: null, consent: null, sent: {}, outbox: [] };
  }
  var st = load();
  if (!st.sent) { st.sent = {}; }
  if (!Array.isArray(st.outbox)) { st.outbox = []; }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }

  function appLang() {
    try { var a = JSON.parse(localStorage.getItem(APP_KEY) || "null"); if (a && (a.lang === "de" || a.lang === "en")) { return a.lang; } } catch (e) { /* ignore */ }
    return "de";
  }
  var lang = appLang();
  function t(k) { return TXT[lang][k]; }

  function uuid() {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
    var b = new Uint8Array(16); crypto.getRandomValues(b);
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  /* ---------- network ---------- */
  function authHeaders() {
    var h = { "apikey": CFG.anonKey, "Content-Type": "application/json", "Prefer": "return=minimal" };
    /* Legacy anon keys are JWTs and go in Authorization too; new sb_publishable_ keys must not. */
    if (!/^sb_/.test(CFG.anonKey)) { h.Authorization = "Bearer " + CFG.anonKey; }
    return h;
  }
  function post(path, body) {
    return fetch(CFG.supabaseUrl.replace(/\/$/, "") + "/rest/v1/" + path, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
      keepalive: true
    }).then(function (r) {
      if (r.ok || (r.status === 409 && path === "participants")) { return true; } /* participant row already there after a retry */
      /* Retry later on server, auth or rate-limit trouble; drop rows the database rejects, so the queue never jams. */
      if (r.status >= 500 || r.status === 401 || r.status === 403 || r.status === 429) { throw new Error("HTTP " + r.status); }
      if (/^rpc\//.test(path)) { throw new Error("HTTP " + r.status); }
      return false;
    });
  }
  var flushing = false;
  function flush() {
    if (!enabled || st.consent !== "yes" || flushing || !st.outbox.length) { return Promise.resolve(); }
    flushing = true;
    var job = st.outbox[0];
    return post(job.table, job.row).then(function () {
      st.outbox.shift(); persist(); flushing = false; return flush();
    }, function () { flushing = false; });
  }
  function enqueue(table, row) { st.outbox.push({ table: table, row: row }); persist(); return flush(); }
  setInterval(flush, 30000);
  window.addEventListener("online", flush);

  /* ---------- hook from the app ---------- */
  var timer = null, lastState = null, lastResults = null;
  function fingerprint(r) { return JSON.stringify([r.answers, r.order || null]); }
  function collect() {
    if (st.consent !== "yes" || !lastState || !lastResults) { return; }
    var res;
    try { res = lastResults(); } catch (e) { return; }
    Object.keys(res).forEach(function (id) {
      var r = lastState.runs && lastState.runs[id];
      if (!r) { return; }
      var fp = fingerprint(r);
      if (st.sent[id] === fp) { return; }
      st.sent[id] = fp;
      enqueue("responses", {
        participant_id: st.pid,
        measure_id: id,
        answers: r.answers,
        item_order: r.order && r.order.length ? r.order : null,
        scores: res[id],
        n_answered: r.answers.filter(function (a) { return typeof a === "number"; }).length,
        app_version: CFG.appVersion || null
      });
    });
    persist();
  }
  window.nosceStudy = {
    onSave: function (state, resultsFn) {
      lastState = state; lastResults = resultsFn;
      if (state && (state.lang === "de" || state.lang === "en") && state.lang !== lang) { lang = state.lang; refreshButton(); }
      clearTimeout(timer); timer = setTimeout(collect, 400);
    }
  };

  /* ---------- UI ---------- */
  var css = [
    ".st-veil{position:fixed;inset:0;z-index:50;background:var(--ink);overflow-y:auto;-webkit-overflow-scrolling:touch}",
    ".st-sheet{max-width:620px;margin:0 auto;padding:40px 28px 64px;display:flex;flex-direction:column;gap:20px}",
    ".st-sheet h2{font-size:clamp(26px,6vw,34px)}",
    ".st-sheet h3{font-size:14px;font-weight:500;letter-spacing:.08em;color:var(--mute);margin:8px 0 -12px}",
    ".st-sheet ul{margin:0;padding-left:18px;display:grid;gap:6px;color:var(--soft);font-size:15px}",
    ".st-sheet p{color:var(--soft);font-size:15px}",
    ".st-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px;border-top:1px solid var(--line);padding-top:20px}",
    ".st-fields label{display:grid;gap:6px;font-size:15px;color:var(--mute)}",
    ".st-sheet select,.st-sheet textarea{font:inherit;font-size:15px;color:var(--paper);background:var(--surface);border:1px solid var(--edge);border-radius:3px;padding:10px 12px;min-height:44px}",
    ".st-sheet textarea{min-height:120px;resize:vertical}",
    ".st-check{display:flex;gap:12px;align-items:flex-start;font-size:15px;color:var(--paper);cursor:pointer}",
    ".st-check input{width:20px;height:20px;margin:2px 0 0;accent-color:var(--accent);flex:none}",
    ".st-err{color:var(--warn);font-size:14px;min-height:1.5em}",
    ".st-stars{display:flex;gap:8px}",
    ".st-stars button{width:44px;height:44px;border:1px solid var(--edge);border-radius:3px;background:transparent;color:var(--paper);font:inherit;cursor:pointer}",
    ".st-stars button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--ink)}",
    ".st-code{font-family:ui-monospace,Menlo,monospace;font-size:15px;color:var(--soft);word-break:break-all}",
    ".st-fab{position:fixed;right:16px;bottom:16px;z-index:40;background:var(--ink)}",
    "#app{padding-bottom:96px}",
    "@media (max-width:480px){.st-fields{grid-template-columns:1fr}}"
  ].join("\n");
  var styleEl = document.createElement("style"); styleEl.textContent = css; document.head.appendChild(styleEl);

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) { n.className = cls; } if (text !== undefined) { n.textContent = text; } return n; }
  function btn(cls, text, fn) { var b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; }
  function select(labelText, values, labels) {
    var lab = el("label", "", labelText), s = el("select");
    var o0 = el("option", "", t("none")); o0.value = ""; s.appendChild(o0);
    values.forEach(function (v, i) { var o = el("option", "", labels ? labels[i] : v); o.value = v; s.appendChild(o); });
    lab.appendChild(s); return { wrap: lab, input: s };
  }
  function check(text) {
    var lab = el("label", "st-check"), c = el("input"); c.type = "checkbox";
    lab.appendChild(c); lab.appendChild(el("span", "", text)); return { wrap: lab, input: c };
  }
  function veil() {
    var v = el("div", "st-veil"); v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true");
    var s = el("div", "st-sheet"); v.appendChild(s); document.body.appendChild(v);
    document.body.style.overflow = "hidden";
    return { root: v, sheet: s, close: function () { v.remove(); document.body.style.overflow = ""; } };
  }

  function showConsent() {
    var V = veil(), s = V.sheet;
    var head = el("div", "row"); head.style.justifyContent = "space-between";
    head.appendChild(el("p", "eyebrow", "nosce"));
    head.appendChild(btn("pill", lang === "de" ? "EN" : "DE", function () { lang = lang === "de" ? "en" : "de"; V.close(); showConsent(); }));
    s.appendChild(head);
    var h = el("h2", "", t("title")); h.id = "st-title"; V.root.setAttribute("aria-labelledby", "st-title"); s.appendChild(h);
    s.appendChild(el("p", "lead", t("lead")));
    s.appendChild(el("h3", "", t("what")));
    var ul = el("ul"); t("whatList").forEach(function (x) { ul.appendChild(el("li", "", x)); }); s.appendChild(ul);
    s.appendChild(el("h3", "", t("why"))); s.appendChild(el("p", "", t("whyText")));
    s.appendChild(el("h3", "", t("where"))); s.appendChild(el("p", "", t("whereText")));
    s.appendChild(el("h3", "", t("rights"))); s.appendChild(el("p", "", t("rightsText")));
    s.appendChild(el("p", "small", t("note") + (CFG.contact ? " " + t("contact") + CFG.contact : "")));
    var f = el("div", "st-fields");
    var age = select(t("age"), AGES), gen = select(t("gender"), GENDER_CODES, t("genders"));
    f.appendChild(age.wrap); f.appendChild(gen.wrap); s.appendChild(f);
    var adult = check(t("adult")), agree = check(t("agree"));
    s.appendChild(adult.wrap); s.appendChild(agree.wrap);
    var err = el("p", "st-err"); err.setAttribute("aria-live", "polite"); s.appendChild(err);
    var row = el("div", "row");
    row.appendChild(btn("primary", t("yes"), function () {
      if (!adult.input.checked || !agree.input.checked) { err.textContent = t("needBoth"); return; }
      st.pid = st.pid || uuid(); st.consent = "yes"; st.sent = {}; persist();
      enqueue("participants", { id: st.pid, consent_version: CFG.consentVersion || "v1", lang: lang, age_band: age.input.value || null, gender: gen.input.value || null, app_version: CFG.appVersion || null });
      V.close(); refreshButton(); collect();
    }));
    row.appendChild(btn("ghost", t("no"), function () { st.consent = "no"; persist(); V.close(); refreshButton(); }));
    s.appendChild(row);
    setTimeout(function () { h.setAttribute("tabindex", "-1"); h.focus(); }, 0);
  }

  function showPanel() {
    var V = veil(), s = V.sheet;
    var head = el("div", "row"); head.style.justifyContent = "space-between";
    head.appendChild(el("p", "eyebrow", "nosce"));
    head.appendChild(btn("pill", t("close"), V.close)); s.appendChild(head);
    var h = el("h2", "", t("fbTitle")); s.appendChild(h);
    if (st.consent === "yes" && enabled) {
      s.appendChild(el("p", "lead", t("fbLead")));
      s.appendChild(el("p", "small", t("rating")));
      var rating = null, stars = el("div", "st-stars");
      [1, 2, 3, 4, 5].forEach(function (n) {
        var b = btn("", String(n), function () {
          rating = n; Array.prototype.forEach.call(stars.children, function (c, i) { c.setAttribute("aria-pressed", String(i + 1 === n)); });
        });
        b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", n + " / 5"); stars.appendChild(b);
      });
      s.appendChild(stars);
      var lab = el("label", "small", t("msg")); lab.style.display = "grid"; lab.style.gap = "6px";
      var ta = el("textarea"); ta.maxLength = 4000; lab.appendChild(ta); s.appendChild(lab);
      var msg = el("p", "st-err"); msg.style.color = "var(--soft)"; msg.setAttribute("aria-live", "polite");
      s.appendChild(btn("primary", t("send"), function () {
        if (!rating && !ta.value.trim()) { return; }
        var row = { participant_id: st.pid, rating: rating, message: ta.value.trim().slice(0, 4000) || null, context: (lastState && lastState.view ? lastState.view + ":" + (lastState.current || "") : "").slice(0, 120) };
        st.outbox.push({ table: "feedback", row: row }); persist();
        flush().then(function () { msg.textContent = st.outbox.length ? t("fail") : t("sent"); ta.value = ""; });
      }));
      s.appendChild(msg);
      s.appendChild(el("h3", "", t("dataTitle")));
      s.appendChild(el("p", "small", t("code")));
      s.appendChild(el("p", "st-code", st.pid));
      var dmsg = el("p", "st-err"); dmsg.setAttribute("aria-live", "polite");
      var armed = false;
      var del = btn("ghost warn", t("del"), function () {
        if (!armed) { armed = true; dmsg.textContent = t("delAsk"); return; }
        post("rpc/delete_my_data", { pid: st.pid }).then(function () {
          st = { pid: null, consent: "no", sent: {}, outbox: [] }; persist();
          dmsg.textContent = t("delDone"); del.disabled = true; refreshButton();
        }, function () { dmsg.textContent = t("delFail"); });
      });
      del.style.alignSelf = "flex-start"; s.appendChild(del); s.appendChild(dmsg);
    } else {
      s.appendChild(el("p", "lead", t("noSave")));
      if (enabled) { s.appendChild(btn("primary", t("join"), function () { V.close(); showConsent(); })); }
    }
  }

  var fab = null;
  function refreshButton() {
    if (!fab) { fab = btn("pill st-fab", "", showPanel); document.body.appendChild(fab); }
    fab.textContent = t("fbBtn");
  }

  function start() {
    refreshButton();
    if (enabled && st.consent === null) { showConsent(); }
    flush();
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); } else { start(); }
})();

/* Elkady Working Space Online
 * One static page with two sides, routed by the URL hash:
 *   #/                      teacher: create a class room, copy / share the link
 *   #/beitreten/<roomId>    student: type a name, enter the room
 * No build step, no backend, no keys. The room itself runs on the provider.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ *
   * CONFIG — the only place the brand or the room server is named.
   * Swap `base` and `roomPrefix` for a self-hosted or branded Jitsi and
   * nothing else in the page changes.
   *
   *   meet.ffmuc.net   free, no sign-up for anyone, servers in Germany
   *   meet.jit.si      free, the host must sign in, 95-minute limit
   * ------------------------------------------------------------------ */
  var CONFIG = {
    brand: "Elkady Working Space Online",
    credit: "Erstellt von Ahmed Elkady",
    teacherName: "Ahmed Elkady",
    provider: {
      label: "Freifunk München",
      base: "https://meet.ffmuc.net",
      roomPrefix: "Elkady-Working-Space-Online"
    },
    storageKey: "ews-rooms.v1"
  };

  /* Letters only: the room name is printed on the join screen and Jitsi
   * splits digits apart ("7K2M9Q" becomes "7 K 2 M 9 Q"). */
  var LETTERS = "bcdfghjkmnpqrstvwxz";
  var root = document.getElementById("app");

  /* --- small helpers ------------------------------------------------ */

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function token(len) {
    var out = "";
    var buf = new Uint8Array(len);
    var i;
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(buf);
    } else {
      for (i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
    }
    for (i = 0; i < len; i++) out += LETTERS.charAt(buf[i] % LETTERS.length);
    return out;
  }

  function slugify(name) {
    var map = {
      "ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss",
      "é": "e", "è": "e", "ê": "e", "à": "a", "ç": "c", "ñ": "n"
    };
    var text = String(name || "").toLowerCase().replace(/[äöüßéèêàçñ]/g, function (c) {
      return map[c];
    });
    text = text
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+/, "")
      .slice(0, 20)
      .replace(/-+$/, "");
    return text || "klasse";
  }

  function today() {
    var d = new Date();
    return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate());
  }

  function newRoomId(name) {
    return [CONFIG.provider.roomPrefix, slugify(name), token(8), today()].join("-");
  }

  /* ?lang=en forces the Jitsi interface to English for every visitor, whatever
   * their browser language is. (The config.defaultLanguage hash key is not
   * honoured by the public server; the lang search parameter is.) */
  function roomUrl(roomId) {
    return CONFIG.provider.base.replace(/\/+$/, "") + "/" + encodeURIComponent(roomId) + "?lang=en";
  }

  function appBase() {
    var path = location.pathname.replace(/index\.html?$/i, "");
    if (path.charAt(path.length - 1) !== "/") path += "/";
    return location.origin + path;
  }

  /* Room defaults carried in the URL hash, so they apply to every room this
   * page opens, on any browser language:
   *   - camera off, microphone on at the start
   *   - English interface even when the browser is set to another language
   *   - a Record button in the main toolbar (local recording, saved to the
   *     device), instead of hidden behind the overflow menu
   * These are start values only. If the user switches the camera on, nothing
   * here turns it back off. */
  var ROOM_HASH_CONFIG = [
    "config.startWithVideoMuted=true",
    "config.startWithAudioMuted=false",
    "config.localRecording.enabled=true",
    "config.toolbarButtons=" + encodeURIComponent(JSON.stringify([
      "microphone", "camera", "desktop", "raisehand", "chat", "participants-pane",
      "recording", "tileview", "fullscreen", "hangup",
      "select-background", "settings", "mute-everyone", "security", "invite", "more"
    ]))
  ].join("&");

  function roomHash(displayName) {
    var parts = [];
    if (displayName) {
      parts.push("userInfo.displayName=" + encodeURIComponent('"' + displayName + '"'));
    }
    return "#" + parts.concat(ROOM_HASH_CONFIG).join("&");
  }

  /* The teacher's own way in: the room itself, with his name filled in, so he
   * is first in and holds the moderator role. */
  function teacherUrl(roomId) {
    // Note: ffmuc ignores config.prejoinConfig.enabled from the URL hash, so his
    // own entry still passes Jitsi's prejoin with the name already filled in.
    return roomUrl(roomId) + roomHash(CONFIG.teacherName);
  }

  function joinUrl(roomId) {
    return appBase() + "#/beitreten/" + encodeURIComponent(roomId);
  }

  function whatsappUrl(room) {
    var text =
      "حصة " + room.name + " — " + CONFIG.brand + "\n" +
      joinUrl(room.id) + "\n" +
      "دخول من غير حساب: اكتب اسمك بس.";
    return "https://wa.me/?text=" + encodeURIComponent(text);
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function stamp(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
  }

  /* "Elkady-Working-Space-Online-a1-montag-gnvfwj-261211" -> "A1 Montag" */
  function roomLabel(roomId) {
    var parts = String(roomId).split("-");
    var rest = parts.slice(String(CONFIG.provider.roomPrefix).split("-").length);
    if (rest.length > 2) rest = rest.slice(0, -2);
    var words = rest.filter(Boolean).map(function (w) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
    return words.join(" ") || CONFIG.brand;
  }

  function readRooms() {
    try {
      var raw = window.localStorage.getItem(CONFIG.storageKey);
      var data = raw ? JSON.parse(raw) : null;
      if (data && Object.prototype.toString.call(data.rooms) === "[object Array]") {
        return data.rooms.filter(function (room) {
          return room && typeof room.id === "string" && room.id;
        });
      }
    } catch (e) {}
    return [];
  }

  function writeRooms(rooms) {
    try {
      window.localStorage.setItem(CONFIG.storageKey, JSON.stringify({ v: 1, rooms: rooms }));
    } catch (e) {}
  }

  function copyText(text, done) {
    var legacy = function () {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.top = "0";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      if (area.setSelectionRange) area.setSelectionRange(0, text.length);
      try {
        document.execCommand("copy");
      } catch (e) {}
      document.body.removeChild(area);
      done();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, legacy);
    } else {
      legacy();
    }
  }

  function mark() {
    return (
      '<svg class="brand-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<rect x="1.5" y="1.5" width="45" height="45" rx="12" fill="#14110f"/>' +
      '<rect x="9" y="15" width="22" height="16" rx="3" fill="none" stroke="#c9a227" stroke-width="1.6"/>' +
      '<path d="M31 20.5l7-3.5v12l-7-3.5z" fill="none" stroke="#c9a227" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="13.5" cy="19.5" r="1.7" fill="#c8102e"/>' +
      '<path d="M9 35.5h30" stroke="#c9a227" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>' +
      "</svg>"
    );
  }

  function header() {
    return (
      '<header class="brand">' +
      mark() +
      '<span class="brand-flag" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="brand-credit">' + esc(CONFIG.credit) + "</span>" +
      "</header>" +
      '<div class="stripe" aria-hidden="true"><i></i><i></i><i></i></div>'
    );
  }

  function footer() {
    return (
      "<footer>" +
      "الغرف بتفتح على سيرفر " + esc(CONFIG.provider.label) + " المجاني (Jitsi)، من غير حساب للمدرس ولا للطالب. " +
      "لو حبيت بعدين سيرفر باسمك، بيتغير من مكان واحد في الكود." +
      "</footer>"
    );
  }

  /* --- teacher side ------------------------------------------------- */

  var FEATURES = [
    "Camera",
    "Microphone",
    "Share screen",
    "Chat to everyone",
    "Participant list",
    "Raise hand",
    "Mute all",
    "Recording"
  ];

  var teacherUi = { name: "", copied: "", confirming: "", error: "" };

  /* Our own screen recorder. Independent of the room: it captures the screen
   * and the microphone in the browser and saves a .webm on this device. */
  var rec = {
    active: false,
    starting: false,
    mode: "",
    roomUrl: "",
    pipWin: null,
    pipPanel: null,
    savedName: "",
    pipError: "",
    startedAt: 0,
    error: "",
    recorder: null,
    chunks: [],
    display: null,
    mic: null,
    audioCtx: null,
    timer: null
  };

  function roomCard(room) {  };

  function roomCard(room) {
    var id = esc(room.id);
    var link = joinUrl(room.id);
    var direct = roomUrl(room.id);
    var extra = "";

    if (teacherUi.confirming === "rotate:" + room.id) {
      extra =
        '<div class="confirm">' +
        "<p dir=\"auto\">New link for this class? The old link stops working.</p>" +
        '<div class="row">' +
        '<button type="button" class="btn btn-primary" data-action="rotate-yes" data-id="' + id + '">Yes, new link</button>' +
        '<button type="button" class="btn" data-action="cancel">Cancel</button>' +
        "</div></div>";
    } else if (teacherUi.confirming === "delete:" + room.id) {
      extra =
        '<div class="confirm">' +
        "<p dir=\"auto\">Delete this class? The room stays on the server, only this entry goes away.</p>" +
        '<div class="row">' +
        '<button type="button" class="btn btn-danger" data-action="delete-yes" data-id="' + id + '">Yes, delete</button>' +
        '<button type="button" class="btn" data-action="cancel">Cancel</button>' +
        "</div></div>";
    }

    return (
      '<article class="room">' +
      '<div class="room-head">' +
      '<h3 class="room-name">' + esc(room.name) + "</h3>" +
      '<span class="room-date">since ' + esc(stamp(room.createdAt)) + "</span>" +
      "</div>" +
      '<a class="link" href="' + esc(link) + '" dir="ltr">' + esc(link) + "</a>" +
      '<div class="row row-main">' +
      '<button type="button" class="btn btn-primary" data-action="copy" data-id="' + id + '">' +
      (teacherUi.copied === room.id ? "Link copied \u2713" : "Copy link") +
      "</button>" +
      '<a class="btn btn-wa" href="' + esc(whatsappUrl(room)) + '" target="_blank" rel="noopener noreferrer">WhatsApp</a>' +
      "</div>" +
      '<div class="row row-more">' +
      '<a class="btn" href="' + esc(teacherUrl(room.id)) + '" target="_blank" rel="noopener noreferrer">Open room</a>' +
      '<button type="button" class="btn" data-action="rotate" data-id="' + id + '">New link</button>' +
      '<button type="button" class="btn btn-quiet" data-action="delete" data-id="' + id + '">Delete</button>' +
      "</div>" +
      '<p class="direct" dir="ltr"><span>Without this page:</span> <a href="' + esc(direct) + '" target="_blank" rel="noopener noreferrer">' + esc(direct) + "</a></p>" +
      extra +
      "</article>"
    );
  }

  /* One primary action: record the screen and land in the class. */
  function classCard() {
    if (rec.active || rec.starting) return recordingConsole();
    ensureDefaultRoom();
    return (
      '<section class="card card-accent">' +
      '<button type="button" class="btn btn-primary btn-wide btn-big" data-action="class-start">Start class &amp; record</button>' +
      '<p class="hint-line" dir="ltr">One press: your screen and your voice start recording, and the class opens in a new tab. ' +
      "The room's own Record &amp; Transcribe records only the participants, never your screen. This button records your screen, " +
      'so the document you open is in the video.</p>' +
      '<div class="row row-more">' +
      '<button type="button" class="btn" data-action="enter-default">Open my room only</button>' +
      '<button type="button" class="btn btn-quiet" data-action="rec-start">Record screen only</button>' +
      "</div>" +
      '<p class="hint-line" dir="ltr">One press records your screen and your voice, and puts the Stop button in a small window that stays on top. ' +
      'Press "Open the class" there and you are in the room, with Stop still in reach.</p>' +
      (rec.savedName ? '<p class="hint-line" dir="ltr">Saved: ' + esc(rec.savedName) + "</p>" : "") +
      (rec.error ? '<p class="error" dir="ltr">' + esc(rec.error) + "</p>" : "") +
      "</section>"
    );
  }

  function recordingConsole() {
    var live = rec.active;
    var out = ['<section class="card card-accent rec-card">'];
    if (live) {
      out.push('<p class="rec-live" dir="ltr"><span class="rec-dot" aria-hidden="true"></span>Recording <b data-rec-timer>' +
        clock(rec.startedAt) + "</b></p>");
    } else {
      out.push('<p class="rec-live" dir="ltr" style="color:#6b625c">Starting the recording\u2026</p>');
    }
    out.push('<button type="button" class="btn btn-danger btn-wide btn-big" data-action="rec-stop"' +
      (live ? "" : " disabled") + ">Stop recording</button>");
    if (live) {
      out.push('<p class="hint-line" dir="ltr">' +
        (rec.mode === "class"
          ? "The class is open in the other tab. Keep this page open: closing it ends the recording."
          : "Keep this page open: closing it ends the recording.") +
        "</p>");
      out.push('<div class="row row-more">' +
        (rec.mode === "class" && rec.roomUrl
          ? '<a class="btn" href="' + esc(rec.roomUrl) + '" target="_blank" rel="noopener noreferrer">Open the class</a>'
          : "") +
        (stopPanelDoc()
          ? ""
          : '<button type="button" class="btn" data-action="rec-float">Show floating Stop button</button>') +
        "</div>");
      if (!stopPanelDoc()) {
        out.push('<p class="hint-line" dir="ltr">The floating Stop window did not open' +
          (rec.pipError ? " (" + esc(rec.pipError) + ")" : "") +
          ". Use the Stop button above, or press Show floating Stop button.</p>");
      }
    }
    if (rec.error) out.push('<p class="error" dir="ltr">' + esc(rec.error) + "</p>");
    out.push("</section>");
    return out.join("");
  }

  function renderTeacher() {
    var rooms = readRooms();
    root.innerHTML =
      header() +
      '<p class="kicker">Classroom</p>' +
      '<h1 class="title">' + esc(CONFIG.brand) + "</h1>" +
      '<p class="lead">لكل فصل غرفة بلينك ثابت: تاخده، تبعته على واتساب، والطلبة يدخلوا من غير حساب.</p>' +
      classCard() +
      '<details class="named">' +
      "<summary>Name a class (optional)</summary>" +
      '<form data-form="create">' +
      '<label class="field" for="class-name">Class or group</label>' +
      '<div class="row">' +
      '<input id="class-name" name="name" type="text" autocomplete="off" placeholder="e.g. A1 Monday" value="' + esc(teacherUi.name) + '">' +
      '<button type="submit" class="btn btn-primary">Create room</button>' +
      "</div>" +
      (teacherUi.error ? '<p class="error">' + esc(teacherUi.error) + "</p>" : "") +
      "</form></details>" +
      '<div class="rooms">' +
      (rooms.length ? rooms.map(roomCard).join("") : '<p class="empty" dir="ltr">No class yet. Press Open my room, or name a class if you want a separate link.</p>') +
      "</div>" +
      '<ul class="chips">' +
      FEATURES.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") +
      "</ul>" +
      '<h2 class="section-title">How it works</h2>' +
      '<ol class="steps">' +
      "<li>اعمل الفصل مرة واحدة. اللينك بيفضل ثابت لنفس الفصل، مش بيتغير كل حصة.</li>" +
      "<li>افتح اللينك <b>انت الأول</b> قبل الحصة: أول واحد يدخل الغرفة بيبقى المشرف (moderator)، فيقدر يعمل كتم للكل، ويقفل الميكات، ويبدأ التسجيل، ويحمي الغرفة بكلمة سر أو lobby.</li>" +
      "<li>الطلبة بيدخلوا من غير أي حساب: بيكتبوا اسمهم وبس.</li>" +
      "<li>الإعلان لكل الفصل: من الشات جوه الغرفة، الرسالة بتروح للكل.</li>" +
      "<li>التسجيل: من جوه الغرفة، من قائمة ⋮ ← Aufnehmen. على كروم على اللابتوب بيعمل تسجيل محلي (ملف webm) بيتحفظ على جهازك، والطلبة بيشوفوا إن التسجيل شغال.</li>" +
      "<li>مشاركة الشاشة من زرار الشاشة في الشريط السفلي، ومن نفس المكان الكاميرا والميك.</li>" +
      "</ol>" +
      footer();

    var input = root.querySelector("#class-name");
    if (input && teacherUi.focusName) {
      input.focus();
      teacherUi.focusName = false;
    }
  }

  /* --- student side ------------------------------------------------- */

  function renderJoin(roomId) {
    if (!roomId) {
      root.innerHTML =
        header() +
        '<p class="kicker">Join</p>' +
        '<h1 class="title">' + esc(CONFIG.brand) + "</h1>" +
        '<p class="lead">اللينك ناقص. الصق لينك الحصة كامل من واتساب، أو اكتب اسم الغرفة تحت.</p>' +
        '<section class="card"><form data-form="join-id">' +
        '<label class="field" for="room-id">Room link or room name</label>' +
        '<div class="row"><input id="room-id" name="room" type="text" dir="ltr" autocomplete="off" placeholder="https://…">' +
        '<button type="submit" class="btn btn-primary">Continue</button></div>' +
        "</form></section>" +
        footer();
      return;
    }

    root.innerHTML =
      header() +
      '<p class="kicker">Join</p>' +
      '<h1 class="title">' + esc(CONFIG.brand) + "</h1>" +
      '<section class="join-card">' +
      "<p class=\"lead\">You are joining:</p>" +
      '<p class="join-room">' + esc(roomLabel(roomId)) + "</p>" +
      '<form class="join-form" data-form="join">' +
      '<label class="field" for="join-name">Your name</label>' +
      '<input id="join-name" name="name" type="text" autocomplete="name" placeholder="e.g. Mariam" value="">' +
      '<button type="submit" class="btn btn-primary">Join</button>' +
      "</form>" +
      '<p class="or">or <a href="' + esc(roomUrl(roomId) + roomHash("")) + '">join without a name</a></p>' +
      '<p class="hint">مفيش حساب ولا تسجيل. اكتب اسمك بس، وبعدها هتشوف الكاميرا والميك قبل ما تدخل. لو الصفحة مش فاتحة، افتح اللينك من كروم.</p>' +
      "</section>" +
      footer();
  }

  /* --- router and events -------------------------------------------- */

  function currentRoute() {
    var hash = (location.hash || "").replace(/^#/, "");
    var match = /^\/?beitreten\/([A-Za-z0-9_-]{2,120})\/?$/.exec(hash);
    if (match) return { view: "join", roomId: match[1] };
    if (/^\/?beitreten\/?$/.test(hash)) return { view: "join", roomId: "" };
    return { view: "teacher" };
  }

  function render() {
    var route = currentRoute();
    if (route.view === "join") renderJoin(route.roomId);
    else renderTeacher();
    window.scrollTo(0, 0);
  }

  function clock(startedAt) {
    var total = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    var m = Math.floor(total / 60);
    var sec = total % 60;
    return pad(m) + ":" + pad(sec);
  }

  function pickMimeType() {
    var options = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm;codecs=vp8",
      "video/webm"
    ];
    for (var i = 0; i < options.length; i++) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(options[i])) {
        return options[i];
      }
    }
    return "";
  }

  function recFail(message) {
    rec.error = message;
    rec.active = false;
    rec.starting = false;
    closeStopPanel();
    render();
  }

  function canRecord() {
    if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) return true;
    recFail("This browser cannot record the screen. Open the page in Chrome or Edge on a computer.");
    return false;
  }

  /* --- the floating Stop control ------------------------------------ *
   * The class runs in its own tab, so the Stop button has to stay
   * reachable from there. The teacher page stays open as the console, and
   * on top of that we open a small always-on-top window with the timer and
   * one big Stop button: Document Picture-in-Picture where the browser has
   * it (Chrome and Edge), a small popup window otherwise. */

  function stopPanelDoc() {
    return rec.pipWin && !rec.pipWin.closed ? rec.pipWin : null;
  }

  function buildStopPanel(win) {
    var doc = win.document;
    try { doc.title = "Recording"; } catch (e) {}
    doc.body.innerHTML = "";
    doc.body.style.cssText =
      "margin:0;background:#14110f;color:#fff;font:16px -apple-system,system-ui,'Segoe UI',sans-serif";
    var box = doc.createElement("div");
    box.style.cssText = "display:flex;flex-direction:column;gap:9px;padding:12px 14px";
    box.innerHTML =
      '<div dir="ltr" style="display:flex;align-items:center;gap:8px;font-size:14px;opacity:.85">' +
      '<span style="width:10px;height:10px;border-radius:50%;background:#e5484d"></span>Recording <b data-rec-timer>00:00</b></div>' +
      '<button type="button" data-pip-class style="font:600 15px -apple-system,system-ui,sans-serif;padding:9px;border:1px solid #4a423c;border-radius:10px;background:#241f1b;color:#fff;cursor:pointer">Open the class</button>' +
      '<button type="button" data-pip-stop style="font:600 17px -apple-system,system-ui,sans-serif;padding:11px;border:0;border-radius:10px;background:#e5484d;color:#fff;cursor:pointer">Stop recording</button>' +
      '<div dir="ltr" style="font-size:12px;opacity:.6">Keep this window open until you press Stop.</div>';
    doc.body.appendChild(box);
    box.querySelector("[data-pip-stop]").addEventListener("click", function () {
      stopScreenRecording();
    });
    box.querySelector("[data-pip-class]").addEventListener("click", function () {
      openClassTab(true);
    });
    rec.pipPanel = box;
    updateTimers();
  }

  function requestStopPanel() {
    if (stopPanelDoc()) return;
    var api = window.documentPictureInPicture;
    if (api && api.requestWindow) {
      try {
        api.requestWindow({ width: 330, height: 150 }).then(function (win) {
          if (!rec.active && !rec.starting) { try { win.close(); } catch (e) {} return; }
          rec.pipWin = win;
          buildStopPanel(win);
          win.addEventListener("pagehide", function () {
            rec.pipWin = null;
            rec.pipPanel = null;
            if (rec.active) render();
          });
          render();
        }, function (err) {
          rec.pipError = (err && err.name) || "blocked";
          openStopPopup();
          render();
        });
        return;
      } catch (e) {}
    }
    openStopPopup();
  }

  function openStopPopup() {
    if (stopPanelDoc()) return;
    var win = null;
    try { win = window.open("", "elkady-recorder", "width=330,height=180"); } catch (e) { win = null; }
    if (!win) {
      rec.pipError = rec.pipError || "popup blocked";
      return;
    }
    rec.pipWin = win;
    rec.pipError = "";
    buildStopPanel(win);
  }

  function closeStopPanel() {
    var win = rec.pipWin;
    rec.pipWin = null;
    rec.pipPanel = null;
    if (win && !win.closed) { try { win.close(); } catch (e) {} }
  }

  function updateTimers() {
    var text = clock(rec.startedAt);
    var list = document.querySelectorAll("[data-rec-timer]");
    var i;
    for (i = 0; i < list.length; i++) list[i].textContent = text;
    var win = stopPanelDoc();
    if (win) {
      try {
        var inner = win.document.querySelectorAll("[data-rec-timer]");
        for (i = 0; i < inner.length; i++) inner[i].textContent = text;
      } catch (e) {}
    }
  }

  function flashStopPanel(name) {
    var win = stopPanelDoc();
    if (!win) return;
    try {
      win.document.body.innerHTML =
        '<div dir="ltr" style="padding:16px;font:15px -apple-system,system-ui,sans-serif;color:#fff;background:#14110f">' +
        (name ? "Saved \u2713" : "Nothing was saved.") +
        (name ? '<div style="opacity:.65;font-size:12px;margin-top:6px;word-break:break-all">' + esc(name) + "</div>" : "") +
        "</div>";
    } catch (e) {}
    rec.pipPanel = null;
    window.setTimeout(function () { closeStopPanel(); }, 2500);
  }

  /* --- recording ---------------------------------------------------- */

  function startScreenRecording() {
    if (rec.active || rec.starting) return;
    rec.error = "";
    rec.savedName = "";
    if (!canRecord()) return;
    rec.starting = true;
    rec.mode = "screen";
    rec.roomUrl = "";
    render();
    requestStopPanel();
    captureScreen(function () { render(); });
  }

  /* One press: record the screen, then land in his own room. The room opens
   * in its own tab first, from this click, because a window opened after an
   * await would be blocked; it is filled in once the recording is running. */
  function startClassRecording(btn) {
    if (rec.active || rec.starting) return;
    rec.error = "";
    rec.savedName = "";
    rec.mode = "class";
    if (!canRecord()) return;
    var room = ensureDefaultRoom();
    rec.roomUrl = teacherUrl(room.id);
    rec.starting = true;
    // One press gives the page one user gesture. It goes to the floating Stop
    // window, because that is the control he needs while the class runs; the
    // class tab opens from that window's own button.
    requestStopPanel();
    render();
    captureScreen(function () {
      openClassTab(false);
      render();
    });
  }

  /* The class in its own tab. Called from the floating window's button, so it
   * carries that click. */
  function openClassTab(force) {
    if (!rec.roomUrl) return false;
    var win = null;
    try { win = window.open(rec.roomUrl, "elkady-class"); } catch (e) { win = null; }
    if (win) { try { win.focus(); } catch (e) {} return true; }
    return false;
  }

  function captureScreen(onStarted) {
    var displayOptions = { video: { frameRate: 30 }, audio: true };
    navigator.mediaDevices.getDisplayMedia(displayOptions).then(function (display) {
      rec.display = display;
      // The microphone is separate from the screen capture; a refusal is not fatal.
      return navigator.mediaDevices.getUserMedia({ audio: true, video: false })
        .then(function (mic) { rec.mic = mic; }, function () { rec.mic = null; })
        .then(function () {
          var started = beginRecording(display);
          rec.starting = false;
          if (!started) {
            closeStopPanel();
            render();
            return;
          }
          if (onStarted) onStarted();
        });
    }).catch(function (err) {
      rec.starting = false;
      closeStopPanel();
      if (err && err.name === "NotAllowedError") {
        recFail("Screen recording was cancelled, so nothing was recorded. Press the button again and pick a screen.");
      } else {
        recFail("The screen could not be captured: " + ((err && err.name) || "unknown error"));
      }
    });
  }

  function beginRecording(display) {
    var tracks = display.getVideoTracks().slice();
    var mixed = [];
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        var ctx = new Ctx();
        rec.audioCtx = ctx;
        var dest = ctx.createMediaStreamDestination();
        if (display.getAudioTracks().length) {
          ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest);
        }
        if (rec.mic && rec.mic.getAudioTracks().length) {
          ctx.createMediaStreamSource(rec.mic).connect(dest);
        }
        mixed = dest.stream.getAudioTracks();
      }
    } catch (e) {
      mixed = [];
    }
    if (!mixed.length) {
      // No AudioContext: fall back to the raw microphone track.
      if (rec.mic && rec.mic.getAudioTracks().length) mixed = rec.mic.getAudioTracks().slice();
    }
    tracks = tracks.concat(mixed);
    var stream = new MediaStream(tracks);
    var mime = pickMimeType();
    var options = mime ? { mimeType: mime, videoBitsPerSecond: 2500000 } : {};
    try {
      rec.recorder = new MediaRecorder(stream, options);
    } catch (e) {
      rec.error = "Recording could not start in this browser.";
      return false;
    }
    rec.chunks = [];
    rec.recorder.ondataavailable = function (event) {
      if (event.data && event.data.size) rec.chunks.push(event.data);
    };
    rec.recorder.onstop = function () { finishRecording(); };
    // Stopping the share from Chrome's own bar ends the recording too.
    display.getVideoTracks()[0].addEventListener("ended", stopScreenRecording);
    rec.recorder.start(1000);
    rec.active = true;
    rec.startedAt = Date.now();
    if (rec.timer) window.clearInterval(rec.timer);
    rec.timer = window.setInterval(updateTimers, 1000);
    updateTimers();
    return true;
  }

  function stopScreenRecording() {
    if (rec.recorder && rec.recorder.state !== "inactive") {
      rec.recorder.stop();
    } else if (rec.active) {
      finishRecording();
    }
  }

  function finishRecording() {
    var blob = new Blob(rec.chunks, { type: "video/webm" });
    rec.chunks = [];
    releaseRecorderStreams();
    rec.active = false;
    rec.starting = false;
    rec.savedName = "";
    if (rec.timer) { window.clearInterval(rec.timer); rec.timer = null; }
    if (blob.size) {
      var d = new Date();
      var name = "elkady-lesson-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" +
        pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + ".webm";
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      teacherUi.error = "";
      rec.error = "";
      rec.savedName = name;
    } else {
      rec.error = "Nothing was recorded. Try again and let it run for a few seconds.";
    }
    flashStopPanel(rec.savedName);
    render();
  }

  function releaseRecorderStreams() {
    if (rec.display) { rec.display.getTracks().forEach(function (t) { t.stop(); }); rec.display = null; }
    if (rec.mic) { rec.mic.getTracks().forEach(function (t) { t.stop(); }); rec.mic = null; }
    if (rec.audioCtx) { try { rec.audioCtx.close(); } catch (e) {} rec.audioCtx = null; }
    rec.recorder = null;
  }

  /* The one room he opens with a single press. Its id is stored on this device
   * so later presses reuse it and the student link never changes. */
  function defaultRoomId() {
    try { return localStorage.getItem("ews-default.v1") || ""; } catch (e) { return ""; }
  }

  function setDefaultRoomId(id) {
    try { localStorage.setItem("ews-default.v1", id); } catch (e) {}
  }

  function defaultRoom() {
    var id = defaultRoomId();
    if (!id) return null;
    var rooms = readRooms();
    return rooms.filter(function (room) { return room.id === id; })[0] || null;
  }

  function ensureDefaultRoom() {
    var room = defaultRoom();
    if (room) return room;
    var now = new Date().toISOString();
    var rooms = readRooms();
    room = {
      id: newRoomId("My room"),
      name: "My room",
      createdAt: now,
      updatedAt: now,
      isDefault: true
    };
    rooms.unshift(room);
    writeRooms(rooms);
    setDefaultRoomId(room.id);
    return room;
  }

  function openDefaultRoom() {
    var room = ensureDefaultRoom();
    enterRoom(room.id, CONFIG.teacherName);
  }

  function createRoom(name) {
    var clean = String(name || "").replace(/\s+/g, " ").trim();
    if (!clean) {
      teacherUi.error = "Please enter a class name.";
      render();
      return;
    }
    if (clean.length > 60) clean = clean.slice(0, 60);
    var rooms = readRooms();
    var now = new Date().toISOString();
    rooms.unshift({ id: newRoomId(clean), name: clean, createdAt: now, updatedAt: now });
    writeRooms(rooms);
    teacherUi.name = "";
    teacherUi.error = "";
    teacherUi.confirming = "";
    render();
  }

  function enterRoom(roomId, name) {
    var clean = String(name || "").replace(/["\\\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
    location.href = roomUrl(roomId) + roomHash(clean);
  }

  document.addEventListener("submit", function (event) {
    var form = event.target;
    if (!form || !form.getAttribute) return;
    var kind = form.getAttribute("data-form");
    if (!kind) return;
    event.preventDefault();
    var field = form.querySelector("input[name]");
    var value = field ? field.value : "";

    if (kind === "create") {
      createRoom(value);
      return;
    }
    if (kind === "join") {
      enterRoom(currentRoute().roomId, value);
      return;
    }
    if (kind === "join-id") {
      var raw = String(value || "").trim();
      var fromUrl = /beitreten\/([A-Za-z0-9_-]{2,120})/.exec(raw);
      var roomId = fromUrl ? fromUrl[1] : raw.replace(/^.*\//, "").replace(/[^A-Za-z0-9_-]/g, "");
      if (roomId) location.hash = "#/beitreten/" + encodeURIComponent(roomId);
    }
  });

  document.addEventListener("input", function (event) {
    if (event.target && event.target.id === "class-name") teacherUi.name = event.target.value;
  });

  document.addEventListener("click", function (event) {
    var node = event.target;
    var btn = node && node.closest ? node.closest("[data-action]") : null;
    if (!btn) return;
    var action = btn.getAttribute("data-action");
    var id = btn.getAttribute("data-id") || "";
    var rooms = readRooms();
    var room = rooms.filter(function (item) { return item.id === id; })[0];

    if (action === "cancel") {
      teacherUi.confirming = "";
      render();
      return;
    }
    if (action === "enter-default") {
      openDefaultRoom();
      return;
    }
    if (action === "class-start") {
      startClassRecording(btn);
      return;
    }
    if (action === "rec-float") {
      requestStopPanel();
      render();
      return;
    }
    if (action === "rec-start") {
      startScreenRecording();
      return;
    }
    if (action === "rec-stop") {
      stopScreenRecording();
      return;
    }
    if (!room) return;

    if (action === "copy") {
      copyText(joinUrl(room.id), function () {
        teacherUi.copied = room.id;
        render();
        window.setTimeout(function () {
          if (teacherUi.copied === room.id) {
            teacherUi.copied = "";
            render();
          }
        }, 2600);
      });
      return;
    }
    if (action === "rotate") {
      teacherUi.confirming = "rotate:" + room.id;
      render();
      return;
    }
    if (action === "rotate-yes") {
      writeRooms(rooms.map(function (item) {
        if (item.id !== room.id) return item;
        return {
          id: newRoomId(item.name),
          name: item.name,
          createdAt: item.createdAt,
          updatedAt: new Date().toISOString()
        };
      }));
      teacherUi.confirming = "";
      render();
      return;
    }
    if (action === "delete") {
      teacherUi.confirming = "delete:" + room.id;
      render();
      return;
    }
    if (action === "delete-yes") {
      writeRooms(rooms.filter(function (item) { return item.id !== room.id; }));
      if (defaultRoomId() === room.id) setDefaultRoomId("");
      teacherUi.confirming = "";
      render();
    }
  });

  window.addEventListener("beforeunload", function (event) {
    if (!rec.active) return;
    event.preventDefault();
    event.returnValue = "";
  });

  window.addEventListener("hashchange", render);
  document.title = CONFIG.brand;
  render();
})();

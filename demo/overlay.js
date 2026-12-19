// Visual aids for the recorded walkthrough, injected by demo/record.ts into every page (never part
// of the product). Everything lives in one layer attached to <html>, outside <body>, so zooming the
// page leaves the cursor and spotlight untouched. Exposed as window.__demo.
//
// Captions are not drawn here. The page is recorded in a viewport shorter than the frame, and
// demo/assemble.ts sets each caption in the band reserved below it, so a caption never covers the
// UI being shown. caption() only keeps the text, for record.ts to time.
(() => {
  if (window.__demo) return;
  const BRAND = "#164c40";
  const EASE = "cubic-bezier(.45,.05,.25,1)";
  const KEY = "esg-demo-cursor";
  let layer, cursor, ripple, spot, sheet, capText = "";
  // The element under the spotlight: measured again on every frame, so the spotlight stays on it when the page moves.
  let held = null, heldPad = 8, heldAt = "";

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const vw = () => window.innerWidth;
  const vh = () => window.innerHeight;

  function ensure() {
    if (layer && layer.isConnected) return;
    // Steadier frames: the app's own transitions and animations are switched off while recording.
    const still = document.createElement("style");
    still.textContent = "body *, body *::before, body *::after { transition-duration: 0s !important; transition-delay: 0s !important; " +
      "animation-duration: 0s !important; animation-delay: 0s !important; scroll-behavior: auto !important; } nextjs-portal { display: none !important; }";
    document.head.appendChild(still);

    layer = document.createElement("div");
    layer.id = "demo-overlay";
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    document.documentElement.appendChild(layer);

    sheet = document.createElement("div");
    sheet.style.cssText = "position:fixed;inset:0;opacity:0;visibility:hidden;background:#26332f;transition:opacity 260ms ease;overflow:hidden;";
    layer.appendChild(sheet);

    spot = document.createElement("div");
    spot.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;opacity:0;border-radius:6px;` +
      `box-shadow:0 0 0 2px ${BRAND},0 0 0 5px rgba(255,255,255,.85),0 0 0 100vmax rgba(6,27,23,.30);` +
      `transition:left 320ms ${EASE},top 320ms ${EASE},width 320ms ${EASE},height 320ms ${EASE},opacity 260ms ease;`;
    layer.appendChild(spot);

    ripple = document.createElement("div");
    ripple.style.cssText = `position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;` +
      `border:3px solid ${BRAND};opacity:0;transform:scale(.2);`;
    layer.appendChild(ripple);

    cursor = document.createElement("div");
    cursor.innerHTML = `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 19.5 13l-7 1.2 4 7.4-3 1.6-4-7.5L4.4 21z" ` +
      `fill="#fff" stroke="#14201c" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    cursor.style.cssText = `position:fixed;left:0;top:0;width:30px;height:30px;margin:-3px 0 0 -4px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));` +
      `transition:transform 600ms ${EASE};will-change:transform;`;
    layer.appendChild(cursor);
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null") || { x: vw() * 0.62, y: vh() * 0.55 };
    pos = saved;
    cursor.style.transition = "none";
    cursor.style.transform = `translate(${saved.x}px, ${saved.y}px)`;
    void cursor.offsetWidth;
    cursor.style.transition = `transform 600ms ${EASE}`;
  }

  let pos = { x: 0, y: 0 };

  async function moveTo(x, y, ms = 600) {
    ensure();
    const d = Math.hypot(x - pos.x, y - pos.y);
    const t = d < 4 ? 0 : Math.round(Math.min(ms, 280 + d * 0.55));
    cursor.style.transition = `transform ${t}ms ${EASE}`;
    cursor.style.transform = `translate(${x}px, ${y}px)`;
    pos = { x, y };
    sessionStorage.setItem(KEY, JSON.stringify(pos));
    await sleep(t + 40);
  }

  async function click() {
    ensure();
    ripple.style.transition = "none";
    ripple.style.left = `${pos.x}px`;
    ripple.style.top = `${pos.y}px`;
    ripple.style.opacity = ".9";
    ripple.style.transform = "scale(.2)";
    void ripple.offsetWidth;
    ripple.style.transition = "transform 480ms ease-out, opacity 480ms ease-out";
    ripple.style.transform = "scale(1.25)";
    ripple.style.opacity = "0";
    cursor.animate([{ scale: 1 }, { scale: 0.82 }, { scale: 1 }], { duration: 220 });
    await sleep(160);
  }

  /** The box to draw around r, kept inside the window so its edge is always seen. */
  function around(r, pad) {
    const x = Math.max(6, r.x - pad), y = Math.max(6, r.y - pad);
    return { x, y, w: Math.min(vw() - 6, r.x + r.width + pad) - x, h: Math.min(vh() - 6, r.y + r.height + pad) - y };
  }

  function follow() {
    if (!held) return;
    if (!held.isConnected) { held = null; spot.style.opacity = "0"; return; }
    const q = around(held.getBoundingClientRect(), heldPad), at = [q.x, q.y, q.w, q.h].map(Math.round).join();
    if (at !== heldAt) {
      heldAt = at;
      spot.style.transition = "opacity 260ms ease";
      spot.style.left = `${q.x}px`; spot.style.top = `${q.y}px`; spot.style.width = `${q.w}px`; spot.style.height = `${q.h}px`;
    }
    requestAnimationFrame(follow);
  }

  /** Spotlight an element, and stay on it. */
  async function hold(el, pad = 8) {
    const r = el.getBoundingClientRect();
    highlight(r, pad);
    const q = around(r, pad);
    heldAt = [q.x, q.y, q.w, q.h].map(Math.round).join();
    await sleep(340); // let it glide there first
    held = el; heldPad = pad;
    requestAnimationFrame(follow);
  }

  function highlight(r, pad = 8) {
    ensure();
    held = null;
    if (!r) {
      spot.style.opacity = "0";
      return;
    }
    const spotRect = around(r, pad);
    const fresh = spot.style.opacity === "0" || !spot.style.opacity;
    if (fresh) spot.style.transition = "opacity 260ms ease";
    spot.style.left = `${spotRect.x}px`;
    spot.style.top = `${spotRect.y}px`;
    spot.style.width = `${spotRect.w}px`;
    spot.style.height = `${spotRect.h}px`;
    void spot.offsetWidth;
    spot.style.transition = `left 320ms ${EASE},top 320ms ${EASE},width 320ms ${EASE},height 320ms ${EASE},opacity 260ms ease`;
    spot.style.opacity = "1";
  }

  /** The beat's caption: kept for record.ts, which times it; assemble.ts draws it in the band below the page. */
  function caption(text) {
    capText = text || "";
  }

  /** Zoom the page so the region is `scale` times larger, kept on screen. */
  async function zoom(r, scale = 1.4, ms = 500) {
    ensure();
    const b = document.body, sx = window.scrollX, sy = window.scrollY, W = vw(), H = vh(), m = 28;
    scale = Math.min(scale, (W - 2 * m) / r.width, (H - 2 * m) / r.height); // never larger than the window
    if (scale < 1.06) return;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const zw = r.width * scale, zh = r.height * scale;
    let tx = zw > W - 2 * m ? W / 2 : Math.min(Math.max(cx, zw / 2 + m), W - zw / 2 - m);
    let ty = zh > H - 2 * m ? H / 2 : Math.min(Math.max(cy, zh / 2 + m), H - zh / 2 - m);
    let ox = tx + sx - scale * (cx + sx), oy = ty + sy - scale * (cy + sy);
    const dw = document.documentElement.scrollWidth, dh = document.documentElement.scrollHeight;
    ox = Math.min(ox, sx); oy = Math.min(oy, sy);
    ox = Math.max(ox, W + sx - scale * dw); oy = Math.max(oy, H + sy - scale * dh);
    b.style.transformOrigin = "0 0";
    b.style.transition = `transform ${ms}ms ${EASE}`;
    b.style.transform = `translate(${ox}px, ${oy}px) scale(${scale})`;
    await sleep(ms + 30);
  }

  async function unzoom(ms = 450) {
    const b = document.body;
    if (!b.style.transform) return;
    b.style.transition = `transform ${ms}ms ${EASE}`;
    b.style.transform = "";
    await sleep(ms + 30);
    b.style.transition = "";
  }

  function scroller(el) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
    }
    return null;
  }

  function eased(get, set, to, ms) {
    return new Promise((res) => {
      const from = get(), d = to - from, t0 = performance.now();
      if (Math.abs(d) < 2) return res();
      const f = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        set(from + d * e);
        p < 1 ? requestAnimationFrame(f) : res();
      };
      requestAnimationFrame(f);
    });
  }

  /** Scroll the element into a comfortable place (upper middle), smoothly. Does nothing if it is already there. */
  async function reveal(el, where = 0.38) {
    const box = el.getBoundingClientRect();
    const sc = scroller(el);
    if (sc) {
      const cb = sc.getBoundingClientRect();
      if (box.top >= cb.top + 20 && box.bottom <= cb.bottom - 20) return;
      const to = Math.max(0, sc.scrollTop + box.top - cb.top - cb.height * 0.25);
      hideSpot();
      await eased(() => sc.scrollTop, (v) => { sc.scrollTop = v; }, to, 650);
      return;
    }
    const top = 130, bottom = vh() - 60;
    if (box.top >= top && box.bottom <= bottom) return;
    const max = document.documentElement.scrollHeight - vh();
    const to = Math.max(0, Math.min(max, window.scrollY + box.top - Math.max(top, vh() * where - box.height / 2)));
    hideSpot();
    await eased(() => window.scrollY, (v) => window.scrollTo(0, v), to, Math.min(1100, 450 + Math.abs(to - window.scrollY) * 0.5));
  }

  /** The spotlight is fixed to the window: fade it out before the page scrolls under it; the next highlight fades it in. */
  function hideSpot() {
    held = null;
    if (spot && spot.style.opacity === "1") spot.style.opacity = "0";
  }

  async function scrollBy(dy, ms = 800) {
    hideSpot();
    const max = document.documentElement.scrollHeight - vh();
    await eased(() => window.scrollY, (v) => window.scrollTo(0, v), Math.max(0, Math.min(max, window.scrollY + dy)), ms);
  }

  /** A file that was just downloaded, opened over the page: the pages of a PDF as pictures, or the lines of a text file. */
  function openFile(f) {
    ensure();
    hideSpot();
    const bar = `<div style="position:absolute;left:0;right:0;top:0;height:46px;background:#14201c;color:#fff;display:flex;align-items:center;gap:14px;padding:0 22px;` +
      `font:600 15px 'Hanken Grotesk Variable',sans-serif;z-index:2"><span>${f.name}</span><span style="font-weight:450;color:#b4d2c7">${f.note}</span></div>`;
    const body = f.image
      ? `<img id="demo-file" src="${f.image}" style="position:absolute;left:50%;top:62px;width:${f.width}px;margin-left:${-f.width / 2}px;background:#fff;box-shadow:0 6px 30px rgba(0,0,0,.45)">`
      : `<pre id="demo-file" style="position:absolute;left:60px;right:60px;top:66px;margin:0;padding:20px 0;background:#fff;color:#14201c;border-radius:4px;box-shadow:0 6px 30px rgba(0,0,0,.45);` +
        `font:500 15.5px/1.62 Consolas,'Cascadia Mono',monospace;overflow:hidden">` +
        f.lines.map((l) => `<div data-n="${l.n}" style="display:flex;padding:0 22px 0 0"><span style="flex:none;width:74px;text-align:right;padding-right:20px;color:#8a9a94">${l.n}</span>` +
          `<span style="white-space:pre-wrap;word-break:break-word">${l.text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span></div>`).join("") + "</pre>";
    sheet.innerHTML = bar + body;
    sheet.style.visibility = "visible";
    sheet.style.opacity = "1";
  }

  /** Bring a part of the open file (fractions of the page, or a line number) to the middle, and spotlight it. */
  async function lookAt(box, pad = 8) {
    const el = sheet.querySelector("#demo-file");
    if (el.complete === false) await new Promise((r) => { el.onload = r; });
    if (box.line) {
      const l = el.querySelector(`[data-n="${box.line}"]`);
      return hold(l, 4);
    }
    const h = el.getBoundingClientRect().height, w = el.getBoundingClientRect().width;
    const from = parseFloat(el.style.top), mid = (box.y + box.h / 2) * h;
    const to = Math.min(62, Math.max(vh() - 24 - h, vh() * 0.46 - mid));
    if (Math.abs(to - from) > 2) {
      hideSpot();
      await eased(() => parseFloat(el.style.top), (v) => { el.style.top = `${v}px`; }, to, 700);
    }
    const r = el.getBoundingClientRect();
    highlight({ x: r.x + box.x * w, y: r.y + box.y * h, width: box.w * w, height: box.h * h }, pad);
  }

  async function closeFile() {
    if (!sheet || sheet.style.visibility === "hidden") return;
    hideSpot();
    sheet.style.opacity = "0";
    await sleep(280);
    sheet.style.visibility = "hidden";
    sheet.innerHTML = "";
  }

  window.__demo = { ensure, hold, openFile, lookAt, closeFile, moveTo, click, highlight, caption, zoom, unzoom, reveal, scrollBy, get pos() { return pos; }, get captionText() { return capText; } };
})();

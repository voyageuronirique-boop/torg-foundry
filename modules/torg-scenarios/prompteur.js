// Torg Scénarios — prompteur du MJ : les encarts à lire du journal, en très grand, un paragraphe à la fois.
//  • Rien à préparer : il lit les encarts (citations) de la page. Pas d'encart → la page entière.
//  • Trois vues : texte seul, mots-clés en gras (pour paraphraser), mots-clés seuls.
//    Du gras mis à la main dans le journal remplace les mots-clés automatiques du paragraphe.
//  • Il avance à la main (espace, molette, clic, flèches, télécommande) ou tout seul (A), et s'arrête à la fin de chaque encart.
// MJ seul, fenêtre locale : rien n'est montré aux joueurs, le journal n'est jamais modifié.
import { pageDepuis } from "./epingles.js";
const MODP = "torg-scenarios";
const LONG = 420; // au-delà, un paragraphe est coupé en fin de phrase

/* ---------- 1. Du journal aux paragraphes (fonctions pures) ---------- */
const BLOCS = /^(P|DIV|LI|UL|OL|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE|HEADER|FOOTER|TABLE|THEAD|TBODY|TR|DL|DT|DD|PRE|HR|DETAILS|SUMMARY|FIGURE)$/;
const IGNORES = "script,style,img,video,audio,figure,button,nav,.te-bandeau-scene,.te-illus,.te-illus-legende";
// Paragraphe = { t: texte, gras: [[début, fin]], ital: [[début, fin]], titre }
export function paragraphes(racine) {
  const out = []; let cur = null;
  const neuf = () => { cur = { t: "", gras: [], ital: [], titre: false, secret: false }; };
  const finir = () => { const t = cur.t.replace(/[\s·]+$/, ""); if (t) { cur.t = t; out.push(...couper(borner(cur))); } neuf(); };
  const ajouter = (s, st) => {
    s = s.replace(/[\s\u00a0]+/g, " "); if (!cur.t || /\s$/.test(cur.t)) s = s.replace(/^ /, ""); if (!s) return;
    const a = cur.t.length; cur.t += s; const b = cur.t.length;
    if (st.g) cur.gras.push([a, b]); if (st.i) cur.ital.push([a, b]); if (st.h) cur.titre = true; if (st.x) cur.secret = true;
  };
  const marcher = (n, st) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { ajouter(c.data, st); continue; }
      if (c.nodeType !== 1 || c.matches(IGNORES)) continue;
      const T = c.tagName;
      if (T === "BR") { if (cur.t.trim()) cur.t = cur.t.replace(/\s+$/, "") + "\n"; continue; }
      const s = { g: st.g || /^(STRONG|B)$/.test(T), i: st.i || /^(EM|I)$/.test(T), h: st.h || /^H[1-6]$/.test(T), x: st.x || c.classList.contains("secret") };
      if (BLOCS.test(T)) { finir(); marcher(c, s); finir(); }
      else { marcher(c, s); if (/^T[DH]$/.test(T) && cur.t) ajouter(" · ", {}); }
    }
  };
  neuf(); marcher(racine, {}); finir();
  return out;
}
const borner = (p) => { const f = (l) => l.map(([a, b]) => [a, Math.min(b, p.t.length)]).filter(([a, b]) => b > a); return { ...p, gras: f(p.gras), ital: f(p.ital) }; };
function couper(p) {
  if (p.t.length <= LONG) return [p];
  const phrases = [...p.t.matchAll(/[^.!?…]+(?:[.!?…]+[\s»”"]*|$)/g)].map(m => [m.index, m.index + m[0].length]);
  if (phrases.length < 2) return [p];
  const nb = Math.ceil(p.t.length / LONG), vise = p.t.length / nb, bornes = [0];
  for (const [, fin] of phrases) if (bornes.length < nb && fin - bornes.at(-1) >= vise * .85 && fin < p.t.length) bornes.push(fin);
  bornes.push(p.t.length);
  return bornes.slice(1).map((fin, k) => {
    const a = bornes[k], dec = (l) => l.map(([x, y]) => [Math.max(x, a) - a, Math.min(y, fin) - a]).filter(([x, y]) => y > x);
    return borner({ t: p.t.slice(a, fin).trimEnd(), gras: dec(p.gras), ital: dec(p.ital), titre: p.titre, secret: p.secret });
  });
}
// Encarts d'une page : [{ titre, paras }] — « titre » = le dernier intertitre avant l'encart
export function encarts(racine, pageEntiere = false) {
  if (!pageEntiere) {
    const out = []; let titre = "";
    for (const n of racine.querySelectorAll("h1,h2,h3,h4,blockquote")) {
      if (n.tagName !== "BLOCKQUOTE") { if (!n.closest("blockquote")) titre = n.textContent.trim(); continue; }
      if (n.parentElement?.closest("blockquote")) continue;
      out.push({ titre, paras: paragraphes(n) });   // un encart vide garde sa place : l'ordre reste celui du journal
    }
    if (out.some(e => e.paras.length)) return { entiere: false, liste: out };
  }
  const paras = paragraphes(racine);
  return { entiere: true, liste: paras.length ? [{ titre: "Page entière", paras }] : [] };
}

/* ---------- 2. Mots-clés ---------- */
const DET = "les?|la|l['’]|une?|des|du|aux?|cet(?:te)?|ces?|votre|vos|ses|son|sa|leurs?|deux|trois|quatre|cinq|six|sept|huit|dix|cent|mille|\\d+";
const PETIT = "petite?s?|grande?s?|gros(?:se)?s?|vieux|vieille?s?|belles?|beaux?|premi(?:er|ère)s?|deuxième|derni(?:er|ère)s?|seule?s?|longs?|longues?|immenses?|énormes?";
const VIDES = new Set(("pas plus moins très tout toute tous toutes même mêmes autre autres fois peu coup temps sorte genre chose choses moment instant côté façon manière qui que quoi dont où est sont était a ont avez avait vous nous ils elles il elle lui leur se ne y en " +
  "un une deux trois quatre cinq six dix mille cent premier première dernier dernière seul seule fait faire peut pour par avec sans sous sur dans entre vers comme mais donc puis").split(" "));
const OK_ER = /(ier|mer|fer|hiver|enfer|danger|cancer|éclair|cadre|cendre|poudre|foudre|ordre|chambre|lettre|mètre|centre|maître|spectre)s?$/i;
export function motsCles(t) {
  const re = new RegExp(`(?<![\\p{L}\\d'’-])(${DET})(?:(?<=['’])|\\s+)((?:(?:${PETIT})\\s+)?)(\\p{L}[\\p{L}-]{2,})((?:\\s+(?:de\\s+la|de|du|des)\\s+|\\s+d['’])(?!(?:une?|ces?|cet|cette|la|les?|leurs?|vos|ses|son|sa)(?![\\p{L}]))\\p{L}[\\p{L}-]{2,})?`, "giu");
  const out = [], vus = new Set();   // un même mot n'est repris qu'une fois par paragraphe
  for (const ph of t.matchAll(/[^.!?…]+[.!?…]*/g)) {
    const s = ph[0], base = ph.index, cand = [];
    for (const m of s.matchAll(re)) {
      const [, det, adj, nom, comp = ""] = m;
      if (VIDES.has(nom.toLowerCase()) || /^(soit|seront|serait|voit|prend|fait)$/i.test(nom)) continue;
      if (/^(l['’]|les?|la)$/i.test(det) && /(er|dre|ttre|oir)$/i.test(nom) && !OK_ER.test(nom) && !/^(soir|miroir|couloir|pouvoir|espoir|noir|désespoir|trottoir)$/i.test(nom)) continue; // pronom + verbe
      const nombre = /^(deux|trois|quatre|cinq|six|sept|huit|dix|cent|mille|\d+)$/i.test(det);
      const fin = m.index + m[0].length, deb = nombre ? m.index : fin - (adj + nom + comp).length;
      cand.push({ a: deb, b: fin, n: Math.min(nom.length, 9) / 3 + (comp ? 1.5 : 0) + (nombre ? 2 : 0) + (/^\p{Lu}/u.test(nom) ? 3 : 0) });
    }
    for (const m of s.matchAll(/(?<=[\p{L},;:]['’\s]*)(?<![\p{L}-])\p{Lu}[\p{L}-]{2,}/gu)) cand.push({ a: m.index, b: m.index + m[0].length, n: 4 });
    const max = Math.max(1, Math.round(s.split(/\s+/).length / 8)), pris = [];
    for (const c of cand.sort((x, y) => y.n - x.n || x.a - y.a)) {
      if (pris.length >= max) break;
      const mot = s.slice(c.a, c.b).toLowerCase();
      if (vus.has(mot) || pris.some(p => c.a < p.b && p.a < c.b)) continue;
      vus.add(mot); pris.push(c);
    }
    for (const c of pris.sort((x, y) => x.a - y.a)) out.push([base + c.a, base + c.b]);
  }
  return out;
}
// Gras posé à la main dans le journal : il gagne, sauf si tout le paragraphe est en gras
export function reperes(p) {
  const n = p.gras.reduce((s, [a, b]) => s + b - a, 0);
  return n && n < p.t.length * .6 ? p.gras : motsCles(p.t);
}
const echapper = (s) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function enHTML(p, vue) {
  const cles = p.titre ? [] : reperes(p);
  if (vue === "mots" && !p.titre) {
    const l = cles.map(([a, b]) => p.t.slice(a, b).trim()).filter(Boolean);
    if (!l.length) l.push(p.t.split(/\s+/).slice(0, 6).join(" ") + (p.t.split(/\s+/).length > 6 ? "…" : ""));
    return l.map(x => `<span class="tp-mot">${echapper(x)}</span>`).join(" ");
  }
  const gras = vue === "gras" ? cles : [];
  const bornes = [...new Set([0, p.t.length, ...gras.flat(), ...p.ital.flat()])].sort((a, b) => a - b);
  const dans = (l, a) => l.some(([x, y]) => a >= x && a < y);
  return bornes.slice(1).map((b, k) => {
    const a = bornes[k]; let h = echapper(p.t.slice(a, b));
    if (dans(p.ital, a)) h = `<em>${h}</em>`;
    return dans(gras, a) ? `<strong>${h}</strong>` : h;
  }).join("");
}
export const dureeLecture = (p, motsMinute) => Math.max(2500, p.t.split(/\s+/).length / motsMinute * 60000);

/* ---------- 3. La fenêtre ---------- */
const VUES = [["texte", "Texte"], ["gras", "Mots-clés en gras"], ["mots", "Mots-clés seuls"]];
const VITESSES = [70, 90, 110, 130, 150, 180];   // mots par minute
const FONDS = [["noir", "Fond noir"], ["transparent", "Fond transparent"], ["clair", "Fond clair"]];
const TMIN = 24, TMAX = 110;
const lire = (k) => game.settings.get(MODP, k), ecrire = (k, v) => game.settings.set(MODP, k, v);
const TEP = () => foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
const triees = (entry) => entry.pages.contents.sort((a, b) => a.sort - b.sort);

async function extraire(page, source, entiere) {
  let r = source ?? document.createElement("div");
  if (page) {
    r = document.createElement("div");
    if (page.type === "text") r.innerHTML = await TEP().enrichHTML(page.text?.content ?? "", { secrets: true, relativeTo: page });
  }
  const x = encarts(r, entiere);
  return { entiere: x.entiere, liste: x.liste, sansEncart: x.entiere && !entiere };
}

class FenetrePrompteur extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "te-prompteur", classes: ["te-prompteur"], window: { title: "Prompteur", resizable: true, icon: "fa-solid fa-scroll" }, position: { width: 980, height: 480 } };
  page = null; source = null; nom = ""; entiere = false; liste = []; e = 0; i = 0; fin = false; auto = null; molette = 0; jeton = 0;

  // page : JournalEntryPage ; ou source : un élément affiché (extrait sans page)
  async ouvrir({ page = null, element = null, nom = "", encart = 0, entiere = false } = {}) {
    this.arreter();
    const source = element ? element.cloneNode(true) : null, jeton = ++this.jeton;
    const x = await extraire(page, source, entiere);
    if (jeton !== this.jeton) return;                       // une autre ouverture est passée devant
    if (!x.liste.length) return ui.notifications.info("Rien à lire sur cette page.");
    Object.assign(this, { page, source, nom: page?.name ?? nom, i: 0, fin: false }, x);
    this.e = Math.min(Math.max(encart, 0), x.liste.length - 1);
    if (!x.liste[this.e].paras.length) this.e = x.liste.findIndex(y => y.paras.length);
    if (this.minimized) await this.maximize();
    const neuve = !this.rendered;
    await this.render({ force: true });
    const pos = lire("prompteurPos");                       // là où tu l'avais laissée (passe après torg-cascade)
    if (neuve && pos?.width) this.setPosition?.({ ...pos, left: Math.min(Math.max(0, pos.left), window.innerWidth - 120), top: Math.min(Math.max(0, pos.top), window.innerHeight - 80) });
    this.bringToFront?.();
    this.racine?.focus({ preventScroll: true });
  }
  // Même page, texte rechargé (journal modifié, ou encarts ↔ page entière) ; « garder » : rester au même endroit
  async recharger(entiere, garder) {
    const jeton = ++this.jeton, x = await extraire(this.page, this.source, entiere);
    if (jeton !== this.jeton || !x.liste.length) return;
    if (this.page) this.nom = this.page.name;
    if (!garder) this.arreter();
    Object.assign(this, x);
    if (!garder || !x.liste[this.e]?.paras.length) { this.e = x.liste.findIndex(y => y.paras.length); this.i = 0; this.fin = false; }
    this.i = Math.min(this.i, this.liste[this.e].paras.length - 1);
    this.dessiner();
  }
  get suivante() {
    if (!this.page) return null;
    const l = triees(this.page.parent), k = l.findIndex(p => p.id === this.page.id);
    return k < 0 ? null : l.slice(k + 1).find(p => p.type === "text" && p.text?.content?.trim()) ?? null;
  }
  get racine() { return this.element?.querySelector(".tp-racine"); }

  async _renderHTML() {
    const d = document.createElement("div");
    d.className = "tp-racine"; d.tabIndex = 0;
    const b = (a, ico, aide) => `<button type="button" data-a="${a}" data-tooltip="${aide}" aria-label="${aide}">${ico}</button>`;
    d.innerHTML = `<header class="tp-tete"></header>
      <div class="tp-ecran"><div class="tp-ruban"></div></div>
      <div class="tp-temps"><i></i></div>
      <footer class="tp-barre">
        ${b("encart-", "⏮", "Encart précédent (←)")}${b("moins", "▲", "Paragraphe précédent (↑)")}
        ${b("auto", "▶ Auto", "Défilement automatique (A)")}
        ${b("vitesse", "", "Vitesse du défilement automatique, en mots par minute (clic : plus vite, clic droit : plus lent)")}
        ${b("plus", "▼", "Paragraphe suivant (espace, ↓, molette, clic)")}${b("encart+", "⏭", "Encart suivant (→)")}
        <span class="tp-sep"></span>
        ${b("vue", "", "Changer de vue (K) : texte, mots-clés en gras, mots-clés seuls")}
        ${b("fond", "", "Fond du prompteur (F) : noir, transparent (on voit la carte derrière), ou clair (lettres noires sur blanc)")}
        ${b("source", "", "Lire seulement les encarts, ou toute la page")}
        <span class="tp-sep"></span>${b("petit", "A−", "Texte plus petit (−)")}${b("grand", "A+", "Texte plus grand (+)")}
      </footer>`;
    return d;
  }
  _replaceHTML(result, content) {
    content.replaceChildren(result);
    result.addEventListener("click", (ev) => {
      const a = ev.target.closest("[data-a]")?.dataset.a;
      if (a) this.agir(a); else if (ev.target.closest(".tp-ecran")) this.agir("plus");
      result.focus({ preventScroll: true });
    });
    result.querySelector('[data-a="vitesse"]').addEventListener("contextmenu", (ev) => {   // clic droit : plus lent
      ev.preventDefault(); ev.stopPropagation();
      const v = lire("prompteurVitesse"); ecrire("prompteurVitesse", [...VITESSES].reverse().find(x => x < v) ?? VITESSES.at(-1)).then(() => this.dessiner());
    });
    result.querySelector(".tp-ecran").addEventListener("contextmenu", (ev) => { ev.preventDefault(); this.agir("moins"); });
    result.addEventListener("wheel", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      // Molette à crans : un cran = un paragraphe. Pavé tactile : un geste = un paragraphe, l'élan ne compte pas.
      const crans = ev.deltaMode !== 0 || Math.abs(ev.deltaY) >= 90, ecart = Date.now() - this.molette;
      if (Math.abs(ev.deltaY) < 4) return;
      if (!crans) this.molette = Date.now();
      if (ecart < (crans ? 90 : 160)) return;
      this.molette = Date.now(); this.agir(ev.deltaY > 0 ? "plus" : "moins");
    }, { passive: false });
    // Les touches du prompteur ne doivent pas arriver à Foundry (espace = pause du jeu, flèches = déplacer la carte)
    // Écoute posée sur toute la fenêtre, barre de titre comprise ; un clic dans la fenêtre redonne la main au texte.
    const cadre = result.closest(".te-prompteur") ?? result;
    if (cadre !== this.cadre) { this.cadre = cadre; this.ecouter(cadre); }
    this.observateur?.disconnect();
    this.observateur = new ResizeObserver(() => this.cadrer());
    this.observateur.observe(result.querySelector(".tp-ecran"));
    this.dessiner();
  }
  ecouter(cadre) {
    cadre.addEventListener("pointerup", () => setTimeout(() => { if (this.rendered) this.racine?.focus({ preventScroll: true }); }, 0));
    cadre.addEventListener("keydown", (ev) => {
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      if (ev.shiftKey && ev.key.length === 1 && /\p{L}/u.test(ev.key)) return;   // Maj+lettre : raccourci de Foundry ou d'un module (ex. Maj+F = ma fiche)
      const surBouton = ev.target.closest("button") && (ev.key === " " || ev.key === "Enter");
      const a = { " ": "plus", Enter: "plus", ArrowDown: "plus", PageDown: "plus", ArrowUp: "moins", PageUp: "moins", Backspace: "moins",
        ArrowRight: "encart+", ArrowLeft: "encart-", "+": "grand", "=": "grand", "-": "petit", a: "auto", k: "vue", f: "fond", Escape: "fermer" }[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key];
      if (!a) return;
      ev.stopPropagation(); if (surBouton) return;
      ev.preventDefault(); if (ev.repeat && a !== "grand" && a !== "petit") return;
      this.agir(a);
    });
    cadre.addEventListener("keyup", (ev) => { if ([" ", "Enter"].includes(ev.key)) ev.stopPropagation(); });
  }
  dessiner() {
    const r = this.racine; if (!r) return;
    const enc = this.liste[this.e], vue = lire("prompteurVue");
    const suite = this.voisin(1), suivante = this.suivante;
    r.style.setProperty("--tp-taille", `${lire("prompteurTaille")}px`);
    const fond = lire("prompteurFond"), cadre = r.closest(".te-prompteur");
    for (const [f] of FONDS) cadre?.classList.toggle(`tp-fond-${f}`, f === fond);
    r.querySelector(".tp-tete").textContent = this.entiere ? `${this.nom} — page entière${this.sansEncart ? " (pas d'encart ici)" : ""}`
      : `${this.nom} — encart ${this.e + 1} / ${this.liste.length}${enc.titre && enc.titre !== this.nom ? ` · ${enc.titre}` : ""}`;
    const ruban = r.querySelector(".tp-ruban");
    ruban.innerHTML = enc.paras.map(p => `<p class="tp-para${p.titre ? " tp-titre" : ""}${p.secret ? " tp-secret" : ""}">${enHTML(p, vue)}</p>`).join("")
      + `<div class="tp-para tp-fin"><b>${suite === null ? "Fin de la page" : "À toi de jouer"}</b>`
      + (suite !== null ? `<span>Ensuite : encart ${suite + 1}${this.liste[suite].titre ? ` · ${echapper(this.liste[suite].titre)}` : ""}</span>` : "")
      + (suite === null && suivante ? `<button type="button" data-a="page+">Page suivante : ${echapper(suivante.name)}</button>` : "") + `</div>`;
    r.querySelector('[data-a="vue"]').textContent = VUES.find(v => v[0] === vue)?.[1] ?? "Texte";
    r.querySelector('[data-a="fond"]').textContent = FONDS.find(f => f[0] === fond)?.[1] ?? "Fond noir";
    r.querySelector('[data-a="vitesse"]').textContent = `${lire("prompteurVitesse")} mots/min`;
    const s = r.querySelector('[data-a="source"]'); s.textContent = this.entiere ? "Page entière" : "Encarts"; s.disabled = !!this.sansEncart;
    this.situer(false);
  }
  voisin(sens) { for (let k = this.e + sens; k >= 0 && k < this.liste.length; k += sens) if (this.liste[k].paras.length) return k; return null; }
  situer(doux = true) {
    const r = this.racine; if (!r) return;
    const n = this.liste[this.e].paras.length, act = this.fin ? n : this.i;
    r.querySelectorAll(".tp-para").forEach((p, k) => { p.classList.toggle("actif", k === act); p.classList.toggle("passe", k < act); });
    this.glisse = 0; this.cadrer(doux);
  }
  // Paragraphe courant au centre ; s'il est plus haut que la fenêtre, on part du haut et « suivant » le fait d'abord glisser
  cadrer(doux = false) {
    const ec = this.racine?.querySelector(".tp-ecran"), p = ec?.querySelector(".tp-para.actif"); if (!p) return;
    const ruban = ec.querySelector(".tp-ruban"), h = ec.clientHeight;
    this.reste = Math.max(0, p.offsetHeight + 24 - h);
    this.glisse = Math.min(this.glisse ?? 0, this.reste);
    const y = this.reste ? p.offsetTop - 12 + this.glisse : p.offsetTop - (h - p.offsetHeight) / 2;
    ruban.style.transition = doux ? "" : "none";
    ruban.style.transform = `translateY(${Math.round(-y)}px)`;
  }
  avancer() {
    const ec = this.racine?.querySelector(".tp-ecran");
    if (this.reste > this.glisse + 1) { this.glisse = Math.min(this.reste, this.glisse + ec.clientHeight * .7); this.cadrer(true); return true; }
    if (this.fin) { const s = this.voisin(1); if (s === null) return false; this.e = s; this.i = 0; this.fin = false; this.dessiner(); return true; }
    if (this.i < this.liste[this.e].paras.length - 1) this.i++; else this.fin = true;
    this.situer(); return true;
  }
  reculer() {
    if (this.glisse > 0) { this.glisse = Math.max(0, this.glisse - this.racine.querySelector(".tp-ecran").clientHeight * .7); return this.cadrer(true); }
    if (this.fin) this.fin = false;
    else if (this.i > 0) this.i--;
    else { const s = this.voisin(-1); if (s === null) return; this.e = s; this.i = this.liste[s].paras.length - 1; return this.dessiner(); }
    this.situer();
  }
  agir(a) {
    if (!["auto", "vue", "petit", "grand", "vitesse", "fond"].includes(a)) this.arreter();
    switch (a) {
      case "plus": this.avancer(); break;
      case "moins": this.reculer(); break;
      case "encart+": case "encart-": { const s = this.voisin(a === "encart+" ? 1 : -1); if (s !== null) this.e = s; else if (a === "encart+") break; this.i = 0; this.fin = false; this.dessiner(); break; }
      case "auto": this.auto ? this.arreter() : this.lancer(); break;
      case "vue": { const k = VUES.findIndex(v => v[0] === lire("prompteurVue")); ecrire("prompteurVue", VUES[(k + 1) % VUES.length][0]).then(() => this.dessiner()); break; }
      case "fond": { const k = FONDS.findIndex(f => f[0] === lire("prompteurFond")); ecrire("prompteurFond", FONDS[(k + 1) % FONDS.length][0]).then(() => this.dessiner()); break; }
      case "petit": case "grand": ecrire("prompteurTaille", Math.min(TMAX, Math.max(TMIN, lire("prompteurTaille") + (a === "grand" ? 6 : -6)))).then(() => this.dessiner()); break;
      case "source": this.recharger(!this.entiere, false); break;
      case "vitesse": { const v = lire("prompteurVitesse"); ecrire("prompteurVitesse", VITESSES.find(x => x > v) ?? VITESSES[0]).then(() => this.dessiner()); break; }
      case "page+": { const p = this.suivante; if (p) this.ouvrir({ page: p }); break; }
      case "fermer": this.close(); break;
    }
  }
  // Défilement automatique : le temps de lire chaque paragraphe ; s'arrête à la fin de l'encart et au moindre geste
  lancer() {
    if (this.fin) { if (!this.avancer()) return; }
    const b = this.racine?.querySelector('[data-a="auto"]'); if (!b) return;
    b.textContent = "⏸ Pause"; b.classList.add("actif");
    const pas = () => {
      const h = this.racine?.querySelector(".tp-ecran").clientHeight ?? 0;
      if (h < 40 || this.minimized) return this.arreter();   // fenêtre fermée ou réduite : pause
      const etapes = 1 + Math.ceil(this.reste / (h * .7));
      const ms = dureeLecture(this.liste[this.e].paras[this.i], lire("prompteurVitesse")) / etapes;   // jamais nul : dureeLecture ≥ 2,5 s
      this.jauge(ms);
      this.auto = setTimeout(() => { this.avancer(); this.fin ? this.arreter() : pas(); }, ms);
    };
    pas();
  }
  jauge(ms) {
    const j = this.racine?.querySelector(".tp-temps i"); if (!j) return;
    j.style.transition = "none"; j.style.width = "0"; if (!ms) return;
    void j.offsetWidth; j.style.transition = `width ${ms}ms linear`; j.style.width = "100%";
  }
  arreter() {
    clearTimeout(this.auto); this.auto = null; this.jauge(0);
    const b = this.racine?.querySelector('[data-a="auto"]'); if (b) { b.textContent = "▶ Auto"; b.classList.remove("actif"); }
  }
  async _preClose(options) {
    await super._preClose?.(options);
    const { left, top, width, height } = this.position ?? {};
    if (!this.minimized && [left, top, width, height].every(Number.isFinite)) ecrire("prompteurPos", { left, top, width, height });
  }
  _onClose(options) { super._onClose?.(options); this.jeton++; clearTimeout(this.auto); this.auto = null; this.observateur?.disconnect(); }
}

let fenetre = null;
export function ouvrirPrompteur(options) {
  if (!game.user.isGM) return;
  fenetre ??= new FenetrePrompteur();
  return fenetre.ouvrir(options);
}
globalThis.TorgPrompteur = { ouvrir: ouvrirPrompteur };

/* ---------- 4. L'ouvrir ---------- */
// Survol d'un encart : bouton flottant. Il n'est jamais mis DANS le texte, donc jamais enregistré dans le journal.
const ZONES = ".journal-entry-page, .journal-entry-content, .journal-page-content, .monks-enhanced-journal, .sheet.journal-entry, .te-lecteur .tl-corps";
const conteneur = (q) => q.closest("[data-page-id]") ?? q.closest(".tl-corps, .journal-page-content, .journal-entry-page, article") ?? q.parentElement;
const premiersNiveaux = (r) => [...r.querySelectorAll("blockquote")].filter(q => !q.parentElement?.closest("blockquote"));
let vise = null, cacher = null;
function boutonFlottant() {
  let b = document.getElementById("te-bouton-prompteur");
  if (b) return b;
  b = document.createElement("button"); b.id = "te-bouton-prompteur"; b.type = "button"; b.textContent = "📜 Prompteur";
  b.dataset.tooltip = "Lire cet encart au prompteur (Maj+P)";
  b.addEventListener("pointerenter", () => clearTimeout(cacher));
  b.addEventListener("pointerleave", masquer);
  b.addEventListener("click", () => { b.style.display = "none"; if (vise?.isConnected) lireEncart(vise); });
  document.body.appendChild(b);
  return b;
}
function masquer() { clearTimeout(cacher); cacher = setTimeout(() => { const b = document.getElementById("te-bouton-prompteur"); if (b) b.style.display = "none"; }, 350); }
function lireEncart(q) {
  const c = conteneur(q), encart = Math.max(0, premiersNiveaux(c).indexOf(q));
  const page = pageDepuis(q)?.page ?? null;
  return page ? ouvrirPrompteur({ page, encart }) : ouvrirPrompteur({ element: c, encart, nom: q.closest(".application")?.querySelector(".window-title")?.textContent?.trim() || "Extrait" });
}
document.addEventListener("pointerover", (ev) => {
  if (!game.user?.isGM) return;
  let q = ev.target?.closest?.("blockquote"); if (!q) return;
  for (let p; (p = q.parentElement?.closest("blockquote"));) q = p;
  if (window.getSelection()?.toString().trim()) return;   // la place est au bouton « 📌 Épingle »
  if (!q.closest(ZONES) || q.closest('[contenteditable="true"], prose-mirror, .ProseMirror')) return;
  clearTimeout(cacher); vise = q;
  const b = boutonFlottant(), r = q.getBoundingClientRect();
  b.style.display = "block";
  b.style.left = `${Math.max(4, Math.min(window.innerWidth, r.right) - b.offsetWidth - 6)}px`;
  b.style.top = `${Math.max(4, r.top - b.offsetHeight / 2)}px`;
  q.addEventListener("pointerleave", masquer, { once: true });
});
document.addEventListener("wheel", (ev) => { if (!ev.target?.closest?.("#te-bouton-prompteur")) masquer(); }, { passive: true });

const cacherVite = () => { clearTimeout(cacher); const b = document.getElementById("te-bouton-prompteur"); if (b) b.style.display = "none"; };
for (const h of ["closeApplicationV2", "closeApplication"]) Hooks.on(h, cacherVite);
Hooks.on("updateJournalEntryPage", (p, chg) => { if (fenetre?.rendered && fenetre.page?.id === p.id && ("text" in chg || "name" in chg)) fenetre.recharger(fenetre.entiere && !fenetre.sansEncart, true); });
Hooks.on("deleteJournalEntryPage", (p) => { if (fenetre?.rendered && fenetre.page?.parent?.id === p.parent?.id) fenetre.dessiner(); });

// Maj+P : la page de journal affichée (la fenêtre du dessus, la page la plus visible)
export function pageAffichee() {
  let mieux = null;
  for (const el of document.querySelectorAll(".application [data-page-id], .app [data-page-id]")) {
    if (el.tagName === "LI" || !el.offsetParent) continue;
    const page = pageDepuis(el)?.page; if (!page) continue;
    const f = el.closest(".application, .app"), rf = f.getBoundingClientRect(), r = el.getBoundingClientRect();
    const h = Math.min(r.bottom, rf.bottom) - Math.max(r.top, rf.top); if (h <= 0) continue;
    const z = Number(getComputedStyle(f).zIndex) || 0;
    if (!mieux || z > mieux.z || (z === mieux.z && h > mieux.h)) mieux = { page, z, h };
  }
  return mieux?.page ?? null;
}
Hooks.once("init", () => {
  // Réglés dans le prompteur lui-même ; hors de la page des réglages, donc rien de neuf chez les joueurs
  game.settings.register(MODP, "prompteurTaille", { scope: "client", config: false, type: Number, default: 48 });
  game.settings.register(MODP, "prompteurVitesse", { scope: "client", config: false, type: Number, default: 130 });
  game.settings.register(MODP, "prompteurPos", { scope: "client", config: false, type: Object, default: {} });
  game.settings.register(MODP, "prompteurFond", { scope: "client", config: false, type: String, default: "noir" });
  game.settings.register(MODP, "prompteurVue", { scope: "client", config: false, type: String, default: "gras" });
  game.keybindings.register(MODP, "prompteur", {
    name: "Ouvrir / fermer le prompteur", hint: "Lit la page de journal affichée.", editable: [{ key: "KeyP", modifiers: ["Shift"] }], restricted: true,
    onDown: () => {
      if (fenetre?.rendered) { fenetre.close(); return true; }
      const page = pageAffichee();
      if (page) ouvrirPrompteur({ page }); else ui.notifications.info("Ouvre d'abord une page de journal, puis Maj+P.");
      return true;
    }
  });
});
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const doc = app.document ?? app.object;
  if (!game.user.isGM || !["JournalEntry", "JournalEntryPage"].includes(doc?.documentName) || !Array.isArray(controls) || controls.some(c => c.action === "tePrompteur")) return;
  controls.push({ action: "tePrompteur", icon: "fa-solid fa-scroll", label: "Lire au prompteur", onClick: () => {
    const page = doc.documentName === "JournalEntryPage" ? doc : (doc.pages.get(app.pageId) ?? pageAffichee() ?? triees(doc)[0]);
    if (page) ouvrirPrompteur({ page });
  } });
});

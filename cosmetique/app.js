'use strict';
{
const C = Calcul, $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const aujourdhui = () => C.jma(new Date());

/* ---------- stockage sur l'appareil (IndexedDB) ---------- */
const ouverture = new Promise((ok, ko) => { const r = indexedDB.open('devis-cosmetiques', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('devis', { keyPath: 'id' }); r.result.createObjectStore('config'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function tx(magasins, fn) { const db = await ouverture; return new Promise((ok, ko) => { const t = db.transaction(magasins, 'readwrite'); let r;
  t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ko(t.error); r = fn(t); }); }
const lire = k => tx(['config'], t => t.objectStore('config').get(k));
const ecrire = (k, v) => tx(['config'], t => t.objectStore('config').put(v, k));

/* ---------- état ---------- */
const VIDE = { nom: '', activite: '', adresse: '', tel: '', email: '', site: '', identifiants: '', mentionTva: '', validite: '30', acompte: '100', conditions: '' };
const reglagesDefaut = () => ({ vendeurs: Object.fromEntries(Object.entries(C.VENDEURS).map(([k, v]) => [k, { ...VIDE, tva: v.tva, retractation: k === 'FR', retractationTexte: C.RETRACTATION }])), logo: null, code: '', compteurs: {}, sauvegarde: null, dernier: 'FR' });
// complète des réglages plus anciens avec les champs ajoutés depuis
const completer = r => { const d = reglagesDefaut(), o = { ...d, ...r }; o.vendeurs = Object.fromEntries(Object.keys(d.vendeurs).map(k => [k, { ...d.vendeurs[k], ...r?.vendeurs?.[k] }])); return o; };
let reglages = reglagesDefaut(), grille = [], liste = [], cur = null, dirty = false;

const toast = m => { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 4500); };
const panne = e => { console.error(e); toast("Échec de l'enregistrement sur cet appareil. Vérifiez l'espace disponible."); };
const garderReglages = () => ecrire('reglages', reglages).catch(panne);
const garderGrille = () => ecrire('grille', grille).catch(panne);
const fermer = () => { $('dlg').innerHTML = ''; };
function dialogue(html) { $('dlg').innerHTML = `<div class="dlg"><div role="dialog" aria-modal="true">${html}</div></div>`; }
const confirmer = (msg, ok) => new Promise(res => {
  dialogue(`<p>${esc(msg)}</p><div class="row"><button class="btn" id="dNo">Annuler</button><button class="btn pri" id="dOk">${esc(ok)}</button></div>`);
  $('dNo').onclick = () => { fermer(); res(false); }; $('dOk').onclick = () => { fermer(); res(true); }; $('dNo').focus(); });
const ajuster = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
const lignesDe = s => s.split('\n').map(x => x.trim()).filter(Boolean);

function remettre(blob, nom) { // propose Partager (WhatsApp, e-mail…) et Télécharger
  const f = new File([blob], nom, { type: blob.type }), part = !!navigator.canShare?.({ files: [f] });
  dialogue(`<h2>Fichier prêt</h2><p class="muted">${esc(nom)}</p><div class="row">${part ? '<button class="btn pri" id="fP">Partager</button>' : ''}<button class="btn ${part ? '' : 'pri'}" id="fT">Télécharger</button><button class="btn" id="fF">Fermer</button></div>`);
  if (part) $('fP').onclick = () => navigator.share({ files: [f], title: nom }).then(fermer, e => { if (e.name !== 'AbortError') toast('Partage impossible : utilisez Télécharger.'); });
  $('fT').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); fermer(); };
  $('fF').onclick = fermer;
}
function choisir(accept, cb) { const f = $('fichier'); f.accept = accept; f.value = ''; f.onchange = () => { if (f.files[0]) cb(f.files[0]); }; f.click(); }

/* ---------- navigation ---------- */
function show(v) {
  for (const [id, n] of [['vList', 'list'], ['vEdit', 'edit'], ['vGrille', 'grille'], ['vReglages', 'reglages']]) $(id).hidden = v !== n;
  $('barEdit').hidden = v !== 'edit';
  $('tabDevis').classList.toggle('on', v === 'list' || v === 'edit'); $('tabGrille').classList.toggle('on', v === 'grille'); $('tabReglages').classList.toggle('on', v === 'reglages');
  window.scrollTo(0, 0);
}
async function quitter() { if (dirty && !(await confirmer('Quitter sans enregistrer les modifications ?', 'Quitter'))) return false; dirty = false; couperMicro(); return true; }
const aller = (v, rendu) => async () => { if (!(await quitter())) return; rendu(); show(v); };
$('tabDevis').onclick = $('back').onclick = aller('list', () => rendreListe());
$('tabGrille').onclick = aller('grille', () => rendreGrille());
$('tabReglages').onclick = aller('reglages', () => rendreReglages());
window.addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

/* ---------- liste ---------- */
function rendreMarque() {
  $('marque').textContent = [...new Set(Object.values(reglages.vendeurs).map(v => v.nom).filter(Boolean))].join(' · ') || 'Société à renseigner dans Réglages';
  $('logo').src = reglages.logo ? 'data:image/jpeg;base64,' + reglages.logo.jpg : 'icones/icone-192.png';
}
function rendreListe() {
  const q = $('lQ').value.toLowerCase().trim();
  liste.sort((a, b) => b.maj - a.maj);
  const r = liste.filter(d => !q || [d.numero, d.cmdNumero, d.client.nom].join(' ').toLowerCase().includes(q));
  $('list').innerHTML = r.map(d => { const cmd = d.statut === 'commande';
    return `<button class="list-item" data-id="${esc(d.id)}"><span><b>${esc(d.client.nom || 'Client à préciser')}</b><br><span class="muted">${esc(cmd ? d.cmdNumero : d.numero)}<br>${esc(cmd ? d.cmdDate : d.date)}</span></span>
    <span class="r"><span class="badge ${cmd ? 'def' : ''}">${cmd ? 'Commande' : d.signature || d.accord ? 'Devis accepté' : 'Devis'}</span><br><b>${esc(C.montant(C.calcule(d).ttc, d.devise))}</b></span></button>`; }).join('')
    || `<p class="muted">${q ? 'Aucun résultat.' : 'Aucun devis pour le moment.'}</p>`;
  $('list').querySelectorAll('button').forEach(b => b.onclick = () => ouvrir(liste.find(d => d.id === b.dataset.id)));
  const depuis = reglages.sauvegarde ? Math.floor((Date.now() - reglages.sauvegarde) / 864e5) : null;
  const montrer = liste.some(d => d.maj > (reglages.sauvegarde || 0)) && (depuis == null || depuis >= 7);
  $('rappel').hidden = !montrer;
  $('rappel').textContent = depuis == null ? "Aucune sauvegarde : faites-en une dans Réglages, vos devis n'existent que sur cet appareil." : `Dernière sauvegarde il y a ${depuis} jours : pensez à en refaire une dans Réglages.`;
}
$('lQ').oninput = rendreListe;

/* ---------- devis ---------- */
$('newDevis').onclick = () => {
  const vendeur = reglages.dernier, s = reglages.vendeurs[vendeur];
  ouvrir({ id: null, statut: 'devis', vendeur, devise: C.VENDEURS[vendeur].devise, date: aujourdhui(), client: { nom: '', tel: '', email: '', adresse: '' }, lignes: [], remise: '', notes: '', precisions: [], ...conditionsDe(s), signature: null, accord: null });
};
const conditionsDe = s => ({ tva: s.tva, mentionTva: s.mentionTva, acompte: s.acompte, validite: s.validite, retractation: s.retractation, conditions: lignesDe(s.conditions) });
function ouvrir(d) { cur = structuredClone(d); dirty = false; remplir(); $('picker').hidden = true; show('edit'); rendreSignature(); requestAnimationFrame(() => $('lignes').querySelectorAll('textarea').forEach(ajuster)); }
function remplir() {
  const cmd = cur.statut === 'commande';
  $('eNum').textContent = (cmd ? cur.cmdNumero : cur.numero) || 'Nouveau devis';
  $('eStatut').textContent = cmd ? 'Commande' : 'Devis'; $('eStatut').className = 'badge' + (cmd ? ' def' : '');
  $('contenu').disabled = $('contenu2').disabled = cmd; $('verrou').hidden = !cmd;
  $('verrou').textContent = cmd ? `Commande verrouillée, issue du devis ${cur.numero}. Pour la modifier, dupliquez-la en nouveau devis.` : '';
  $('toCmd').hidden = cmd; $('addP').hidden = cmd;
  $('vend').innerHTML = Object.entries(C.VENDEURS).map(([k, v]) => `<option value="${k}">${esc(reglages.vendeurs[k].nom || 'Société ' + v.pays)} (${v.pays}, ${v.devise})</option>`).join('');
  $('vend').value = cur.vendeur;
  for (const [id, k] of [['cNom', 'nom'], ['cTel', 'tel'], ['cMail', 'email'], ['cAdr', 'adresse']]) $(id).value = cur.client[k];
  for (const [id, k] of [['notes', 'notes'], ['fRem', 'remise'], ['fTva', 'tva'], ['fAc', 'acompte'], ['fVal', 'validite'], ['fMen', 'mentionTva']]) $(id).value = cur[k];
  $('fRet').checked = !!cur.retractation;
  $('fPre').value = cur.precisions.join('\n'); $('fCond').value = cur.conditions.join('\n');
  rendreLignes();
}
function lireFormulaire() {
  cur.client = { nom: $('cNom').value.trim(), tel: $('cTel').value.trim(), email: $('cMail').value.trim(), adresse: $('cAdr').value.trim() };
  for (const [id, k] of [['fRem', 'remise'], ['fTva', 'tva'], ['fAc', 'acompte'], ['fVal', 'validite'], ['fMen', 'mentionTva']]) cur[k] = $(id).value.trim();
  if (cur.retractation !== undefined || $('fRet').checked) cur.retractation = $('fRet').checked;
  cur.notes = $('notes').value; cur.precisions = lignesDe($('fPre').value); cur.conditions = lignesDe($('fCond').value);
}
function modifie() {
  if (cur.statut === 'commande') return;
  dirty = true; lireFormulaire();
  if (cur.signature && cur.signature.empreinte !== C.empreinte(cur)) {
    cur.signature = null; rendreSignature();
    toast(cur.id ? "Signature retirée : le devis a changé. Quittez sans enregistrer pour garder la version signée." : 'Signature retirée : le devis a changé.');
  }
  if (cur.accord && cur.accord.empreinte !== C.empreinte(cur)) {
    cur.accord = null; rendreSignature(); toast('Accord du client retiré : le devis a changé. Quittez sans enregistrer pour garder la version acceptée.');
  }
  rendreTotaux();
}
for (const id of ['cNom', 'cTel', 'cMail', 'cAdr', 'notes', 'fRem', 'fTva', 'fAc', 'fVal', 'fMen', 'fPre', 'fCond']) $(id).addEventListener('input', modifie);
$('fRet').addEventListener('change', modifie);
$('vend').onchange = async () => {
  const v = $('vend').value;
  if (cur.lignes.length && !(await confirmer(`Changer de société fait passer le devis en ${C.VENDEURS[v].devise} et reprend sa TVA et ses conditions. Les prix seront repris de la grille ; ceux saisis à la main seront vidés.`, 'Changer'))) { $('vend').value = cur.vendeur; return; }
  lireFormulaire(); C.changerVendeur(cur, v, grille); Object.assign(cur, conditionsDe(reglages.vendeurs[v])); reglages.dernier = v; garderReglages(); remplir(); modifie();
};
function rendreLignes() {
  const T = C.calcule(cur), cmd = cur.statut === 'commande';
  $('lignes').innerHTML = T.cats.map(k => `<div class="cat">${esc(k.titre)}</div>` + k.lignes.map(l => `<div class="ligne" data-i="${l.i}">
    <div class="haut"><textarea data-k="designation" rows="1" dir="auto" aria-label="Désignation">${esc(l.designation)}</textarea>${cmd ? '' : '<button type="button" class="x" data-del aria-label="Retirer">×</button>'}</div>
    ${l.ref || l.contenance ? `<div class="muted">${esc([l.ref, l.contenance].filter(Boolean).join(' · '))}</div>` : ''}
    <div class="pl"><label>Quantité<input data-k="q" inputmode="numeric" class="num" value="${esc(l.q)}"></label><label>Prix TTC (${esc(cur.devise)})<input data-k="pu" inputmode="decimal" class="num" value="${esc(l.pu)}"></label><label>Remise %<input data-k="remise" inputmode="decimal" class="num" placeholder="0" value="${esc(l.remise)}"></label></div>
    <div class="tot"></div></div>`).join('')).join('') || '<p class="muted">Aucun produit. Ajoutez-en depuis votre grille.</p>';
  $('lignes').querySelectorAll('textarea').forEach(ajuster);
  $('lignes').querySelectorAll('[data-k]').forEach(el => el.addEventListener('input', () => { cur.lignes[+el.closest('.ligne').dataset.i][el.dataset.k] = el.value; if (el.tagName === 'TEXTAREA') ajuster(el); modifie(); }));
  $('lignes').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { cur.lignes.splice(+b.closest('.ligne').dataset.i, 1); rendreLignes(); modifie(); });
  rendreTotaux();
}
function rendreTotaux() {
  const T = C.calcule(cur), m = v => esc(C.montant(v, cur.devise));
  const parI = {}; T.cats.forEach(k => k.lignes.forEach(l => parI[l.i] = l));
  $('lignes').querySelectorAll('.ligne').forEach(d => { const l = parI[d.dataset.i]; if (!l) return;
    const ko = { designation: !String(l.designation).trim(), q: l._q == null, pu: l._pu == null, remise: l._rem == null };
    d.querySelectorAll('[data-k]').forEach(el => el.classList.toggle('miss', ko[el.dataset.k]));
    d.querySelector('.tot').textContent = l._tot == null ? 'À compléter' : C.montant(l._tot, cur.devise); });
  $('fRem').classList.toggle('miss', T.remGlob == null); $('fTva').classList.toggle('miss', T.tauxTva == null || T.tauxTva > 100);
  $('fAc').classList.toggle('miss', C.pct(cur.acompte) == null); $('fVal').classList.toggle('miss', C.qte(cur.validite) == null);
  const n = T.erreurs.length;
  $('tot').innerHTML = (T.remise ? `<div class="l"><span>Total avant remise</span><span>${m(T.brut)}</span></div><div class="l"><span>Remise</span><span>- ${m(T.remise)}</span></div>` : '')
    + `<div class="big">${m(T.ttc)}</div><small>TTC${n ? ` · ${n} ligne${n > 1 ? 's' : ''} à compléter` : ''}</small>
    <div class="l"><span>dont TVA ${esc(C.taux(T.tauxTva ?? 0, cur.devise))}</span><span>${m(T.tva)}</span></div><div class="l"><span>Total hors taxes</span><span>${m(T.ht)}</span></div>
    <div class="ech">${T.echeancier.map(([l, p, v]) => `<div class="l"><span>${esc(l)} (${esc(C.taux(p, cur.devise))})</span><span>${m(v)}</span></div>`).join('')}</div>`;
}

/* ---------- choix d'un produit ---------- */
const prixCle = () => C.VENDEURS[cur.vendeur].prix;
const filtrer = q => { const mots = q.toLowerCase().split(/\s+/).filter(Boolean); return grille.filter(g => { const s = [g.ref, g.categorie, g.designation, g.contenance].join(' ').toLowerCase(); return mots.every(m => s.includes(m)); }); };
$('addP').onclick = () => { $('picker').hidden = !$('picker').hidden; $('pickQ').value = ''; rendreChoix(); if (!$('picker').hidden) $('pickQ').focus(); };
$('pickQ').oninput = rendreChoix;
function rendreChoix() {
  const r = filtrer($('pickQ').value), k = prixCle();
  $('pickList').innerHTML = r.slice(0, 60).map(g => `<button type="button" data-g="${esc(g.id)}">${esc([g.designation, g.contenance].filter(Boolean).join(' · '))}<br><small>${esc([g.ref, g.categorie].filter(Boolean).join(' · '))} · ${g[k] == null ? 'prix non renseigné' : esc(C.montant(g[k], cur.devise)) + ' TTC'}</small></button>`).join('')
    + (r.length > 60 ? `<p class="muted" style="padding:0 10px">${r.length - 60} autres produits : précisez la recherche.</p>` : '')
    + `<button type="button"><b>Ligne libre</b> <small>(hors grille : livraison, coffret sur mesure…)</small></button>`;
  $('pickList').querySelectorAll('button').forEach(b => b.onclick = () => {
    const g = grille.find(x => x.id === b.dataset.g), deja = g && cur.lignes.find(l => l.gid === g.id);
    if (deja && C.qte(deja.q) != null) deja.q = C.qte(deja.q) + 1;
    else if (g) cur.lignes.push({ gid: g.id, ref: g.ref, categorie: g.categorie, designation: g.designation, contenance: g.contenance, q: 1, pu: C.saisie(g[k], cur.devise), remise: '' });
    else cur.lignes.push({ gid: null, ref: '', categorie: 'Divers', designation: $('pickQ').value.trim(), contenance: '', q: 1, pu: '', remise: '' });
    $('picker').hidden = true; rendreLignes(); modifie(); toast(deja ? 'Quantité augmentée.' : 'Ligne ajoutée.'); });
}

/* ---------- dictée des notes ---------- */
const Reco = window.SpeechRecognition || window.webkitSpeechRecognition; let reco = null;
$('mic').hidden = !Reco;
function couperMicro() { if (reco) reco.abort(); }
$('mic').onclick = () => {
  if (reco) { reco.stop(); return; }
  reco = new Reco(); reco.lang = 'fr-FR'; reco.interimResults = true; reco.continuous = true;
  reco.onresult = e => { let p = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const s = e.results[i][0].transcript; if (e.results[i].isFinal) { $('notes').value = ($('notes').value.trimEnd() + ' ' + s.trim()).trim(); modifie(); } else p += s; } $('partial').textContent = p; };
  reco.onerror = e => { if (e.error !== 'aborted' && e.error !== 'no-speech') toast('Dictée impossible (micro refusé ou pas de réseau).'); };
  reco.onend = () => { reco = null; $('partial').textContent = ''; $('mic').textContent = '🎤 Dicter'; $('mic').classList.remove('rec'); };
  try { reco.start(); $('mic').textContent = '■ Arrêter'; $('mic').classList.add('rec'); } catch { reco = null; }
};

/* ---------- signature ---------- */
const cv = $('sig'); let ctx, trace = false, encre = false;
function viderSignature() { const r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2; ctx = cv.getContext('2d'); ctx.scale(2, 2);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, r.width, r.height); ctx.lineWidth = 2.4; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = '#15110E'; encre = false; }
function rendreSignature() {
  const s = cur.signature, a = cur.accord; $('sigZone').hidden = $('accZone').hidden = !!(s || a); $('accX').hidden = !a || cur.statut === 'commande';
  $('accD').value = $('accD').max = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); $('sigImg').hidden = !s;
  $('sigState').textContent = s ? `Signé à l'écran le ${s.quand}.` : a ? `Accord écrit reçu par ${a.canal} le ${a.date}. Conservez le message du client.` : 'En face à face, le client signe avec le doigt une fois le devis complet.';
  if (s) $('sigImg').src = 'data:image/jpeg;base64,' + s.jpg; else if (!a) viderSignature();
}
const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointerdown', e => { trace = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pt(e)); });
cv.addEventListener('pointermove', e => { if (!trace) return; encre = true; ctx.lineTo(...pt(e)); ctx.stroke(); });
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { trace = false; });
$('sigClear').onclick = viderSignature;
$('sigOk').onclick = async () => {
  if (!complet()) return;
  if (!encre) { toast('Faites signer le client dans le cadre.'); return; }
  const o = document.createElement('canvas'); o.width = 600; o.height = Math.round(600 * cv.height / cv.width); o.getContext('2d').drawImage(cv, 0, 0, o.width, o.height);
  const d = new Date();
  cur.signature = { jpg: o.toDataURL('image/jpeg', 0.75).split(',')[1], w: o.width, h: o.height, quand: `${C.jma(d)} à ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`, empreinte: C.empreinte(cur) };
  rendreSignature(); if (await enregistrer()) toast('Signature enregistrée.');
};

/* ---------- accord à distance ---------- */
$('waB').onclick = () => {
  if (!complet()) return;
  if (dirty || !cur.id) { toast("Créez d'abord le PDF et envoyez-le au client."); return; }
  const tel = C.telWhatsApp(cur.client.tel, cur.vendeur);
  if (!tel) { toast('Numéro du client absent ou incomplet : utilisez par exemple +33 6 12 34 56 78.'); $('cTel').scrollIntoView({ block: 'center' }); return; }
  const cmd = cur.statut === 'commande', no = cur.cmdNumero || cur.numero, v = cur.vendeurFige || reglages.vendeurs[cur.vendeur];
  const texte = `Bonjour ${cur.client.nom},\n\nVoici ${cmd ? 'votre bon de commande' : 'votre devis'} n° ${no}, d'un montant de ${C.montant(C.calcule(cur).ttc, cur.devise)} TTC${cmd ? '' : `, valable jusqu'au ${C.echeance(cur.date, cur.validite)}`}. Le PDF vous est envoyé dans cette conversation.`
    + (cur.retractation ? '\nVos informations sur le droit de rétractation de 14 jours figurent en dernière page.' : '')
    + `\n\nPour confirmer, merci de répondre :\n« Bon pour accord, ${no}, commande avec obligation de paiement »\n\n${v.nom}`;
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texte)}`, '_blank', 'noopener');
};
$('accOk').onclick = async () => {
  if (!complet()) return;
  if (dirty || !cur.numero) { toast("Le client doit accepter un devis déjà envoyé : créez d'abord le PDF."); return; }
  const d = $('accD').value, iso = cur.date.split('/').reverse().join('-');
  if (!d || d > $('accD').max || d < iso) { toast(`Date non valide : entre le ${cur.date} et aujourd'hui.`); return; }
  cur.accord = { canal: $('accC').value, date: d.split('-').reverse().join('/'), no: cur.cmdNumero || cur.numero, empreinte: C.empreinte(cur) };
  if (await enregistrer()) toast('Accord enregistré.'); else cur.accord = null;
  rendreSignature();
};
$('accX').onclick = async () => { if (!(await confirmer("Retirer l'accord enregistré ?", 'Retirer'))) return; const a = cur.accord; cur.accord = null; if (!(await enregistrer())) cur.accord = a; rendreSignature(); };

/* ---------- enregistrement, PDF, commande ---------- */
// contrôles communs avant signature, PDF ou commande
function complet() {
  if (cur.statut !== 'commande') lireFormulaire();
  const T = C.calcule(cur), v = cur.vendeurFige || reglages.vendeurs[cur.vendeur];
  const err = !v.nom.trim() ? ['Renseignez d\'abord le nom de cette société dans Réglages.'] : cur.retractation && !(v.adresse.trim() && v.email.trim()) ? ['Page de rétractation : renseignez l\'adresse et l\'e-mail de la société dans Réglages.'] : !cur.client.nom ? ['Indiquez le nom du client.', 'cNom'] : !cur.lignes.length ? ['Ajoutez au moins un produit.', 'addP']
    : T.erreurs.length ? ['Complétez les cases jaunes (quantité ou prix).', 'lignes'] : !T.tauxOk || C.qte(cur.validite) == null ? ['Vérifiez la remise, la TVA, le paiement et la validité.', 'fRem'] : null;
  if (err) { toast(err[0]); if (err[1]) $(err[1]).scrollIntoView({ block: 'center' }); return false; }
  return true;
}
async function enregistrer() {
  if (cur.statut !== 'commande') lireFormulaire();
  const an = new Date().getFullYear(), compteurs = { ...reglages.compteurs }, d = structuredClone(cur);
  if (!d.id) d.id = nouvelId();
  if (!d.numero) d.numero = C.numero('DEV', d.vendeur, reglages.code, an, compteurs);
  if (d.statut === 'commande' && !d.cmdNumero) d.cmdNumero = C.numero('CMD', d.vendeur, reglages.code, an, compteurs);
  d.maj = Date.now();
  const r = { ...reglages, compteurs, dernier: d.vendeur };
  // le devis et le compteur de numéros sont écrits ensemble, ou pas du tout
  try { await tx(['devis', 'config'], t => { t.objectStore('config').put(r, 'reglages'); return t.objectStore('devis').put(d); }); }
  catch (e) { panne(e); return false; }
  reglages = r; cur = d; dirty = false; liste = [...liste.filter(x => x.id !== d.id), structuredClone(d)];
  $('eNum').textContent = d.cmdNumero || d.numero; return true;
}
let occupe = false;
const seul = fn => async () => { if (occupe) return; occupe = true; try { await fn(); } finally { occupe = false; } };
$('save').onclick = seul(async () => { if (await enregistrer()) toast(`${cur.cmdNumero || cur.numero} enregistré.`); });
$('pdf').onclick = seul(async () => {
  if (!complet() || ((dirty || !cur.id) && !(await enregistrer()))) return;
  try {
    await Promise.all([400, 700].map(w => document.fonts.load(`${w} 40px Poppins`)));
    const v = cur.vendeurFige || reglages.vendeurs[cur.vendeur], bytes = devisPDF(cur, v, reglages.logo || LOGO_HN);
    const client = cur.client.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40), nom = `${cur.statut === 'commande' ? 'Commande' : 'Devis'}_${cur.cmdNumero || cur.numero}${client && '_' + client}.pdf`;
    remettre(new Blob([bytes], { type: 'application/pdf' }), nom);
    if (!v.adresse || !v.identifiants) toast('Attention : adresse ou identifiants légaux absents dans Réglages.');
  } catch (e) { console.error(e); toast('Le PDF n\'a pas pu être créé.'); }
});
$('toCmd').onclick = seul(async () => {
  if (!complet()) return;
  if (!(await confirmer((cur.signature || cur.accord ? '' : 'Aucun accord du client n\'est enregistré. ') + 'Passer en bon de commande ? Le contenu sera verrouillé.', 'Passer en commande'))) return;
  const avant = structuredClone(cur);
  Object.assign(cur, { statut: 'commande', cmdDate: aujourdhui(), vendeurFige: { ...reglages.vendeurs[cur.vendeur] } });
  if (!(await enregistrer())) { cur = avant; return; }
  remplir(); rendreSignature(); $('picker').hidden = true; window.scrollTo(0, 0); toast(`Bon de commande ${cur.cmdNumero} créé.`);
});
$('dup').onclick = async () => {
  if (!(await quitter())) return;
  const d = structuredClone(liste.find(x => x.id === cur.id)); if (!d) { toast('Enregistrez d\'abord ce devis.'); dirty = true; return; }
  for (const k of ['numero', 'cmdNumero', 'cmdDate', 'vendeurFige']) delete d[k];
  ouvrir({ ...d, id: null, statut: 'devis', date: aujourdhui(), signature: null, accord: null }); dirty = true; toast('Copie ouverte. Vérifiez les prix : ils viennent de l\'ancien devis.');
};
$('del').onclick = async () => {
  if (!(await confirmer(`Supprimer définitivement ${cur.cmdNumero || cur.numero || 'ce devis'} ?`, 'Supprimer'))) return;
  if (cur.id) { try { await tx(['devis'], t => t.objectStore('devis').delete(cur.id)); } catch (e) { panne(e); return; } liste = liste.filter(d => d.id !== cur.id); }
  dirty = false; couperMicro(); rendreListe(); show('list');
};

/* ---------- grille tarifaire ---------- */
function rendreGrille() {
  const r = filtrer($('gQ').value), parCat = {}; r.forEach(g => (parCat[g.categorie] = parCat[g.categorie] || []).push(g));
  const s = k => grille.filter(g => g[k] == null).length;
  $('gInfo').textContent = grille.length ? `${grille.length} produit${grille.length > 1 ? 's' : ''} · sans prix EUR : ${s('eur')} · sans prix CHF : ${s('chf')}` : 'Votre grille est vide. Ajoutez vos produits un par un, ou importez-les depuis Excel.';
  const px = (g, k, d) => g[k] == null ? `<span class="miss">${d} à saisir</span>` : esc(C.montant(g[k], d));
  $('gList').innerHTML = Object.keys(parCat).sort(C.trierCategories).map(k => `<div class="cat">${esc(k)}</div>` + parCat[k].map(g => `<button class="prod" data-id="${esc(g.id)}"><span>${esc([g.designation, g.contenance].filter(Boolean).join(' · '))}<br><span class="muted">${esc(g.ref)}</span></span><span class="r">${px(g, 'eur', 'EUR')}<br>${px(g, 'chf', 'CHF')}</span></button>`).join('')).join('');
  $('gList').querySelectorAll('button').forEach(b => b.onclick = () => editerProduit(grille.find(g => g.id === b.dataset.id)));
}
$('gQ').oninput = rendreGrille;
$('gAdd').onclick = () => editerProduit(null);
function editerProduit(g) {
  $('cats').innerHTML = [...new Set([...C.CATEGORIES, ...grille.map(x => x.categorie)])].map(c => `<option value="${esc(c)}">`).join('');
  const v = g || { ref: '', categorie: '', designation: '', contenance: '', eur: null, chf: null };
  const pr = k => v[k] == null ? '' : v[k].toFixed(2).replace('.', ',');
  dialogue(`<h2>${g ? 'Modifier le produit' : 'Nouveau produit'}</h2><label for="pDes">Désignation</label><input id="pDes" value="${esc(v.designation)}">
    <label for="pCat">Catégorie (choisissez ou écrivez la vôtre)</label><input id="pCat" list="cats" value="${esc(v.categorie)}">
    <div class="grid2"><div><label for="pRef">Référence</label><input id="pRef" value="${esc(v.ref)}"></div><div><label for="pCon">Contenance</label><input id="pCon" placeholder="50 ml" value="${esc(v.contenance)}"></div>
    <div><label for="pEur">Prix TTC en EUR</label><input id="pEur" class="num" inputmode="decimal" value="${pr('eur')}"></div><div><label for="pChf">Prix TTC en CHF</label><input id="pChf" class="num" inputmode="decimal" value="${pr('chf')}"></div></div>
    <div class="row">${g ? '<button class="btn" id="pDel">Supprimer</button>' : ''}<button class="btn" id="pNo">Annuler</button><button class="btn pri" id="pOk">Enregistrer</button></div>`);
  $('pNo').onclick = fermer;
  if (g) $('pDel').onclick = async () => { if (await confirmer(`Retirer « ${g.designation} » de la grille ? Les devis existants ne changent pas.`, 'Retirer')) { grille = grille.filter(x => x !== g); garderGrille(); rendreGrille(); } };
  $('pOk').onclick = () => {
    const n = { id: g?.id || nouvelId(), ref: $('pRef').value.trim(), categorie: $('pCat').value.trim() || 'Divers', designation: $('pDes').value.trim(), contenance: $('pCon').value.trim(), eur: C.num($('pEur').value), chf: C.num($('pChf').value) };
    if (!n.designation) { toast('La désignation est obligatoire.'); return; }
    for (const [id, k] of [['pEur', 'eur'], ['pChf', 'chf']]) if ($(id).value.trim() && n[k] == null) { $(id).classList.add('miss'); toast('Prix illisible : utilisez la forme 12,50.'); return; }
    if (n.ref && grille.some(x => x !== g && x.ref === n.ref)) { toast('Cette référence existe déjà.'); return; }
    if (g) Object.assign(g, n); else grille.push(n);
    fermer(); garderGrille(); rendreGrille();
  };
}
$('gExp').onclick = () => remettre(new Blob([C.versCSV(grille)], { type: 'text/csv' }), 'grille-cosmetiques.csv');
$('gImp').onclick = () => choisir('.csv,text/csv,text/plain', async f => {
  try {
    const b = await f.arrayBuffer(); let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { s = new TextDecoder('windows-1252').decode(b); }
    if (s.startsWith('PK')) throw new Error('Ce fichier est au format Excel : enregistrez-le d\'abord au format CSV.');
    const { grille: g, bilan } = C.importer(grille, s, nouvelId), il = bilan.illisibles;
    if (!(await confirmer(`${bilan.ajoutes} produit(s) à ajouter, ${bilan.modifies} à mettre à jour.` + (bilan.ignorees ? ` ${bilan.ignorees} ligne(s) sans désignation ignorée(s).` : '') + (il.length ? ` Prix illisibles, laissés vides : ${il.slice(0, 5).join(', ')}${il.length > 5 ? '…' : ''}.` : ''), 'Importer'))) return;
    grille = g; await garderGrille(); rendreGrille(); toast('Grille importée.');
  } catch (e) { toast(e.message || 'Fichier illisible.'); }
});

/* ---------- réglages ---------- */
const CHAMPS = [['nom', 'Nom de la société'], ['activite', 'Activité ou slogan'], ['adresse', 'Adresse', 1], ['tel', 'Téléphone'], ['email', 'E-mail'], ['site', 'Site ou réseau social'], ['identifiants', '', 1], ['tva', 'TVA par défaut (%)'], ['mentionTva', 'Mention TVA (si besoin)'], ['acompte', 'À payer à la commande (%)'], ['validite', 'Validité des devis (jours)'], ['conditions', 'Conditions par défaut (une par ligne)', 1]];
const IDENT = { FR: 'Identifiants légaux (forme, capital, SIREN, RCS, n° TVA)', CH: 'Identifiants légaux (IDE, n° TVA, registre du commerce)' };
function rendreReglages() {
  $('vendeurs').innerHTML = Object.entries(C.VENDEURS).map(([k, v]) => `<div class="card" data-v="${k}"><h2>Société ${v.pays} (${v.devise})</h2>` + CHAMPS.map(([c, l, long]) => { const id = `r${k}${c}`, val = esc(reglages.vendeurs[k][c]);
    return `<label for="${id}">${esc(l || IDENT[k])}</label>` + (long ? `<textarea id="${id}" data-c="${c}" class="court">${val}</textarea>` : `<input id="${id}" data-c="${c}" value="${val}">`); }).join('')
    + `<label class="chk"><input type="checkbox" data-ret id="r${k}ret" ${reglages.vendeurs[k].retractation ? 'checked' : ''}> Joindre la page de rétractation aux nouveaux devis</label>
    <label for="r${k}rtx">Texte de rétractation (à faire valider ; « # » devant un titre)</label><textarea id="r${k}rtx" data-c="retractationTexte">${esc(reglages.vendeurs[k].retractationTexte)}</textarea>` + '</div>').join('');
  $('vendeurs').querySelectorAll('[data-ret]').forEach(el => el.onchange = () => { reglages.vendeurs[el.closest('[data-v]').dataset.v].retractation = el.checked; garderReglages(); });
  $('vendeurs').querySelectorAll('[data-c]').forEach(el => el.addEventListener('change', () => {
    const c = el.dataset.c, val = el.value.trim();
    const ok = c === 'tva' ? C.num(val) != null && C.num(val) <= 100 : c === 'acompte' ? C.pct(val) != null : c === 'validite' ? C.qte(val) != null : c === 'retractationTexte' ? !!val : true;
    el.classList.toggle('miss', !ok); if (!ok) { toast('Valeur non valide, non enregistrée.'); return; }
    reglages.vendeurs[el.closest('[data-v]').dataset.v][c] = val; garderReglages(); rendreMarque(); }));
  $('rCode').value = reglages.code; $('logoX').hidden = !reglages.logo;
  $('sauvInfo').textContent = reglages.sauvegarde ? `Dernière sauvegarde : ${C.jma(new Date(reglages.sauvegarde))}.` : 'Aucune sauvegarde pour le moment.';
}
$('rCode').onchange = () => { reglages.code = $('rCode').value = $('rCode').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); garderReglages(); };
$('logoX').onclick = () => { reglages.logo = null; garderReglages(); rendreMarque(); rendreReglages(); };
$('logoB').onclick = () => choisir('image/*', f => {
  const img = new Image(), u = URL.createObjectURL(f);
  img.onload = () => { const n = 400, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = n; x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
    const w0 = img.naturalWidth || n, h0 = img.naturalHeight || n, r = Math.min(n / w0, n / h0) * 0.94; x.drawImage(img, (n - w0 * r) / 2, (n - h0 * r) / 2, w0 * r, h0 * r); URL.revokeObjectURL(u);
    reglages.logo = { jpg: c.toDataURL('image/jpeg', 0.9).split(',')[1], w: n, h: n }; garderReglages(); rendreMarque(); rendreReglages(); };
  img.onerror = () => toast('Image illisible.'); img.src = u; });

$('sauv').onclick = async () => {
  reglages.sauvegarde = Date.now(); await garderReglages(); rendreReglages();
  remettre(new Blob([JSON.stringify({ app: 'devis-cosmetiques', v: 2, reglages, grille, devis: liste })], { type: 'application/json' }), `sauvegarde-cosmetiques-${new Date().toISOString().slice(0, 10)}.json`);
};
$('rest').onclick = () => choisir('.json,application/json', async f => {
  let d; try { d = JSON.parse(await f.text()); } catch { /* traité ci-dessous */ }
  const b64 = s => s == null || (/^[A-Za-z0-9+/=]+$/.test(s.jpg) && s.w > 0 && s.h > 0);
  const valide = d?.app === 'devis-cosmetiques' && d.v === 2 && d.reglages?.vendeurs?.FR && d.reglages.vendeurs.CH && b64(d.reglages.logo) && Array.isArray(d.grille) && Array.isArray(d.devis)
    && d.devis.every(x => x?.id && C.VENDEURS[x.vendeur] && x.client && Array.isArray(x.lignes) && Array.isArray(x.precisions) && Array.isArray(x.conditions) && b64(x.signature));
  if (d?.app === 'devis-cosmetiques' && d.v === 1) { toast('Sauvegarde de la première version, avec des prix HT : elle ne peut pas être reprise en TTC.'); return; }
  if (!valide) { toast("Ce fichier n'est pas une sauvegarde de cette application."); return; }
  if (!(await confirmer(`Remplacer TOUT le contenu de cet appareil (${liste.length} devis, ${grille.length} produits) par la sauvegarde (${d.devis.length} devis, ${d.grille.length} produits) ?`, 'Remplacer'))) return;
  const r = completer(d.reglages), compteurs = { ...r.compteurs };
  // une ancienne sauvegarde ne doit pas faire réattribuer un numéro déjà donné
  for (const [k, n] of Object.entries(reglages.compteurs)) compteurs[k] = Math.max(n, compteurs[k] || 0);
  r.compteurs = compteurs;
  try { await tx(['devis', 'config'], t => { const s = t.objectStore('devis'), c = t.objectStore('config'); s.clear(); d.devis.forEach(x => s.put(x)); c.put(d.grille, 'grille'); return c.put(r, 'reglages'); }); } catch (e) { panne(e); return; }
  reglages = r; grille = d.grille; liste = d.devis; rendreMarque(); rendreReglages(); toast('Sauvegarde restaurée.');
});

/* ---------- démarrage ---------- */
(async () => {
  try {
    reglages = completer(await lire('reglages')); grille = (await lire('grille')) || [];
    liste = (await tx(['devis'], t => t.objectStore('devis').getAll())) || [];
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) { console.error(e); toast('Stockage indisponible : quittez la navigation privée.'); }
  rendreMarque(); rendreListe(); document.body.dataset.pret = '1';
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
}

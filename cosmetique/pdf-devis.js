'use strict';
/* Mise en page A4 du devis et du bon de commande (adaptée du modèle « Devis chantier LAMAALAM ») */
globalThis.devisPDF = function (dv, ENT, logo) {
  const C = Calcul, doc = new PDFLib.Doc(POLICES), T = C.calcule(dv);
  const M = 15, PW = 210, BG = '#14100D', ACC = '#7A4E2D', CLAIR = '#D9B99B', CR = '#F7EFE6', MU = '#BFAE9E', GR = '#6B5C50', TINT = '#EFE2D3', BOX = '#F8F3ED', FIL = '#E3D5C5';
  const TOP = 40, BOTTOM = 273, commande = dv.statut === 'commande', dev = dv.devise;
  const titre = commande ? 'BON DE COMMANDE' : 'DEVIS', no = commande ? dv.cmdNumero : dv.numero;
  const mt = v => C.montant(v, dev), nb = v => C.nombre(v, dev);
  const ajuste = (s, f, size, max) => { while (size > 5 && doc.width(s, f, size) > max * 72 / 25.4) size -= 0.3; return size; };
  let y = 0;
  const page = () => {
    doc.addPage(); doc.rect(0, 0, PW, 30, BG); doc.rect(0, 30, PW, 1.2, ACC);
    if (logo) doc.image('logo', logo.jpg, logo.w, logo.h, M, 4, 22, 22);
    const x = logo ? M + 26 : M, larg = 128 - x;
    doc.text(x, 15, ENT.nom, { font: 'B', size: ajuste(ENT.nom, 'B', 17, larg), color: CR, bg: BG });
    if (ENT.activite) doc.text(x, 21.5, ENT.activite, { size: ajuste(ENT.activite, 'R', 7.5, larg), color: MU, bg: BG });
    doc.text(PW - M, 15, titre, { font: 'B', size: commande ? 14 : 19, color: CLAIR, align: 'right' });
    doc.text(PW - M, 21.5, `N° ${no}  ·  ${commande ? dv.cmdDate : dv.date}`, { size: 8.5, color: CR, align: 'right' });
    doc.line(M, 279, PW - M, 279, MU);
    const pied = [[ENT.nom, ...ENT.adresse.split('\n').map(s => s.trim()).filter(Boolean)].join(', '), [ENT.tel, ENT.email, ENT.site].filter(Boolean).join(' · '), ENT.identifiants.replace(/\s*\n\s*/g, ' · ')].filter(Boolean);
    pied.forEach((l, i) => doc.text(PW / 2, 283 + i * 3.6, l, { size: ajuste(l, 'R', 6.8, 160), color: GR, align: 'center' }));
    doc.text(PW - M, 283, `Page ${doc.pages.length}`, { size: 6.8, color: GR, align: 'right' });
    y = TOP;
  };
  const need = h => { if (y + h > BOTTOM) page(); };
  page();

  // Client et offre
  const half = (PW - 2 * M) / 2, c = dv.client || {};
  const col = l => l.filter(x => x[0]).flatMap(([s, f]) => doc.wrap(s, f, 9, half - 6).map(t => [t, f]));
  const A = col([[c.nom, 'B'], [c.adresse, 'R'], [c.tel, 'R'], [c.email, 'R']]);
  const B = col([[commande ? `Commande du ${dv.cmdDate}` : `Valable jusqu'au ${C.echeance(dv.date, dv.validite)}`, 'B'],
    [commande ? `Selon le devis ${dv.numero} du ${dv.date}` : `Durée de l'offre : ${dv.validite} jours`, 'R'], [`Prix en ${dev === 'CHF' ? 'francs suisses (CHF)' : 'euros (EUR)'}`, 'R']]);
  const hBox = Math.max(A.length, B.length) * 4.8 + 5;
  doc.text(M, y, 'CLIENT', { font: 'B', size: 7.5, color: ACC }); doc.text(M + half, y, commande ? 'COMMANDE' : 'OFFRE', { font: 'B', size: 7.5, color: ACC });
  y += 2.5; doc.rect(M, y, PW - 2 * M, hBox, BOX);
  A.forEach(([l, f], i) => doc.text(M + 3, y + 6 + i * 4.8, l, { font: f, size: 9, bg: BOX }));
  B.forEach(([l, f], i) => doc.text(M + half + 3, y + 6 + i * 4.8, l, { font: f, size: 9, bg: BOX }));
  y += hBox + 7;

  // Tableau
  const rem = T.cats.some(k => k.lignes.some(l => l._rem > 0));
  const X = { ref: M + 1.5, des: M + 25, q: rem ? 129 : 143, pu: rem ? 153 : 167, rem: 169, tot: PW - M - 1.5 }, DW = X.q - 12 - X.des;
  const head = () => { doc.rect(M, y, PW - 2 * M, 7, BG);
    [['Réf.', X.ref], ['Désignation', X.des], ['Qté', X.q, 'right'], ['P.U. TTC', X.pu, 'right'], ...(rem ? [['Remise', X.rem, 'right']] : []), ['Total TTC', X.tot, 'right']]
      .forEach(([s, x, align]) => doc.text(x, y + 4.6, s, { font: 'B', size: 8, color: CR, align })); y += 7; };
  const prep = l => { const d = doc.wrap([l.designation, l.contenance].filter(Boolean).join(' · '), 'R', 8.5, DW), r = doc.wrap(l.ref || '', 'R', 7.5, 21); return { d, r, h: Math.max(d.length, r.length) * 4.1 + 3.4 }; };
  head();
  for (const k of T.cats) {
    need(7 + prep(k.lignes[0]).h); if (y === TOP) head();
    doc.rect(M, y, PW - 2 * M, 7, TINT); doc.line(M, y + 7, PW - M, y + 7, ACC, 0.8);
    doc.text(X.ref, y + 4.8, k.titre.toUpperCase(), { font: 'B', size: 8.5, bg: TINT }); y += 7;
    for (const l of k.lignes) {
      const { d, r, h } = prep(l); need(h); if (y === TOP) head();
      const b = y + 4.6;
      r.forEach((s, i) => doc.text(X.ref, b + i * 4.1, s, { size: 7.5, color: GR }));
      d.forEach((s, i) => doc.text(X.des, b + i * 4.1, s, { size: 8.5 }));
      doc.text(X.q, b, String(l._q), { size: 8.5, align: 'right' }); doc.text(X.pu, b, nb(l._pu), { size: 8.5, align: 'right' });
      if (l._rem > 0) doc.text(X.rem, b, C.taux(l._rem, dev), { size: 8.5, align: 'right' });
      doc.text(X.tot, b, nb(l._tot), { font: 'B', size: 8.5, align: 'right' });
      y += h; doc.line(M, y, PW - M, y, FIL, 0.3);
    }
    if (T.cats.length > 1) { need(8); doc.text(X.pu, y + 4.8, `Sous-total ${k.titre}`, { size: 8.5, color: GR, align: 'right' });
      doc.text(X.tot, y + 4.8, nb(k.st), { font: 'B', size: 8.5, align: 'right' }); y += 8; }
  }

  // Totaux
  const tot = T.remise ? [['Total avant remise', mt(T.brut)], [`Remise ${C.taux(T.remGlob, dev)}`, '- ' + mt(T.remise)]] : [];
  need(tot.length * 6 + 32); y += 3; const x0 = PW - M - 86; doc.line(x0, y, PW - M, y, ACC, 0.6);
  tot.forEach(([l, v]) => { y += 6; doc.text(PW - M - 44, y, l, { size: 9, align: 'right' }); doc.text(PW - M - 2, y, v, { size: 9, align: 'right' }); });
  y += 3; doc.rect(x0, y, 86, 10, BG);
  doc.text(PW - M - 44, y + 6.7, 'TOTAL TTC', { font: 'B', size: 11, color: CR, align: 'right' });
  doc.text(PW - M - 2, y + 6.7, mt(T.ttc), { font: 'B', size: ajuste(mt(T.ttc), 'B', 11, 40), color: CLAIR, align: 'right' });
  y += 15;
  [[`dont TVA ${C.taux(T.tauxTva, dev)}`, mt(T.tva)], ['Total hors taxes', mt(T.ht)]].forEach(([l, v]) => { doc.text(PW - M - 44, y, l, { size: 8.5, color: GR, align: 'right' }); doc.text(PW - M - 2, y, v, { size: 8.5, color: GR, align: 'right' }); y += 4.8; });
  y += 4;
  const para = (s, size = 8.5) => doc.wrap(s, 'R', size, PW - 2 * M - 4).forEach(l => { need(4.4); doc.text(M, y, l, { size }); y += 4.4; });
  para(`${commande ? 'Arrêté le présent bon de commande' : 'Arrêté le présent devis'} à la somme de : ${C.lettres(T.ttc, dev)} TTC.`, 9);
  if (dv.mentionTva) para(dv.mentionTva);
  y += 3;
  const section = (t, items) => { if (!items || !items.length) return; need(14); doc.text(M, y, t, { font: 'B', size: 8, color: ACC }); y += 4.8; items.forEach(i => para('• ' + i)); y += 3; };
  section('PRÉCISIONS', dv.precisions);
  section('CONDITIONS', [...dv.conditions, ...(dv.retractation ? ['Droit de rétractation de quatorze jours : informations et formulaire en dernière page.'] : [])]);

  need(16 + T.echeancier.length * 6.2 + 42); // paiement et signatures restent sur la même page
  doc.text(M, y, 'PAIEMENT', { font: 'B', size: 8, color: ACC }); y += 2.5;
  T.echeancier.forEach(([l, p, v]) => { doc.text(M + 2, y + 4.3, l, { size: 8.5 }); doc.text(M + 128, y + 4.3, C.taux(p, dev), { size: 8.5, align: 'right' });
    doc.text(PW - M - 2, y + 4.3, mt(v), { font: 'B', size: 8.5, align: 'right' }); y += 6.2; doc.line(M, y, PW - M, y, FIL, 0.3); });
  y += 8;

  // Signatures
  const sw = (PW - 2 * M - 6) / 2, xs = M + sw + 6;
  const pour = `Pour ${ENT.nom}`; doc.text(M, y, pour, { font: 'B', size: ajuste(pour, 'B', 8.5, sw) }); doc.text(M, y + 4, 'Cachet et signature', { size: 8.5 });
  doc.text(xs, y, 'Bon pour accord du client', { font: 'B', size: 8.5 }); doc.text(xs, y + 4, 'Date et signature', { size: 8.5 });
  y += 6.5; doc.rect(M, y, sw, 28, null, MU); doc.rect(xs, y, sw, 28, null, MU);
  const s = dv.signature;
  if (s) { const r = Math.min((sw - 4) / s.w, 22 / s.h); doc.image('sig', s.jpg, s.w, s.h, xs + (sw - s.w * r) / 2, y + 1.5, s.w * r, s.h * r);
    doc.text(xs + 2, y + 26.5, `Signé à l'écran le ${s.quand}`, { size: 6.8, color: GR }); }
  else if (dv.accord) { doc.text(xs + 3, y + 7, 'Accord écrit du client', { font: 'B', size: 9 }); doc.text(xs + 3, y + 12, `reçu par ${dv.accord.canal} le ${dv.accord.date}`, { size: 9 }); doc.text(xs + 3, y + 17, `sur le document n° ${dv.accord.no}`, { size: 9 }); }
  // Page de rétractation : information puis formulaire à découper
  if (dv.retractation) {
    page();
    const L = PW - 2 * M, SZ = 8, H = 3.9, tel = [ENT.tel, ENT.email].filter(Boolean).join(', ');
    const coord = [ENT.nom, ENT.adresse.replace(/\s*\n\s*/g, ', '), tel].filter(Boolean).join(', ');
    doc.text(M, y, 'DROIT DE RÉTRACTATION', { font: 'B', size: 12, color: ACC }); y += 6.5;
    ENT.retractationTexte.replaceAll('{coordonnees}', coord).split('\n').map(s => s.trim()).filter(Boolean).forEach(s => {
      if (s[0] === '#') { need(14); y += 1; doc.text(M, y, s.replace(/^#+\s*/, ''), { font: 'B', size: 9 }); y += 4.6; return; }
      doc.wrap(s, 'R', SZ, L).forEach(l => { need(H); doc.text(M, y, l, { size: SZ }); y += H; }); y += 1.4; });
    const dest = doc.wrap(`À l'attention de ${coord} :`, 'R', SZ, L - 8), objet = doc.wrap(`Je/nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la vente du bien (*) ci-dessous (${commande ? 'commande' : 'devis'} n° ${no}) :`, 'R', SZ, L - 8);
    const champs = ['', 'Commandé le (*) / reçu le (*) :', 'Nom du (des) consommateur(s) :', 'Adresse du (des) consommateur(s) :', 'Signature du (des) consommateur(s) (uniquement si ce formulaire est envoyé sur papier) :', 'Date :'];
    const hF = 21 + (dest.length + objet.length) * H + champs.length * 7.2;
    y += 2; need(hF); doc.rect(M, y, L, hF, null, MU); y += 6;
    doc.text(M + 4, y, 'MODÈLE DE FORMULAIRE DE RÉTRACTATION', { font: 'B', size: 9, color: ACC }); y += 4.6;
    doc.text(M + 4, y, 'Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.', { size: 7.5, color: GR }); y += 5;
    dest.concat(objet).forEach(l => { doc.text(M + 4, y, l, { size: SZ }); y += H; }); y += 2.5;
    champs.forEach(l => { doc.text(M + 4, y, l, { size: SZ }); doc.line(M + 4 + (l ? doc.width(l, 'R', SZ) / 72 * 25.4 + 2 : 0), y + 0.8, PW - M - 4, y + 0.8, MU, 0.4); y += 7.2; });
    doc.text(M + 4, y - 1.5, '(*) Rayez la mention inutile.', { size: 7, color: GR });
  }
  return doc.build();
};

'use strict';
/* Règles de calcul, sans accès à l'écran : testées par test/calcul.test.js */
globalThis.Calcul = (() => {
  const VENDEURS = {
    FR: { pays: 'France', devise: 'EUR', tva: '20', prix: 'eur' },
    CH: { pays: 'Suisse', devise: 'CHF', tva: '8.1', prix: 'chf' },
  };
  const CATEGORIES = ['Soins du visage', 'Soins du corps', 'Soins des cheveux', 'Maquillage', 'Parfums', 'Hygiène', 'Accessoires', 'Coffrets'];

  // « 1 234,50 », « 1'234.50 », « 12 » → nombre ; tout le reste (vide, négatif, 3 décimales) → null
  function num(v) {
    if (v == null || v === '') return null;
    let s = String(v).replace(/[\s\u00a0\u202f'’]/g, '');
    const p = s.lastIndexOf('.'), c = s.lastIndexOf(',');
    if (p >= 0 && c >= 0) s = p > c ? s.replace(/,/g, '') : s.replace(/\./g, '');
    return /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(',', '.')) : null;
  }
  const qte = v => { const n = num(v); return n != null && n > 0 && Number.isInteger(n) ? n : null; };
  const pct = v => { if (v == null || v === '') return 0; const n = num(v); return n != null && n <= 100 ? n : null; };
  const r2 = v => Math.round(v * 100 + 1e-6) / 100;

  function nombre(v, devise) {
    if (v == null) return '';
    const [e, d] = Number(v).toFixed(2).split('.');
    return devise === 'CHF' ? e.replace(/\B(?=(\d{3})+$)/g, '’') + '.' + d : e.replace(/\B(?=(\d{3})+$)/g, '\u00a0') + ',' + d;
  }
  // prix prêt à être modifié dans un champ : « 19,90 » ou « 19.90 »
  const saisie = (v, devise) => v == null ? '' : v.toFixed(2).replace('.', devise === 'CHF' ? '.' : ',');
  const montant = (v, devise) => devise === 'CHF' ? 'CHF\u00a0' + nombre(v, devise) : nombre(v, devise) + '\u00a0€';
  const taux = (n, devise) => String(n).replace('.', devise === 'CHF' ? '.' : ',') + '\u00a0%';

  const rang = c => { const i = CATEGORIES.indexOf(c); return i >= 0 ? i : c === 'Divers' ? 100 : 99; };
  const trierCategories = (a, b) => rang(a) - rang(b) || a.localeCompare(b, 'fr');

  function calcule(dv) {
    const parCat = {}, erreurs = [];
    (dv.lignes || []).forEach((l, i) => {
      const q = qte(l.q), pu = num(l.pu), rem = pct(l.remise);
      const ok = q != null && pu != null && rem != null && !!String(l.designation || '').trim();
      if (!ok) erreurs.push(i);
      const c = l.categorie || 'Divers';
      (parCat[c] = parCat[c] || []).push({ ...l, i, _q: q, _pu: pu, _rem: rem, _tot: ok ? r2(q * pu * (1 - rem / 100)) : null });
    });
    const cats = Object.keys(parCat).sort(trierCategories).map(titre => ({ titre, lignes: parCat[titre], st: r2(parCat[titre].reduce((a, l) => a + (l._tot || 0), 0)) }));
    const brut = r2(cats.reduce((a, c) => a + c.st, 0));
    const remGlob = pct(dv.remise), tauxTva = num(dv.tva);
    const tvaOk = tauxTva != null && tauxTva <= 100, acOk = pct(dv.acompte) != null;
    // les prix sont TTC : la TVA est extraite du total, elle ne s'y ajoute pas
    const remise = r2(brut * (remGlob || 0) / 100), ttc = r2(brut - remise);
    const ht = r2(ttc / (1 + (tvaOk ? tauxTva : 0) / 100)), tva = r2(ttc - ht);
    const ac = pct(dv.acompte) || 0, mtAc = r2(ttc * ac / 100);
    const echeancier = ac >= 100 ? [['Paiement à la commande', 100, ttc]]
      : ac <= 0 ? [['Paiement à la livraison', 100, ttc]]
      : [['Acompte à la commande', ac, mtAc], ['Solde à la livraison', r2(100 - ac), r2(ttc - mtAc)]];
    return { cats, brut, remGlob, remise, ht, tauxTva, tva, ttc, echeancier, erreurs, tauxOk: remGlob != null && tvaOk && acOk };
  }

  /* Montant en lettres ; en Suisse : septante et nonante */
  const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
  function mots(n, ch) {
    const D = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante', ...(ch ? { 7: 'septante', 9: 'nonante' } : {}) };
    const lt100 = n => {
      if (n <= 16) return U[n]; if (n < 20) return 'dix-' + U[n - 10];
      const d = Math.floor(n / 10), u = n % 10;
      if (d === 8) return u ? 'quatre-vingt-' + U[u] : 'quatre-vingts';
      if (!D[d]) return d === 7 && u === 1 ? 'soixante et onze' : (d === 7 ? 'soixante-' : 'quatre-vingt-') + lt100(10 + u);
      return u === 0 ? D[d] : u === 1 ? D[d] + ' et un' : D[d] + '-' + U[u];
    };
    const lt1000 = n => { const c = Math.floor(n / 100), r = n % 100; if (!c) return lt100(r);
      return (c === 1 ? 'cent' : U[c] + ' cent' + (r ? '' : 's')) + (r ? ' ' + lt100(r) : ''); };
    if (!n) return 'zéro';
    const p = [];
    for (const [v, s] of [[1e9, 'milliard'], [1e6, 'million']]) { const q = Math.floor(n / v); n %= v; if (q) p.push(mots(q, ch) + ' ' + s + (q > 1 ? 's' : '')); }
    const m = Math.floor(n / 1000); n %= 1000;
    if (m) p.push(m === 1 ? 'mille' : lt1000(m).replace(/(cent|vingt)s$/, '$1') + ' mille');
    if (n) p.push(lt1000(n));
    return p.join(' ');
  }
  function lettres(v, devise) {
    const c = Math.round(v * 100), e = Math.floor(c / 100), ct = c % 100, ch = devise === 'CHF';
    const de = e >= 1e6 && e % 1e6 === 0, s = e > 1 ? 's' : '';
    let t = mots(e, ch) + (ch ? `${de ? ' de' : ''} franc${s} suisse${s}` : `${de ? " d'" : ' '}euro${s}`);
    if (ct) t += ' et ' + mots(ct, ch) + ' centime' + (ct > 1 ? 's' : '');
    return t[0].toUpperCase() + t.slice(1);
  }

  /* Dates JJ/MM/AAAA et numéros */
  const jma = d => [d.getDate(), d.getMonth() + 1, d.getFullYear()].map(n => String(n).padStart(2, '0')).join('/');
  function echeance(date, jours) { const [j, m, a] = date.split('/').map(Number); return jma(new Date(a, m - 1, j + (qte(jours) || 30))); }
  // compteurs : dernier numéro attribué par préfixe, conservé même si le devis est supprimé
  function numero(type, vendeur, code, annee, compteurs) {
    const pre = [type, vendeur, code, annee].filter(Boolean).join('-');
    const n = (compteurs[pre] || 0) + 1; compteurs[pre] = n;
    return `${pre}-${String(n).padStart(3, '0')}`;
  }

  /* Changer de société change la devise : un prix saisi dans l'autre devise ne doit jamais rester */
  function changerVendeur(dv, vendeur, grille) {
    const k = VENDEURS[vendeur].prix;
    dv.vendeur = vendeur; dv.devise = VENDEURS[vendeur].devise;
    dv.lignes.forEach(l => { const g = l.gid && grille.find(x => x.id === l.gid); l.pu = saisie(g?.[k], dv.devise); });
    return dv;
  }

  // ce que le client signe : si cela change, la signature ne vaut plus
  const empreinte = d => JSON.stringify([d.vendeur, d.devise, d.date, d.client, d.lignes.map(l => [l.ref, l.designation, l.contenance, String(l.q), String(l.pu), String(l.remise || '')]),
    String(d.remise || ''), String(d.tva), d.mentionTva || '', String(d.acompte), String(d.validite), d.precisions, d.conditions]);

  /* Grille : échange avec Excel (CSV, point-virgule) */
  const COLS = [['id', 'ID (ne pas modifier)'], ['ref', 'Référence'], ['categorie', 'Catégorie'], ['designation', 'Désignation'], ['contenance', 'Contenance'], ['eur', 'Prix TTC EUR'], ['chf', 'Prix TTC CHF']];
  function versCSV(grille) {
    const c = v => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '\ufeff' + [COLS.map(x => x[1]), ...grille.map(g => COLS.map(([k]) => (k === 'eur' || k === 'chf') && g[k] != null ? g[k].toFixed(2).replace('.', ',') : g[k]))]
      .map(l => l.map(c).join(';')).join('\r\n') + '\r\n';
  }
  function lireCSV(txt) {
    txt = txt.replace(/^\ufeff/, '').replace(/^sep=.\r?\n/i, '');
    const l1 = txt.split('\n', 1)[0], sep = [';', '\t', ','].sort((a, b) => l1.split(b).length - l1.split(a).length)[0];
    const out = []; let row = [], cel = '', q = false;
    for (let i = 0; i < txt.length; i++) { const ch = txt[i];
      if (q) { if (ch !== '"') cel += ch; else if (txt[i + 1] === '"') { cel += '"'; i++; } else q = false; }
      else if (ch === '"' && cel === '') q = true;
      else if (ch === sep) { row.push(cel); cel = ''; }
      else if (ch === '\n') { row.push(cel.replace(/\r$/, '')); out.push(row); row = []; cel = ''; }
      else cel += ch; }
    if (cel || row.length) { row.push(cel.replace(/\r$/, '')); out.push(row); }
    return out.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
  }
  function importer(grille, txt, nouvelId) {
    const [tete = [], ...lignes] = lireCSV(txt);
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const t = tete.map(norm), col = re => t.findIndex(x => re.test(x));
    const ix = { id: col(/^id\b/), ref: col(/^ref/), categorie: col(/^categorie/), designation: col(/^(designation|produit|nom)/), contenance: col(/^contenance/), eur: col(/eur|€/), chf: col(/chf|franc/) };
    if (ix.designation < 0) throw new Error('Colonne « Désignation » introuvable.');
    if (ix.eur < 0 && ix.chf < 0) throw new Error('Aucune colonne de prix (EUR ou CHF) trouvée.');
    if ([ix.eur, ix.chf].some(i => i >= 0 && /\bht\b|hors tax/.test(t[i]))) throw new Error('Ce fichier contient des prix HT. Mettez des prix TTC et renommez les colonnes « Prix TTC ».');
    const res = grille.map(g => ({ ...g })), bilan = { ajoutes: 0, modifies: 0, illisibles: [], ignorees: 0 };
    lignes.forEach((r, n) => {
      const v = k => ix[k] < 0 ? undefined : (r[ix[k]] ?? '');
      if (!v('designation')) { bilan.ignorees++; return; }
      const p = {};
      for (const k of ['ref', 'categorie', 'designation', 'contenance']) if (v(k) !== undefined) p[k] = v(k);
      for (const k of ['eur', 'chf']) if (v(k) !== undefined) { const brut = v(k).replace(/€|eur|chf/gi, ''); p[k] = num(brut); if (brut.trim() && p[k] == null) bilan.illisibles.push(`ligne ${n + 2} (${v(k)})`); }
      const ex = (v('id') && res.find(g => g.id === v('id'))) || (!v('id') && p.ref && res.find(g => g.ref === p.ref));
      if (ex) { Object.assign(ex, p); ex.categorie = ex.categorie || 'Divers'; bilan.modifies++; }
      else { res.push({ id: nouvelId(), ref: '', contenance: '', eur: null, chf: null, ...p, categorie: p.categorie || 'Divers' }); bilan.ajoutes++; }
    });
    return { grille: res, bilan };
  }

  return { VENDEURS, CATEGORIES, num, qte, pct, r2, nombre, saisie, montant, taux, trierCategories, calcule, lettres, jma, echeance, numero, changerVendeur, empreinte, versCSV, lireCSV, importer };
})();

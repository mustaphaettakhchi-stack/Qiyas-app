// node --test cosmetique/test/calcul.test.js
const test = require('node:test'), assert = require('node:assert/strict');
require('../calcul.js'); const C = globalThis.Calcul, eq = assert.deepEqual;
const dv = o => ({ vendeur: 'FR', devise: 'EUR', tva: '20', remise: '', acompte: '100', lignes: [], ...o });
const L = (q, pu, remise = '', o = {}) => ({ designation: 'x', categorie: 'Parfums', q, pu, remise, ...o });

test('lecture des nombres', () => {
  eq(['1 234,50', "1'234.50", '1’234.50', '1.234,50', '1,234.50', '12', 0, 19.9].map(C.num), [1234.5, 1234.5, 1234.5, 1234.5, 1234.5, 12, 0, 19.9]);
  eq(['', null, 'abc', '12abc', '-5', '1,234', '1e3'].map(C.num), Array(7).fill(null));
  eq([C.qte('3'), C.qte('0'), C.qte('1,5')], [3, null, null]);
  eq([C.pct(''), C.pct('10'), C.pct('101')], [0, 10, null]);
});
test('remises, TVA, total', () => {
  const T = C.calcule(dv({ remise: '5', lignes: [L(3, 19.9, '10'), L('2', '45,00')] }));
  // 53,73 + 90 = 143,73 ; remise 7,19 ; TTC 136,54 ; HT 136,54 / 1,2 = 113,78 ; TVA 22,76
  eq([T.brut, T.remise, T.ht, T.tva, T.ttc], [143.73, 7.19, 113.78, 22.76, 136.54]);
});
test('TVA suisse', () => { const T = C.calcule(dv({ devise: 'CHF', tva: '8.1', lignes: [L(1, 100)] })); eq([T.ht, T.tva, T.ttc], [92.51, 7.49, 100]); });
test('échéancier : le solde absorbe les arrondis', () => {
  const T = C.calcule(dv({ tva: '0', acompte: '33,33', lignes: [L(1, 100.01)] }));
  assert.equal(C.r2(T.echeancier[0][2] + T.echeancier[1][2]), T.ttc);
  assert.equal(C.calcule(dv({ acompte: '0', lignes: [L(1, 1)] })).echeancier[0][0], 'Paiement à la livraison');
});
test('ligne incomplète signalée, prix zéro admis', () => {
  eq(C.calcule(dv({ lignes: [L(1, ''), L(1, 0), L('', 5), L(1, 5, 'abc'), L(1, 5, '', { designation: ' ' })] })).erreurs, [0, 2, 3, 4]);
  assert.equal(C.calcule(dv({ tva: '' })).tauxOk, false);
});
test('formats', () => { eq([C.montant(1234567.5, 'EUR'), C.montant(1234.5, 'CHF'), C.montant(100, 'CHF')], ['1\u00a0234\u00a0567,50\u00a0€', 'CHF\u00a01’234.50', 'CHF\u00a0100.00']); });
test('montant en lettres', () => {
  eq([[163.85, 'EUR'], [80, 'EUR'], [71, 'EUR'], [91, 'EUR'], [1, 'EUR'], [80000, 'EUR'], [1000000, 'EUR'], [2300, 'EUR'], [0, 'EUR'], [0.01, 'EUR']].map(a => C.lettres(...a)),
    ['Cent soixante-trois euros et quatre-vingt-cinq centimes', 'Quatre-vingts euros', 'Soixante et onze euros', 'Quatre-vingt-onze euros', 'Un euro', 'Quatre-vingt mille euros', "Un million d'euros", 'Deux mille trois cents euros', 'Zéro euro', 'Zéro euro et un centime']);
  eq([C.lettres(171, 'CHF'), C.lettres(98.5, 'CHF'), C.lettres(1, 'CHF')], ['Cent septante et un francs suisses', 'Nonante-huit francs suisses et cinquante centimes', 'Un franc suisse']);
});
test('changer de société ne laisse aucun prix dans l’ancienne devise', () => {
  const d = C.changerVendeur(dv({ lignes: [L(1, 10, '', { gid: 'a' }), L(1, 10, '', { gid: 'b' }), L(1, 10)] }), 'CH', [{ id: 'a', eur: 10, chf: 12 }, { id: 'b', eur: 10, chf: null }]);
  eq([d.devise, d.lignes.map(l => l.pu)], ['CHF', ['12.00', '', '']]);
});
test('numérotation et validité', () => {
  const k = {}; eq([C.numero('DEV', 'FR', '', 2026, k), C.numero('DEV', 'FR', '', 2026, k), C.numero('DEV', 'CH', 'MA', 2026, k)], ['DEV-FR-2026-001', 'DEV-FR-2026-002', 'DEV-CH-MA-2026-001']);
  assert.equal(C.echeance('15/12/2026', '30'), '14/01/2027');
});
test('CSV : aller-retour, mise à jour, ajout, prix illisible', () => {
  const g = [{ id: 'a', ref: 'R1', categorie: 'Parfums', designation: 'Eau "douce"; rose', contenance: '50 ml', eur: 1234.5, chf: null }]; let n = 0; const id = () => 'n' + ++n;
  eq(C.importer(g, C.versCSV(g), id), { grille: g, bilan: { ajoutes: 0, modifies: 1, illisibles: [], ignorees: 0 } });
  const r = C.importer(g, 'Référence;Désignation;Prix TTC EUR;Prix TTC CHF\nR1;Eau;12,50 €;13.90\nR2;Crème;abc;\n;;5;\n', id);
  eq(r.bilan, { ajoutes: 1, modifies: 1, illisibles: ['ligne 3 (abc)'], ignorees: 1 });
  eq([r.grille[0].eur, r.grille[0].chf, r.grille[0].contenance, r.grille[1].categorie, r.grille[1].eur], [12.5, 13.9, '50 ml', 'Divers', null]);
  assert.throws(() => C.importer(g, 'a;b\n1;2', id));
  assert.throws(() => C.importer(g, 'Désignation;Prix HT EUR\nx;1', id), /TTC/);
});
test('« Divers » est toujours en dernier', () => eq(['Divers', 'Zeste', 'Parfums', 'Ma catégorie'].sort(C.trierCategories), ['Parfums', 'Ma catégorie', 'Zeste', 'Divers']));
test('rétractation : la cocher ou la décocher après signature change ce qui est signé', () => {
  const d = dv({ client: {}, precisions: [], conditions: [] });
  assert.notEqual(C.empreinte({ ...d, retractation: true }), C.empreinte({ ...d, retractation: false }));
});
test('numéro WhatsApp', () => {
  eq([['06 12 34 56 78', 'FR'], ['079 123 45 67', 'CH'], ['+41 (0)79 123 45 67', 'FR'], ['0033 6.12.34.56.78', 'CH'], ['612345678', 'FR'], ['', 'FR'], ['06', 'FR']].map(a => C.telWhatsApp(...a)),
    ['33612345678', '41791234567', '41791234567', '33612345678', null, null, null]);
});

# HN cosmétiques et produits de beauté : devis et commandes

Application web installable (Android et iPhone) pour établir des devis et des bons de commande de produits cosmétiques, en euros et en francs suisses. Elle reprend le fonctionnement de « Devis chantier LAMAALAM ».

## Mise en ligne

L'application doit être servie en **https** ; l'ouvrir par un double-clic ne suffit pas.

1. Déposez le contenu de ce dossier chez un hébergeur de fichiers, par exemple Netlify (glisser-déposer).
2. Android : ouvrez l'adresse dans Chrome, menu ⋮, puis « Installer ».
3. iPhone : ouvrez l'adresse dans Safari, Partager, puis « Sur l'écran d'accueil ». N'utilisez ensuite que l'icône.

Gardez toujours la même adresse : les données y sont attachées.

## Premier réglage

1. **Réglages** : nom, adresse, identifiants, TVA et conditions des deux sociétés ; logo ; code différent sur chaque téléphone.
2. **Produits** : saisie un par un, ou export vers Excel, saisie, enregistrement en CSV, puis import. Un import ajoute et met à jour, il ne supprime jamais. La colonne ID ne doit pas être modifiée.

## Règles

- Les prix sont **TTC** (vente aux particuliers), un en EUR et un en CHF. La TVA est extraite du total : changer le taux ne change pas le prix payé. Aucune conversion n'est faite. Un prix manquant bloque le PDF.
- Un devis a une seule société et une seule devise. Changer de société reprend les prix de la grille et vide les prix saisis à la main.
- Modifier un devis signé retire la signature. Un bon de commande est verrouillé.
- Vente à distance : envoyer le PDF, demander l'accord par WhatsApp, enregistrer la réponse écrite, passer en bon de commande, puis renvoyer ce PDF au client. Modifier le devis retire l'accord. L'application n'archive pas le message du client.
- La page de rétractation est jointe au PDF, avec un formulaire. Elle se règle par société et par devis. Le texte par défaut, modifiable dans les réglages, doit être validé par un juriste.
- L'application ne fait pas de factures.

## Données

Tout reste sur l'appareil (IndexedDB) : pas de serveur, pas de partage entre téléphones, pas de mot de passe. Faites des sauvegardes régulières (Réglages). La dictée des notes passe par le service vocal du navigateur et demande du réseau.

## Pour modifier

- `calcul.js` règles de calcul · `pdf-devis.js` mise en page du PDF · `pdf-moteur.js` écriture du PDF · `app.js` écrans · `sw.js` mode hors ligne.
- À chaque livraison, changer `VERSION` dans `sw.js`.
- Tests : `node --test test/calcul.test.js`
- Police Poppins, licence OFL (`polices/OFL.txt`).

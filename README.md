# Sonic Retro Adventure

Jeu de plateforme en Phaser 3, inspiré des Sonic Mega Drive. Green Hill Zone (six actes, Eggman à la fin des actes 3 et 6, niveau spécial) est jouable avec Sonic, Tails et Knuckles. Depuis **Options · Joueurs**, choisissez le nombre de joueurs, puis sélectionnez une carte pour chaque joueur. **Jouer** ouvre la sélection des six actes (touches 1 à 6). En partie, **Échap → Changer de personnage** ouvre les mêmes cartes. Sélectionnez le joueur et sa carte, puis **Reprendre** pour continuer sur place. **Échap → Changer de niveau** démarre une nouvelle partie avec les mêmes joueurs et personnages.

## Lancer

Depuis la racine du projet :

```bash
npm start
```

Puis ouvrir `http://localhost:4173`. Aucun serveur d’application : un serveur de fichiers suffit pour GitHub Pages.

```bash
npm test
```

Vérifie la physique (accélération, saut, pente, mur, looping, indépendance du taux d’images).

```bash
npm run assets
```

Recalcule le manifeste des sprites (mesuré sur les pixels) et les niveaux.

## Commandes

Haut saute et Bas accroupit. Maj droite et U restent des raccourcis de saut pour les joueurs 2 et 3.
Appuie sur la touche de saut en l’air pour te relancer, même si tu viens de tomber d’une plateforme. Tu peux le faire une fois avant chaque atterrissage.

| Action | Joueur 1 | Joueur 2 | Joueur 3 | Tactile | Manette |
| --- | --- | --- | --- | --- | --- |
| Gauche / Droite | Q / D | ← / → | J / L | Croix | Stick ou croix |
| Saut | Z ou Espace seul (Sonic) | ↑ (ou Maj droite, Pavé 0) | I (ou U) | ▲ (Z) | A |
| Accroupi | S | ↓ | K | ▼ | Bas |
| Pouvoir (Sonic : coup de poing éclair) | E (ou X, Maj gauche) | Entrée | O (ou Pavé 7) | ⚡ (E) | B |
| Vitesse (Sonic) / Tornade (Tails) | C | ù (à gauche de `` ` ``, ou Pavé 1) | P | » (C) | Y |
| Transformation (Super / Dark) | F | `` ` `` (au-dessus de Maj droite, ou Pavé 2) | M | ★ (F) | X |
| Téléportation (Sonic et Dark Tails) | G ou Espace + direction | Pavé 3 + direction | N + direction | ⇢ (G) + croix | RB + stick |
| Lancer (Tails en vol, lance ce qu'il porte) | Z en vol | $ | I en vol | ▲ en vol | A en vol |
| Vol (Sonic) | R | Num . | Y | ✈ (R) | LB |
| Pause | Échap | Échap | Échap | II | Start |
| Aide (liste des commandes) | H | H | H | ? (H) | — |
| Mode invincible | V | V | V | ♥ (V) | — |

Sur iPad (Pro compris), le jeu s'adapte à la hauteur de l'écran à l'ouverture de la page : il le remplit de haut en bas, sans bandes noires. Sur iPad, l'écran tactile a un bouton pour chaque touche du joueur 1. Sous chaque symbole, une petite lettre rappelle la touche du clavier. On peut appuyer sur plusieurs boutons à la fois (par exemple ✈ + ⚡ pour lancer des éclairs en volant, ou ★ + ⇢ pour l'attaque Super Sonic).

Sonic a deux touches bien distinctes :

- **C = vitesse.**
  - Maintenu au sol : Sonic se roule en boule et tourne sur place, de plus en plus vite.
  - C + gauche ou droite : il fonce à toute allure, tant que les deux touches sont tenues.
- **Super (F par défaut) = Super Sonic.** Une touche à elle, réassignable dans Commandes. Sonic devient jaune, entouré d'une aura dorée, plus rapide et invulnérable. Sans condition ni coût en anneaux : un nouvel appui le fait passer en Sonic rouge (voir ci-dessous). **F maintenu** (ou **T maintenu**) fait monter l'aura Super Saiyan (`assets/effects/aura_super_saiyan.png`) : elle sort du sol, grandit pendant environ 1 s puis reste à pleine puissance, avec un grondement d'énergie, des étincelles, des éclairs et une petite secousse. Elle grandit en hauteur (environ 4 fois la taille de Sonic). On entend le grondement « aura huge energy release » du dossier DragonBallZ (`assets/sfx/power_roar.wav`). Pour y ajouter un vrai cri, dépose `assets/sfx/scream.wav`. Une fois chargée, elle donne un bonus de vitesse en plus de Super (+30 % de vitesse max, +40 % d'accélération), qui s'arrête quand elle retombe. Elle retombe au relâchement, et Sonic reste Super.
- **F = changer de transformation, T maintenu = agrandir l'aura.** Chaque appui sur F passe à la forme suivante, en boucle : 1er appui Super Sonic (jaune), 2e appui **Sonic rouge**, 3e appui Sonic normal. Sonic rouge reprend les sprites de Super Sonic teintés en rouge, avec une aura rouge, des éclairs rouges et un Kamehameha rouge. Il est encore plus rapide que Super Sonic (+15 % de vitesse max, +20 % d'accélération). **Maintenir T** (touche Aura, réassignable dans Commandes ; J2 : + du pavé numérique ; manette : LT) fait grandir l'aura Super Saiyan tout de suite, rouge en Sonic rouge. Si Sonic est normal, T le transforme d'abord en Super Sonic. En Sonic rouge, il est surpuissant : son **Kamehameha se charge 3 fois plus vite**, avec deux fois plus d'éclairs, et son explosion creuse un cratère 2,2 fois plus large.
- **Tremblement pendant la transformation.** Dès qu'un personnage se transforme (sa pose de transformation, ou Sonic qui maintient F pour l'aura), l'écran tremble sans arrêt, assez pour bien le voir mais pas trop fort (environ 3 pixels).
- **F maintenu = séisme qui grandit.** Le tremblement commence dès que Sonic se transforme, puis il grossit tant que F reste appuyé : environ 3 pixels au début, jusqu'à environ 9 pixels (séisme maximum) après 8 secondes. Après environ 3 secondes, il arrive aussi par vagues : chaque vague culmine avec un grondement sourd et de la poussière qui saute du sol. Relâcher F calme tout en une demi-seconde.
- **F + G (ou F + Espace) = attaque Super Sonic.** Appuie sur les deux ensemble (l'ordre ne compte pas). L'attaque ne transforme jamais Sonic : même si F est appuyé un peu avant G, il reste normal. Sonic garde sa forme : en bleu s'il est normal (éclairs bleus), en doré s'il est déjà Super Sonic. Pendant 4 secondes, il se téléporte au hasard sur tout l'écran, en repassant sans cesse par le centre, souvent droit sur les robots visibles. La caméra reste immobile pendant l'attaque. Chaque robot sur son trajet est détruit (Eggman perd une vie s'il est traversé). La terre tremble un peu et des éclairs jaillissent partout, surtout au centre. À la fin, il revient à son point de départ. Il faut attendre un peu plus d'une seconde avant de la relancer. Manette : X + RB. Tactile : ★ + T.
- **G + E (ou Espace + E) = attaque ultime.** Appuie sur les deux ensemble (l'ordre ne compte pas). L'écran s'assombrit et des flammes jaillissent de Sonic (0,5 s). Il enchaîne ensuite 8 téléportations éclair d'un côté à l'autre de l'écran, souvent droit sur les robots, en laissant une traînée de feu qui détruit tout sur son passage. À la dernière, il réapparaît en haut au centre de l'écran : une boule de feu grossit au-dessus de sa tête pendant 1 s (la terre tremble de plus en plus), puis il la lance vers le sol, sur un robot s'il y en a un. Explosion énorme : flash blanc, cratère, tous les robots à l'écran détruits, 3 vies en moins pour Eggman (4 en Sonic rouge, dont la boule est plus grosse et le cratère plus large). Sonic revient ensuite à son point de départ. Il faut attendre 3 s avant de la relancer.
- **Maintiens R (Vol) pour voler.** Réassignable dans Commandes (J2 : Num . / J3 : Y / manette : LB). Sonic ne se transforme pas : s'il est normal, il reste bleu et vole entouré de flammes bleues (408 px/s), qui montent plus haut quand il va vite. Il prend les poses de vol de Super Sonic, recolorées en bleu. En Super Sonic, il vole à 480 px/s, et à plus de 600 px/s quand l'aura F est chargée. Il décolle, puis vole librement dans les 8 directions avec les touches de déplacement. Sans direction, il plane sur place. Bas contre le sol le fait atterrir. Chaque nouvel appui sur R le pousse vers le haut : **tapoter R plusieurs fois le fait monter**, sans avoir besoin de Z. Relâcher R le fait retomber normalement.
- **Maintiens G ou Espace et choisis une direction pour te téléporter.** Sonic réapparaît jusqu’à 120 px plus loin, diagonales comprises. En Super Sonic, la portée passe à 280 px et des traits dorés persistent au point de départ. Change de direction ou relâche puis réappuie pour repartir immédiatement, même pendant l’animation d’arrivée. Le trajet s’arrête devant le sol, les murs et les plateformes abordées par le dessus.
- **E = coup de poing éclair.**
  - Sonic lance un coup de poing, et un éclair part de son poing tout droit devant lui (bleu, doré en Super Sonic, qui porte plus loin).
  - L'éclair détruit chaque robot qu'il traverse, et retire une vie à Eggman. Il s'arrête sur les murs et le sol.
  - Tapoter E donne un coup de poing à chaque appui, aussi vite que tu tapotes. Ça marche partout : au sol, en courant, en sautant, en volant avec R et en fonçant avec C.
- **E maintenu = Kamehameha.** Après 0,3 s, Sonic charge une boule d'énergie devant ses mains. Elle grossit pendant 8 s, vite au départ, puis de plus en plus lentement jusqu’à sa taille maximale, entourée d'éclairs de sa couleur : bleue si Sonic est normal, dorée en Super Sonic. Une grosse charge fait un peu trembler l'écran. Pendant la charge, les flèches gauche / droite tournent la boule tout de suite, même si Sonic glisse encore dans l'autre sens. Relâcher E tire la boule, avec son rayon derrière elle. Plus elle est chargée, plus elle est grosse, rapide et va loin. Elle détruit tous les robots sur son passage et explose sur un mur, sur le sol ou au bout de sa course (l'explosion détruit aussi les robots autour). Le message « KAMEHAMEHA MAX » indique la pleine charge. Maintiens F + R + E pour combiner l’aura, le vol et la charge, puis relâche E pour tirer en plein vol. Dès que l'explosion touche le sol, il se brise et un trou se forme, quelle que soit la charge (plus la boule est grosse, plus le trou est large). Les rochers cassables pris dans l'explosion volent en éclats. À pleine charge (ou en Sonic rouge), elle creuse aussi le terrain situé en dessous. Sur Dr. Eggman, elle fait de très gros dégâts : 1 vie pour une petite boule, 2 à mi-charge, 3 à pleine charge. Sons : la charge et le tir du Kamehameha du dossier « DragonBallZ Sound Effects » (copiés dans `assets/sfx/kame_charge.wav` et `kame_fire.wav`).
  - En sautant près de Tails puis en appuyant sur E : vol duo.

## Les six actes

Chaque acte est plus long et plus dur que le précédent. Finir un acte lance le suivant.

| Acte | Niveau | Longueur | Ce qui change |
| --- | --- | --- | --- |
| 1 | Facile | 5 300 px | Collines douces, beaucoup d'anneaux, pas de pics |
| 2 | Moyen | 5 100 px | Ponts sur des pics, plateformes mobiles et fragiles |
| 3 | Boss | 5 000 px | Tourelles, puis Dr. Eggman |
| 4 | Difficile | 7 300 px | Piscines (attention à l'air, les bulles font respirer), Choppers qui sautent de l'eau, rangées de robots |
| 5 | Très difficile | 8 600 px | Moins d'anneaux, chaînes de plateformes qui tombent, deux fois plus de robots, un point de passage en moins en Difficile |
| 6 | Extrême + Eggman | 10 800 px | Tous les pièges à la suite, puis Dr. Eggman plus rapide (×1,6) et plus résistant (8 vies en Normal) |

Les robots vont aussi plus vite à chaque acte (`ACT_AGGRO` dans `src/gameConfig.js`). Les niveaux sont générés par `tools/build_green_hill.py` (fonctions `build_act4` à `build_act6`) : relancer `npm run assets` après une modification.

**Dr. Eggman (fin de l'acte 3)** est un petit boss : 5 vies en Normal (3 en Facile, 7 en Difficile), affichées en bas de l'écran pendant le combat. Chaque coup lui retire une vie (un court clignotement suit) : sauter sur sa cabine, coup de poing éclair (E), foncer dedans en boule ou en Super Sonic, ou se téléporter à travers lui. Seule la boule de démolition fait mal.

En jeu :

- **H** affiche ou masque le panneau des commandes (posé sur le jeu, opacité 70 %). Il liste les touches et les pouvoirs de chaque joueur.
- **V** active ou coupe le mode invincible (aussi dans Options). Plus aucun dégât, les robots touchés sont détruits, et une chute dans un trou ramène sur le dernier sol sûr. Une partie jouée en mode invincible ne compte pas pour le succès « sans dégât ».

Le menu Commandes permet de réassigner chaque action. L’option Tactile affiche les boutons à l’écran (ils apparaissent aussi sur un écran tactile).

Pouvoirs : voir plus haut pour Sonic (C = vitesse, E = attaque). Tails vole après un saut en maintenant Pouvoir (8 secondes, recharge au sol). Knuckles plane en maintenant Pouvoir, s’accroche aux murs violets, et donne un coup de poing au sol.

Comme Sonic, Tails et Knuckles ont chacun deux pouvoirs spéciaux, sur les mêmes touches (C = Vitesse, F = Super par défaut) :

- **Tails**
  - **C maintenu = Tornade** (ù pour le joueur 2, juste à gauche de `` ` `` sur un clavier iPad AZERTY). Ses deux queues tournent comme une hélice : les anneaux autour de lui sont attirés, les robots trop proches sont détruits. Il avance moins vite pendant ce temps.
  - **F = Dark Tails** (`` ` `` pour le joueur 2, la touche juste au-dessus de Maj droite sur un clavier iPad AZERTY). Tails se transforme en cinq poses, devient plus rapide et invulnérable, et vole sans limite de temps. Un nouvel appui le ramène à la normale.
  - **C + F en forme Dark = Super Dark Tails** (ù + `` ` `` pour le joueur 2). Refais la combinaison pour revenir à Dark Tails. En forme Dark, C déclenche une attaque sombre avec entaille et orbe. Maintiens G ou Espace et choisis une direction pour te téléporter.
  - **$ = lancer tout ce qu'il porte.** Quand Tails vole en portant un ou deux copains, la touche **$** (joueur 2, à droite de ^ sur un clavier iPad AZERTY) les lance tous, roulés en boule. Un joueur sans touche Lancer (J1 et J3 par défaut) lance avec la touche Saut en vol (Z pour le joueur 1, ▲ en tactile). La touche se change dans Options > Commandes (ligne « Lancer »). Ils partent devant lui, ou du côté de la flèche gauche / droite maintenue, ou droit vers le bas avec la flèche du bas. Ils détruisent les robots sur leur trajet et ne peuvent pas être blessés pendant 1,5 s. Son : `throw.wav` du dossier DBZ.
- **Knuckles**
  - **C = Séisme.** Au sol, il frappe le sol : les robots autour sont détruits, les rochers proches cassent et les coéquipiers à côté sont soulevés. En l'air, il plonge tout droit puis déclenche le séisme en touchant le sol.
  - **F = Super Knuckles.** Knuckles se transforme en cinq poses, devient plus rapide et invulnérable, plane plus vite et déclenche un séisme plus large. Un nouvel appui le ramène à la normale.
  - **E + F en forme Super = Knuckles électrique.** **C + F en forme Super = Hyper Knuckles.** Refais la combinaison pour revenir à Super Knuckles.
  - **Bas + C en forme Super = spin dash.** Maintiens les deux touches pour charger, puis relâche pour foncer.

Les raccourcis de transformation de chaque joueur sont affichés dans l’aide en jeu, accessible avec **H**.

## Sauvegarde

`localStorage`, clé `sonic-retro-adventure-v1` : mondes débloqués, scores, temps, émeraudes, succès, difficulté, personnage, touches.

## Assets

Les images viennent de `reference/sonic-pack-ia/`. Les rectangles du manifeste sont mesurés, pas repris de la grille 64×64 d’origine.

Animations absentes, remplacées par une animation proche :

- Coup de poing éclair (E) : il n'y a pas de pose de coup de poing pour Sonic. Il prend la pose d'attaque autoguidée de Super Sonic (poing en avant), recolorée en bleu quand il n'est pas transformé. L'éclair est dessiné par le jeu.
- Boule de Sonic (roulade, saut, charge sur place avec C) : les 16 images viennent de `Planche d’animation pixel art de Sonic.png`, découpées par `python3.14 tools/assetgen/sonic_spin.py` dans `reference/sonic-pack-ia/characters/sonic/sonic_spin.png` (8 images de spin, puis 8 de spin dash dont le halo grandit pendant la charge). Les poses de la même planche (préparation, enroulement, roulé, sortie, puis position, charge 1 et charge 2 du spin dash) sont dans `sonic_spin_poses.png` : elles s'enchaînent brièvement avant la boule, à la sortie de la boule et au début de la charge avec C. Elles ne jouent pas en Super Sonic ni pendant le turbo jaune.
- Super Sonic : attente, marche, course, accélération, saut, en l'air, boule, spin dash et attaque autoguidée viennent de `Planche d’animation de Super Sonic.png`, découpée par `python3.14 tools/assetgen/super_sonic.py` dans `super_sonic_v2.png`. Les quelques images où les piquants sont verts ou bleus sur la planche sont recolorées en or. La transformation enchaîne les sprites d’attente de Sonic et de Super Sonic avec les éclairs dorés. La victoire garde `super_sonic_spritesheet`. Son aura est placée plus haut que celles de Tails et Knuckles, autour de la tête et des piquants.
- Téléportation : les sprites bleus et dorés sont extraits de `Planche pixel-art de téléportation Sonic.png` par `tools/assetgen/sonic_teleport.py`. Le flash de disparition reste au point de départ et l’animation de réapparition suit Sonic, qui peut déjà se déplacer. L’anneau vient de `teleport_fx.png` et le son de `assets/sfx/teleport.wav`.
- Dark Tails : `tools/assetgen/dark_tails.py` découpe la planche fournie en poses de transformation, animations de déplacement, vol, attaque, warp, effets et portraits. La palette du portrait Super Dark est appliquée aux poses complètes pour l’évolution jouable.
- Super Knuckles : `tools/assetgen/super_knuckles.py` découpe la transformation, les déplacements, le plané et l’escalade, la frappe, le spin dash, la plongée, l’onde de choc et les effets. Les variantes électrique et Hyper reprennent les palettes de leurs portraits.
- Tails et Knuckles n'ont pas de planche de spin : leur boule (saut, roulade) est celle de Sonic recolorée, orange pour Tails et rouge pour Knuckles. Les poses de préparation, d'enroulement et de sortie viennent de leurs propres feuilles.
- Tails n’a pas de porté (ce n’est pas un pouvoir demandé).
- Knuckles : montée et descente partagent le même cycle d’escalade. Pas d’image d’accroche séparée.
- Pas de panneau de fin : le totem étoile sert d’arrivée.
- Boss 2 à 6 et les zones 2 à 6 n’ont pas de feuilles. Un seul décor Green Hill.
- Musique : l'écran titre joue `assets/music/Homescreen.mp3` et les actes 1 à 6 jouent `assets/music/Level.mp3` (en boucle, liste dans `MUSIC_FILES` de `src/managers/AudioManager.js`). Le boss, le niveau spécial et la fin d'acte restent des compositions originales synthétisées avec la Web Audio API, écrites note par note dans `src/managers/MusicTracks.js`. Si un MP3 ne se charge pas, le morceau synthétisé prend le relais. La musique de l'écran titre se charge dès l'écran « CHARGEMENT ». Les navigateurs interdisent le son avant la première action de l'utilisateur : tant que c'est le cas, l'écran titre affiche « ♪ Touche l'écran ou une touche pour lancer la musique ». Le premier contact, quel qu'il soit, lance la musique (sur iPad, même avec le bouton silencieux activé).
- Le bouclier classique utilise l’icône violette la plus proche du pack.

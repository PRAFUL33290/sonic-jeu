# Inventaire : sonic_retro_adventure_assets_optimized.zip

Source : archive fournie le 2026-11-28, décompressée ici telle quelle (28 PNG, 6 JSON, 1 README).
Statut : **référence visuelle uniquement**. Ce n'est pas utilisé par le jeu (personnages, zones et logos Sega).

## Constat technique (mesuré par tools/assetgen/inspect_pack.py)

| Problème | Détail |
|---|---|
| Taille unique | Toutes les images font 512×288, quel que soit leur contenu |
| Pas de grille | Aucune n'est découpable en cellules 64×64 / 16×16 régulières |
| JSON incohérents | sonic_metadata.json déclare 118 frames 64×64, alors que 512×288 n'en contient que 36 ; les sprites sont placés librement |
| Tilesets | Tuiles de tailles variables, non alignées sur 16 px, sans propriétés physiques |
| Écrans | title_screen / game_over : texte incrusté dans l'image (non séparable) |
| Manquants | 5 boss sur 6, 5 fonds sur 6 (1 seule couche, pas 5), écrans 3-16, 5 plans de niveaux |

## Tri par catégorie

| Catégorie | Fichiers | Sprites détectés |
|---|---|---|
| Personnages | sonic, tails, knuckles, super-sonic (+aura), eggman (+expressions) | 106 / 63 / 48 / 31+17 / 28+8 |
| Ennemis | badniks_spritesheet, animals_spritesheet | 101 / 13 |
| Boss | boss1_egg_mobile_ball | 31 |
| Tilesets | green-hill, chemical-plant, marble-zone, casino-night, ice-cap, death-egg | 126 / 54 / 72 / 67 / 86 / 49 |
| Fonds | green_hill_parallax (une seule couche) | - |
| Objets / bonus / émeraudes / effets | interactive_objects, powerups, chaos_emeralds, visual_effects | 77 / 27 / 143 / 97 |
| Interface | hud_elements, bitmap_font, ui_elements, mobile_controls | 44 / 106 / 93 / 16 |
| Écrans / level design | title_screen, game_over, green_hill_act1_schematic | images pleines |

Le détail par fichier est dans `_inspection.json`.

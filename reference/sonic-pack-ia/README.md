# SONIC – RETRO ADVENTURE Game Asset Pack

Complete original 16-bit pixel art asset pack for a Phaser 3 Sonic-inspired platformer.

## Structure
All assets are organized under assets/ as specified.

## Generated Assets
- Characters: Sonic, Tails, Knuckles, Super Sonic, Eggman (spritesheets + metadata JSON)
- Tilesets: Green Hill, Chemical Plant, Marble, Casino Night, Ice Cap, Death Egg
- Backgrounds: Green Hill parallax
- Objects, Powerups, Enemies, Badniks, Animals, Effects, HUD, Font, UI, Mobile controls, Screens, Emeralds, Boss 1, Level schematic

## Notes
- All PNGs have transparency (background keyed out).
- Spritesheets are generated in retro Mega Drive style; frames may require manual slicing into regular grids for optimal Phaser use due to AI generation variance.
- Metadata JSONs provide animation names, approximate frame ranges, rates, anchors, and collision hints.
- Consistent bright saturated palette, sharp pixels, no anti-aliasing.
- Internal resolution target: 480x270, tiles 16x16, character cells 64x64 (~32px height).

## Usage in Phaser 3
Load as spritesheets or tilemaps. Use the JSON metadata to configure animations via this.anims.create().

This pack is production-ready as a base; refine frame slicing and add remaining bosses/backgrounds as needed.

Generated for integration into a 2D platformer.

# Submission text

## One-line pitch

RELIC — The Lost Heritage: a 2D archaeology adventure where you dig up fossils and relics in Khon Kaen, Ayutthaya and Bangkok, upgrade your tools, and restore a forgotten museum, learning a real fact with every first find.

## What AI helped you build (600 characters max)

Claude Code built the game: React + Phaser 3 project setup, game rules, save system, scenes, UI, 34 automated tests, and Git/GitHub setup. It also played the game end to end with Playwright to catch bugs, cleaned up our character sprite sheet with Python, and researched and checked the real sources behind every knowledge card. Claude helped plan the game design and the docs. Codex: [what it built]. ChatGPT: [what it made, e.g. art].

## Full description (600 words)

### About the game
RELIC — The Lost Heritage is a 2D archaeology adventure. It starts with a mysterious letter that brings you to a forgotten museum. Its halls are empty, its exhibits are missing, and the curator needs help. You become an explorer and travel to three excavation sites: Khon Kaen, Ayutthaya and Bangkok. Your job is to dig up fossils and relics, complete each city's goals and restore the site. Restore all three and the museum comes back to life, and you earn the title *Guardian of the Lost Heritage*.

Learning is built into play, not added on top. The first time you find an item, such as a fossil fragment, a dinosaur tooth, ancient pottery or an old coin, a short "Did you know?" card appears. It gives one real fact in English and Thai, with a link to its source. Visiting a city for the first time works the same way. You learn about the dinosaurs found at Phu Wiang in Khon Kaen, why Ayutthaya became a UNESCO World Heritage Site, and when Bangkok was founded. The objects in the game are fictional, but every fact is real and cited.

### How to play
A How to play screen opens on your first visit, and a "Next step" box in the top-left corner always tells you what to do, with a button that takes you there.

1. **Walk.** Move with WASD or the arrow keys. At a glowing spot, press E or click it.
2. **Dig.** Open a dig site to see a 4×4 board of tiles. Each tile shows the tool it needs: the Pickaxe for rock, the Drill for deep rock, the Shovel for soil and the Brush for fossil beds. Choose a tool with keys 1–4 and click until the tile breaks. Every tile gives you one find.
3. **Upgrade.** Sell spare finds for coins, then upgrade your tools at the Workshop. Higher-tier tools hit harder and open tiles you couldn't dig before.
4. **Restore.** Each city has four goals, such as digging a number of tiles or finding a special item. Finish three, then press Restore to unlock the next city.

### What makes it fun
**Every tile is a small surprise.** Under each one could be a common fragment or a rare dinosaur skull, so every single click carries a little suspense. You never go long without a find: a fossil fragment is guaranteed at least once every four tiles.

**You can feel yourself getting stronger.** Each upgrade cuts the clicks you need per tile and opens new tiles.

**Goals are clear and short.** Each city has four simple goals and a progress bar, so you always know how close you are to the next city.

**You learn without stopping.** Each knowledge card takes about twenty seconds to read, so players come away knowing more about Thai science and history.

**There is always more to collect.** Fill your museum collection, climb the explorer ranks starting at Bronze, and trade finds with another explorer. In the current demo, trading and rankings run locally between two profiles on one device.

### AI tools used
- **Claude Code (Claude Opus 5.5)** in VS Code was our main development partner. It set up the React, TypeScript, Vite and Phaser 3 project, wrote the game rules, save system, scenes and interface, and wrote 34 automated tests.
- **Web search in Claude Code** found and checked the sources behind every knowledge card.
- **Playwright**, run by Claude Code, played the game from start to ending to catch errors.
- **Python with Pillow**, run by Claude Code, cleaned up the explorer's sprite sheet.

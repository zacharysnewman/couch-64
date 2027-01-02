# couch-64

Local multiplayer for up to 8 players in a browser. You need your own ROM. None is included here, and yours
is never uploaded.

## Credits

couch-64 stands on years of work by other people. Thank you to all of them.

### What it is built on

Each project here was built on the one below it.

| Project | What it gave |
|---|---|
| [sm64coopdx](https://github.com/coop-deluxe/sm64coopdx) by the Coop Deluxe team | The game this is a version of: 16 player slots, the characters and their voices, Lua mods, DynOS and the ROM asset extractor. Taken from `dev` at [`802492e3`](https://github.com/coop-deluxe/sm64coopdx/commit/802492e31fefe3fa1a13a58e2244098ecfe0edd6) (10 December 2026) |
| [sm64ex-coop](https://github.com/djoslin0/sm64ex-coop) by djoslin0 and contributors | Online co-op, which sm64coopdx continues |
| [sm64ex](https://github.com/sm64pc/sm64ex) | The PC port with more features |
| [sm64-port](https://github.com/sm64-port/sm64-port) | The PC port that sm64ex grew from. Its renderer is [n64-fast3d-engine](https://github.com/Emill/n64-fast3d-engine) by Emill |
| [sm64](https://github.com/n64decomp/sm64) by n64decomp | The decompilation that made all of this possible |

sm64coopdx's own [credits.txt](https://github.com/coop-deluxe/sm64coopdx/blob/dev/credits.txt) lists its developers, contributors and voices.

### Read for ideas, no code merged

| Project | What it was used for |
|---|---|
| [Isaac0-dev/sm64coopdx, branch `splitscreen`](https://github.com/Isaac0-dev/sm64coopdx/tree/splitscreen) by Isaac0-dev | Showed what has to be separate for each player. Its latest commit is [`be82119d`](https://github.com/Isaac0-dev/sm64coopdx/commit/be82119d248205afdd3684a8687d85dcbcb43806) |
| [splitscreen-multiplayer](https://github.com/KazeEmanuar/splitscreen-multiplayer) by Kaze Emanuar and contributors | Its list of bugs, found by playing the whole game with two players, was a checklist. Its latest commit is [`8d3847dc`](https://github.com/KazeEmanuar/splitscreen-multiplayer/commit/8d3847dcba7915ba1180b907d531be51037899f2) |

### Star Road

Super Mario Star Road is a ROM hack by [SKELUX](https://www.youtube.com/c/Skelux). AloXado320, PeachyPeach and PrinceFrizzy ported it to PC. djoslin0, PrinceFrizzy and
Isaac ported it to co-op. Mr.Needlemouse added fixes and Hard Mode. It came with sm64coopdx as `mods/star-road`, where it
[was added](https://github.com/coop-deluxe/sm64coopdx/commit/50d2946bcc74de9e65f13475700f39d9f7414ee8), and is changed here for
several players on one machine. Its full files are in [coop-deluxe/rom-hacks](https://github.com/coop-deluxe/rom-hacks).

### The browser version

- [Emscripten](https://github.com/emscripten-core/emscripten) builds it, with [SDL](https://github.com/libsdl-org/SDL)
- [PeerJS](https://github.com/peers/peerjs) by Michelle Bu and Eric Zhang (MIT) connects a phone to the game
- [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT) draws the codes

### The game

Super Mario 64 and its characters belong to Nintendo. This is a fan project, not connected with or approved by Nintendo. It needs
your own copy of the game.

# Poppy Jump

[![Play](https://img.shields.io/badge/Play-Poppy_Jump-ffcd30)](https://manicx100.github.io/PoppyJump/)
[![Release](https://img.shields.io/github/v/release/MANICX100/PoppyJump)](https://github.com/MANICX100/PoppyJump/releases)
![Runtime](https://img.shields.io/badge/HTML5-Canvas-2764da)
![Controls](https://img.shields.io/badge/Controls-One_button-ff4561)

[**Play Poppy Jump**](https://manicx100.github.io/PoppyJump/)

Poppy has a white curly coat, biscuit-coloured ears and a red scarf. In Chomp, tap to help her finish a bowl of kibble topped with grated chicken.

Take Poppy the cavapoo on a shuffled tour of 20 microgames. Start with three hearts. Read the prompt while the three lights fill, then use the same button for every move. Some games reward patience, others need a burst of taps.

Every fifth round is a boss. Beat one to recover a missing heart. Wins earn 100 points, bosses earn 300, and consecutive wins add up to 100 bonus points per round. After round 20, press once to keep your score and play endless mode. The pace tops out at 1.4×. Your arcade record stays in the browser if local storage is available. The previous garden record is kept separately.

## Controls

| Input | Play, act, resume or retry |
| --- | --- |
| PS5 web view | Focus the play surface or point at it and press **Cross (×)** |
| Standard gamepad | Bottom face button (button 0) |
| Mouse or touchscreen | Click or tap anywhere on the play surface |
| Keyboard | Space, Enter, W or Up |

Use the speaker to toggle audio and the pause icon to take a break. Keyboard shortcuts include M for sound, P or Escape to pause, and R to return to the title after game over.

### PlayStation 5 and DualSense Edge

Open [the game link](https://manicx100.github.io/PoppyJump/) in a web view that allows JavaScript. Leave the pointer over the game, clear of the speaker and pause buttons. Use separate presses of Cross. No stick movement, dragging or holding is required during play.

The play surface is a focused HTML button. It accepts ordinary browser clicks and Enter activations even when the Gamepad API is blocked. Direct polling also works when a standard controller is exposed. If the web view consumes Cross without forwarding any input, the page cannot receive it. Physical PS5 and DualSense Edge testing is still needed.

## Inside the tour

| World | Microgames | Boss |
| --- | --- | --- |
| Garden | Jump, Snap, Chomp, Fetch, Pup Putt | |
| Neon city | Launch, Stack, On Beat, Jackpot | Night Drive |
| Reef | Dive, Reel In, Remember | Pearl Rush |
| Orbit | Count, Flip, Sling, Prize Box | Warp Gates, Sky Vault |

Two shuffled decks keep bosses and regular rounds separate. The renderer uses a fixed 1280 × 720 canvas scaled for the screen, local sprite sheets, and projected 3D geometry for the road, cube, tunnel and tower. Physics advances in steps of at most 1/120 second. Sound is synthesized with Web Audio. No WebGL, build step or third-party runtime is required.

## Run locally

Download the release source and keep `index.html`, `arcade.js` and `art/` together. Open `index.html` or serve the directory with `python3 -m http.server 8000` and visit [localhost](http://localhost:8000/).

Run `bun tests/tour.js` from the project root to simulate 80 rounds each at 30, 60 and 120 Hz, including all bosses, endless mode, loss and restart. These checks simulate game time. Frame-rate measurements require a browser on the target hardware.

[Lilita One](art/OFL.txt) is included under the SIL Open Font License.

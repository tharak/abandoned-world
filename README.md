# Abandoned World

A top-down squad shooter for the browser. Fallow, a farm world of eleven thousand people, stopped answering nineteen days ago. You lead the four marines sent to find out why.

![Title screen](docs/title.jpg)

## Play

**[Play it in your browser](https://tharak.github.io/abandoned-world/)**

To run it on your own machine:

```
npm start
```

Then open http://localhost:8080. You need Node 20 or newer and nothing else: there is no build step and nothing to install. Any static host works too. Opening `index.html` straight from disk does not work, because browsers block ES modules there.

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move, aim | WASD, mouse | Sticks | Drag left half, drag right half |
| Fire | Left button | Right trigger | Push the right stick out |
| Special: flare, bomb, brace or shove | Right button or Space | Either bumper, B | Named button |
| Lamps on or off | F | Y | Lamps |
| Use, revive, set charge | Hold E | Hold X | Hold Use |
| Squad holds or follows | C | D-pad up | Hold |
| Switch marine | 1 to 4, Tab | D-pad sideways | Tap a name |
| Sprint, reload | Shift, R | Left trigger, A | Push the left stick to its edge |

## The squad

You steer one marine and the other three fight beside you with their own weapons. Switch at any time: each is good at something the others are not.

![The four marines](docs/squad.jpg)

| Marine | Carries | Good for |
|---|---|---|
| **Okafor**, scout | Submachine gun, flares | Fighting on the move, and dragging the swarm somewhere else |
| **Brandt**, demolition | Revolver, bombs | One round goes through three in a line. Bombs for packs, and charges set three times as fast |
| **Yun**, heavy | Minigun | Holding ground. Slow to spin up and to carry. Bracing steadies the gun and takes nearly half off the hurt, but roots Yun to the spot |
| **Vale**, samurai | Sword, shove | Close quarters and quiet work. No ammunition, no noise, fast on foot |

Bombs and flares are remade slowly, up to two of each. Your squad uses its own weapons but leaves bombs and flares to you.

## Getting out

You cannot win by killing everything. Every mission ends with a way out, and once it is open you decide when to take it. Waves keep coming, each larger than the last, until you do. Every wave you outlast pays more salvage, and closing burrows thins the next one. Stay too long and nobody leaves.

Once the waves start, your lamps bring them: with the lamps out only about half as many come, and you see far less.

## What a mission leaves behind

A marine who goes down carries a wound into the next mission, and one who is carried out carries two. Each wound takes 22 of their 100 health, up to three, and none heals by itself. Starting again from a checkpoint does not undo what happened before it. Between missions, and at the briefing, you can rest: a day in orbit heals one wound on everyone, and gives the swarm a day to breed, so every later pack and wave is 12% larger. `src/sim/toll.js` has the numbers.

## How it works

Three sides, one unit each.

- **Marines.** You steer one and the other three follow, shoot and revive. If yours goes down, you take over another.
- **Harrows.** Squat, toothy hoppers no higher than your boot, in large packs. They bite, and they leap to do it. They outrun a walking marine, but not a sprinting one. They were bred to follow work lamps, so light draws them and flares lure them.
- **The third side** arrives later in the campaign, and is folded away below.

So the lamp key matters most: lamps on lets you see, lamps off hides you from the harrows.

![A pack of harrows closing on the squad](docs/harrows.jpg)

<details>
<summary>Spoilers: the third side and the ending</summary>

**Gleaners.** An ancient people, tiny and asleep in glass, kept alive for ever by the tall machines that carry them. Nearly invisible until a lamp or a flare finds them. They came for the harrows and will not touch you unless you attack them. A stray round earns a warning. Keep shooting, and every gleaner nearby fights back, and two cuts will drop a marine.

![Gleaners caught in the light at the works](docs/gleaner.jpg)

**The ending.** There is power to raise one lift at Highfield. One holds the last 412 people of Fallow, the other the harvest that 900,000 people elsewhere are waiting for. The player chooses, and each choice has its own ending.

</details>

The campaign is six missions with briefings, checkpoints, salvage and upgrades, on three difficulties. Progress is saved in the browser.

## Code

| Path | What is there |
|---|---|
| `src/sim/` | The whole game with no graphics: map, pathfinding, units, missions. Runs in Node. |
| `src/sim/missions.js` | Maps, objectives, scripting and dialogue. Start here to add a mission. |
| `src/view/` | Three.js scenery, models, lights and effects, all generated in code |
| `src/ui/` | HUD, menus, input |
| `src/audio.js` | Sound and music, synthesised at run time |
| `test/bot.js` | A simple player that the tests use to finish every mission |

```
npm test                         # the bot plays every mission and checkpoint
npm run balance -- 5 veteran     # win rates over 5 seeds on one difficulty
```

`vendor/` holds [Three.js](https://threejs.org) (MIT) and the Barlow and Big Shoulders fonts (OFL), with their licences.

Every push to `main` runs the tests and, if they pass, updates the live site (`.github/workflows/pages.yml`).

# Thermal

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/aditisstillalive/mkfn-flight_game_1219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/aditisstillalive/mkfn-flight_game_1219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An engineless sailplane game for the desktop browser. Altitude is your fuel: you climb in thermals and ridge lift
and spend that height to glide over five procedurally generated landscapes, then land on the strip at the end.

An entry in the make.fun bounty "Make the best flight game".

![Sunset Spiral: a sailplane banking into an evening thermal, the gold ring ahead](screenshots/1-cover.jpg)

- **Five missions, five landscapes:** meadow, sea cliffs, desert mesas, alps at sunset, and a city at night under storm cells. Each mission has its own goals: climbs, ring courses, a cross-country distance and a time limit.
- **Air you can read:** drifting thermals with cumulus caps and circling birds, ridge lift off windward cliffs, sink, and storm cells with rain and lightning.
- **Energy decisions:** you fly by airbrakes, water ballast and speed-to-fly. An arrival-height readout tells you whether you can still reach the strip. An airframe gauge takes damage from over-g, overspeed, turbulence and hard landings.
- **Landings that count:** touchdowns are graded (greaser, hard landing, crash), followed by a debrief with stars and a best-run ghost to race next time.

Controls: arrows or WASD for the stick (or click to fly with the mouse), the mouse wheel or Q/E for the airbrakes, B to dump ballast, C to change camera, P to pause.

## Run

```
node serve.ts        # then open http://localhost:8080
```

## License

MIT, see [LICENSE](LICENSE). three.js (MIT) is vendored as `game/vendor/three.min.js`.

// Six missions. A mission is a map plus a list of stages; each stage is also a
// checkpoint. `pass` applies what a finished stage leaves behind, so restarting
// from a later stage rebuilds the world correctly.
//
// Nobody can kill the whole swarm. Every mission ends with a way out that stays
// open while waves keep coming, and the player decides when to take it.
const escape = ({ goal, at, to, label, siege, enter, tick }) => ({
  goal, at, escape: true,
  mark: (s) => [to, ...s.burrows.filter((b) => b.alive).map((b) => [b.x, b.y, 'Burrow'])],
  enter(s) {
    s.addUse(...to, { label, time: 2, r: 2.6, done: () => { s.vars.gone = true; } });
    s.siege(siege);
    enter?.(s);
  },
  tick(s, dt) { tick?.(s, dt); return !!s.vars.gone; },
});
const open = (list) => (s) => s.vars[list].filter((u) => u.on).map((u) => [u.x, u.y]);

// ------------------------------------------------------------------ 1
const deadAir = {
  id: 'dead-air', name: 'Dead Air', place: 'Landing field, Fallow', size: [98, 56], seed: 3, start: [15.5, 28],
  brief: [
    ['wren', 'Fallow is a farm world. Eleven thousand people, four harvests a year, never late with a shipment. Nineteen days ago it stopped answering.'],
    ['wren', 'No distress call. No wreckage in orbit. The night side should be covered in town lights, and it is black from pole to pole.'],
    ['okafor', 'Weather? Reactor fault?'],
    ['wren', 'That is what I want you to tell me. There is a relay station at the end of the landing road. Get its generator running, find out who spoke last, and get back to the lander.'],
    ['okafor', 'Brandt has the bombs. Yun has the big gun. Vale has a sword, and no, I do not know where Vale got a sword. We will be fine.'],
  ],
  build(m) {
    m.rim();
    m.slab(6, 21, 13, 14);
    m.prop('lander', 6, 25, 5, 6);
    m.road(19, 26, 55, 4);
    m.field(20, 5, 24, 19, { crops: 0.55 }).field(20, 33, 26, 18, { crops: 0.6 }).field(52, 5, 18, 16, { crops: 0.5 }).field(50, 36, 22, 15, { crops: 0.5 });
    m.pole(18, 22, { on: true, flicker: true }).pole(18, 33, { on: false });
    m.crate(16, 22, 2).crate(17, 23).box(8, 18, 6, 2, { tint: 1 });
    m.fence(22, 24, 8).fence(33, 24, 9).fence(22, 31, 12).fence(38, 31, 6);
    // The farm yard: the road is blocked, so you go round.
    m.truck(45, 26, 'v').truck(46, 21, 'h').house(47, 9, 9, 7, { tint: 1 }).house(58, 34, 8, 6, { tint: 2 }).silo(60, 12, 2.6).silo(65, 14, 2.2);
    m.box(47, 30, 2, 3).crate(50, 32, 2).crate(51, 32).churn(49, 34, 4).churn(35, 28, 3).churn(62, 28, 4);
    m.tree(40, 19).tree(31, 40).tree(55, 22).tree(68, 40);
    // Relay compound.
    m.slab(74, 14, 21, 28);
    m.wall(73, 13, 22, 1, { tall: 2 }).wall(73, 42, 22, 1, { tall: 2 }).wall(73, 14, 1, 11, { tall: 2 }).wall(73, 31, 1, 11, { tall: 2 });
    m.prop('generator', 81, 16, 5, 3);
    m.room(81, 32, 11, 9, [['n', 4, 3], ['w', 3, 2]], { tint: 2 });
    m.prop('console', 88, 38, 2, 1, { kind: 1 });
    m.prop('mast', 89, 19, 3, 3);
    m.bags(77, 24, 1, 2).bags(77, 30, 1, 2).crate(83, 27, 2).crate(84, 27).crate(87, 24);
    m.pole(76, 16, { on: false, group: 'relay' }).pole(92, 16, { on: false, group: 'relay' }).pole(76, 39, { on: false, group: 'relay' }).pole(87, 29, { on: false, group: 'relay' });
    m.scatter('rock', 8, [[13, 28], [49, 32]]);
  },
  stages: [
    {
      goal: 'Follow the road to the relay station', hint: true, mark: [76, 28],
      enter(s) {
        s.addPickup(24, 21.5, 'parts'); s.addPickup(52, 19, 'nades'); s.addPickup(63, 32, 'med'); s.addPickup(56, 30, 'flares');
        s.after(1.5, () => s.say('okafor', 'Lantern Squad is down. Lamps on, spread out, stay on the road.'));
        s.after(8, () => s.say('vale', 'Nobody on the pad. Kettle in the hut is still full.'));
      },
      tick(s) {
        if (s.near(27, 28, 5) && s.once('look')) { s.addHarrow(41, 36, { exact: true, flee: [48, 45] }); s.say('yun', 'Movement in the south field. Low to the ground. Fast.'); }
        if (s.near(35, 28, 6) && s.once('first')) {
          s.wave([[40, 35], [42, 21]], 5, 1.4);
          s.after(1.6, () => s.say('brandt', 'Contact! It came up out of the ground!'));
          s.after(6, () => s.say('okafor', 'They break up under fire. Keep the lamps on them.'));
        }
        if (s.near(50, 34, 6) && s.once('yard')) { s.pack(58, 26, 5, { aware: true, erupt: true }); s.wave([[52, 42], [60, 44]], 4, 2); }
        if (s.near(64, 28, 6) && s.once('gate')) s.wave([[70, 20], [70, 36]], 7, 2);
        return s.near(79, 28, 5);
      },
    },
    {
      goal: 'Restart the generator', at: [78, 28], mark: [83.5, 19.5],
      enter(s) {
        s.vars.gen = s.addUse(83.5, 20, { label: 'Restart the generator', time: 2.5, r: 2.6, done: () => { s.vars.on = true; } });
        s.addPickup(91, 26, 'nades'); s.addPickup(78, 36, 'med');
        s.say('okafor', 'That is the relay. Get power to it.');
      },
      tick: (s) => s.vars.on,
      pass: (s) => s.setLamps('relay', true),
    },
    {
      goal: 'Hold the relay', at: [83, 25],
      enter(s) {
        s.addPickup(79, 26, 'flares');
        s.after(1, () => s.say('yun', 'Floodlights are up. Sergeant, the fields. The whole field is moving.'));
        const gates = [[70, 28], [67, 24], [67, 32]];
        s.wave(gates, 8, 4);
        s.after(15, () => s.wave([[78, 36], [79, 21]], 7, 3));
        s.after(17, () => s.say('brandt', 'They dig! Walls mean nothing to them!'));
        s.after(29, () => s.wave([...gates, [86, 29], [79, 38]], 13, 5));
      },
      tick(s) { s.meter = { label: 'Relay warming up', value: s.stageTime / 42 }; return s.stageTime > 42; },
    },
    {
      goal: 'Play the last message', at: [83, 28], mark: [89, 37],
      enter(s) {
        s.addUse(89, 37.2, { label: 'Play the last message', time: 1.2, r: 2.4, done: () => { s.vars.heard = true; } });
        s.siege({ first: 14, size: 4 });
        s.say('okafor', 'That is power. Somebody get to that console before the next lot arrives.');
      },
      tick: (s) => s.vars.heard,
    },
    escape({
      goal: 'Escape in the lander', at: [86, 30], to: [13, 28], label: 'Board and lift off', siege: { first: 6, size: 4 },
      enter(s) {
        s.addPickup(70, 28, 'nades'); s.addPickup(56, 27, 'med'); s.addPickup(34, 28, 'flares');
        s.say('okafor', 'We have what we came for. Lander is at the pad, and it goes when we say. They are not going to stop coming.');
      },
    }),
  ],
  after: [
    ['sorley', 'This is Maren Sorley at Eastfield. If anyone is coming, land in the dark. Keep your lamps off.'],
    ['sorley', 'We bred the harrows to follow the work lights. That is how you steer them. We never asked what they would do when there were more of them than lights.'],
    ['vale', 'Bred them. Those things are farm equipment?'],
  ],
};

// ------------------------------------------------------------------ 2
const elevenThousand = {
  id: 'eleven-thousand', swarm: 0.92, name: 'Eleven Thousand', place: 'Eastfield township', size: [92, 74], seed: 12, start: [9, 62],
  brief: [
    ['wren', 'Halden Agronomics owns Fallow. Their filing says a "harrow" is a tiller: a small grown animal that chews rock into soil. Three to a farm, sterile, slow.'],
    ['brandt', 'Then the filing is wrong three times.'],
    ['wren', 'Eastfield is the nearest town. The houses keep voice recorders for the harvest logs. Bring me three. And Sergeant: Sorley said they follow light.'],
    ['okafor', 'So we can go dark and walk past them, or throw a flare and choose where they look. Understood.'],
  ],
  build(m) {
    m.rim();
    m.road(3, 58, 86, 5).road(26, 4, 5, 56).road(60, 4, 5, 56).road(26, 28, 39, 5);
    m.slab(35, 34, 21, 21).churn(45, 44, 7);
    m.prop('tram', 77, 65, 10, 3).slab(72, 60, 17, 9);
    // Rows of houses.
    const homes = [[8, 47, 8, 6], [8, 36, 7, 7], [17, 44, 7, 7], [9, 16, 7, 6], [17, 26, 7, 7], [34, 17, 7, 6], [51, 18, 7, 6], [68, 40, 7, 6], [78, 44, 8, 6], [69, 14, 6, 7], [80, 30, 7, 6], [79, 13, 7, 6]];
    homes.forEach(([x, y, w, h], i) => m.house(x, y, w, h, { tint: i % 4, lit: false }));
    // Three homes you can enter.
    m.room(9, 24, 7, 8, [['e', 3, 2]], { tint: 1 }).prop('desk', 10, 25, 2, 1, { kind: 1 });
    m.room(41, 5, 10, 8, [['s', 4, 2]], { tint: 2 }).prop('desk', 48, 6, 2, 1, { kind: 1 });
    m.room(70, 24, 8, 9, [['w', 4, 2], ['s', 3, 2]], { tint: 3 }).prop('desk', 75, 25, 2, 1, { kind: 1 });
    m.truck(27, 40, 'v').truck(61, 45, 'v').truck(48, 29, 'h').box(20, 55, 5, 2).box(35, 24, 3, 3).box(54, 25, 2, 3);
    m.fence(5, 34, 9).fence(18, 36, 6).fence(66, 37, 8).fence(33, 14, 7).fence(52, 14, 7).fence(66, 56, 9);
    m.bags(36, 38, 1, 4).bags(54, 45, 1, 4).crate(33, 56).crate(57, 56, 2).crate(58, 56).crate(32, 30).crate(67, 35, 2);
    m.silo(14, 9, 2.5).silo(84, 22, 2.3).silo(38, 66, 2.6).silo(45, 67, 2.2);
    m.pole(32, 26, { on: true, flicker: true }).pole(58, 34, { on: true }).pole(24, 57, { on: false }).pole(66, 57, { on: true, flicker: true }).pole(75, 59, { on: true });
    m.scatter('tree', 12, [[9, 62], [45, 44]], 4).scatter('rock', 5, [[9, 62], [45, 44]], 5);
  },
  stages: [
    {
      goal: 'Recover three voice recorders', mark: open('logs'),
      enter(s) {
        s.vars.got = 0;
        const lines = [
          ['sorley', 'Log, day four. They have started breeding. Halden says that is impossible and asks if we can still make quota.'],
          ['sorley', 'Log, day nine. They do not eat us. They till us. We are something in the ground that should be soil.'],
          ['sorley', 'Log, day thirteen. Something else is out there. We find harrows in pieces. Nobody in this town has a tool that cuts so clean.'],
        ];
        s.vars.logs = [[11.5, 27], [48.5, 8], [75.5, 27]].map(([x, y]) => s.addUse(x, y, {
          label: 'Take the recorder', time: 1.2, r: 2, done: () => {
            const line = lines[s.vars.got++];
            s.after(0.6, () => s.say(...line));
            const door = [[18, 34], [46, 16], [66, 29]][[11.5, 48.5, 75.5].indexOf(x)];
            s.after(2.5, () => s.wave([door], 3 + s.vars.got * 3, 2));
          },
        }));
        s.pack(29, 50, 5); s.pack(18, 35, 4); s.pack(29, 33, 5); s.pack(45, 16, 5); s.pack(62, 30, 6); s.pack(62, 12, 4); s.pack(45, 60, 4);
        for (const [x, y, w] of [[22, 61, 'flares'], [38, 31, 'med'], [12, 29.5, 'parts'], [44, 10, 'parts'], [73, 30, 'nades'], [64, 20, 'flares'], [31, 9, 'parts'], [6, 45, 'nades']]) s.addPickup(x, y, w);
        s.after(1.5, () => s.say('okafor', 'Town ahead, and something in the street. Lamps off if you want to get close. A flare will pull them away.'));
      },
      tick(s) {
        if (s.near(29, 44, 7) && s.once('homes')) s.say('vale', 'Tables are laid. They were sitting down to dinner.');
        return s.vars.got >= 3;
      },
    },
    {
      goal: 'Start the tram', at: [31, 31], mark: (s) => [[80, 63], ...s.burrows.filter((b) => b.alive).map((b) => [b.x, b.y, 'Burrow'])],
      enter(s) {
        s.addBurrow(45, 44, { rate: 2.6, cap: 12, wake: 60 });
        s.pack(45, 42, 6, { aware: false }); s.pack(74, 61, 5, { aware: false });
        s.addPickup(34, 32, 'nades'); s.addPickup(52, 36, 'med'); s.addPickup(38, 52, 'flares'); s.addPickup(43, 53, 'med');
        s.addUse(80, 63, { label: 'Start the tram', time: 1.5, r: 2.6, done: () => { s.vars.tram = 0; s.siege({ first: 6, size: 5 }); s.say('yun', 'Batteries are flat. It wants half a minute. We are not going to be alone for it.'); } });
        s.say('okafor', 'That is all three. There is a tram line to the seed vault. Move.');
        s.after(7, () => s.say('brandt', 'The square is one big hole. That is where they come up. Give me a moment with it and there will be fewer behind us.'));
      },
      tick(s, dt) {
        if (s.vars.tram == null) return false;
        s.vars.tram += dt;
        s.meter = { label: 'Tram charging', value: s.vars.tram / 32 };
        return s.vars.tram >= 32;
      },
    },
    escape({
      goal: 'Escape on the tram', at: [77, 61], to: [80, 63], label: 'Take the tram out', siege: { first: 8, size: 6 },
      enter(s) {
        if (!s.burrows.length) s.addBurrow(45, 44, { rate: 2.6, cap: 12, wake: 60 });
        s.addPickup(74, 61, 'med');
        s.say('okafor', 'Tram is ready. It goes when we say.');
      },
    }),
  ],
  after: [
    ['yun', 'Eleven thousand people, and we have not found one. Where did they go?'],
    ['wren', 'The last tram out of Eastfield went to the seed vault, thirteen days ago. It is the only door on Fallow built to stay shut.'],
  ],
};

// ------------------------------------------------------------------ 3
const seedVault = {
  id: 'seed-vault', swarm: 1.05, name: 'The Seed Vault', place: 'Vault yard, Coldridge', size: [74, 66], seed: 21, start: [37, 58],
  brief: [
    ['wren', 'The vault is cut into the ridge. The door weighs ninety tonnes, and it takes over two minutes to open.'],
    ['okafor', 'And while it opens?'],
    ['wren', 'It is loud, and it is lit. You will have company.'],
    ['okafor', 'Then we make a yard and we keep it. If there are people behind that door, they have waited long enough.'],
  ],
  build(m) {
    m.rim();
    m.road(34, 24, 6, 39).slab(20, 11, 34, 26).road(4, 42, 66, 4);
    // The ridge and the vault behind it.
    m.fill(2, 2, 70, 9, 2);
    for (let x = 3; x < 73; x += 3) if (x < 27 || x > 46) m.items.push({ t: 'rock', x, y: 6, r: 4.4, turn: x, squash: 1.1 });
    m.fill(30, 3, 14, 8, 0);
    m.room(29, 2, 16, 9, [['s', 5, 6]], { tall: 4, tint: 2 });
    m.gate('vault', 34, 10, 6, 1);
    m.prop('desk', 32, 4, 2, 1, { kind: 1 }).crate(41, 4, 2).crate(42, 4, 2);
    m.prop('console', 41, 13, 2, 1, { kind: 1 });
    // Barricades with gaps on every side.
    m.bags(24, 20, 5, 1).bags(45, 20, 5, 1).bags(29, 28, 4, 1).bags(41, 28, 4, 1).bags(22, 14, 1, 4).bags(51, 14, 1, 4);
    m.box(17, 24, 2, 5).box(55, 23, 2, 5).box(24, 33, 5, 2).box(46, 33, 5, 2).crate(33, 19, 2).crate(40, 20);
    m.house(6, 32, 8, 7, { tint: 1 }).house(60, 31, 8, 7, { tint: 0 }).silo(10, 50, 3).silo(17, 52, 2.4).truck(50, 48, 'h').truck(24, 49, 'h');
    m.field(4, 47, 24, 15, { crops: 0.4 }).field(46, 50, 24, 12, { crops: 0.5 });
    m.pole(29, 13, { on: false, group: 'yard' }).pole(45, 13, { on: false, group: 'yard' }).pole(21, 30, { on: false, group: 'yard' }).pole(53, 30, { on: false, group: 'yard' }).pole(32, 40, { on: true, flicker: true });
    m.scatter('tree', 8, [[37, 58], [37, 20]], 9).scatter('rock', 6, [[37, 58], [37, 20]], 9);
  },
  stages: [
    {
      goal: 'Reach the vault door', mark: [37, 15],
      enter(s) {
        s.pack(37, 43, 6); s.pack(12, 43, 5); s.pack(60, 43, 5); s.pack(37, 27, 6);
        s.addPickup(28, 46, 'parts'); s.addPickup(58, 48, 'parts'); s.addPickup(43, 41, 'flares');
        s.after(1.5, () => s.say('yun', 'That door. There are lamps burning on the inside of the glass.'));
      },
      tick: (s) => s.near(37, 17, 6),
    },
    {
      goal: 'Start the door', at: [37, 20], mark: [42, 15],
      enter(s) {
        s.addPickup(26, 17, 'nades'); s.addPickup(48, 17, 'nades'); s.addPickup(31, 24, 'med'); s.addPickup(44, 24, 'flares');
        s.addUse(42, 14.6, { label: 'Start the vault door', time: 1.5, r: 2.4, done: () => { s.vars.go = true; } });
        s.say('okafor', 'Grab what is in those crates first. Once this door moves, everything on the ridge will hear it.');
      },
      tick: (s) => s.vars.go,
      pass: (s) => s.setLamps('yard', true),
    },
    {
      goal: 'Stay by the door until it opens', at: [37, 17], mark: [37, 16],
      enter(s) {
        s.vars.door = 0;
        const W = [[14, 22], [18, 38]], E = [[60, 22], [56, 38]], S = [[34, 42], [41, 42]];
        s.wave(S, 8, 3);
        s.after(16, () => { s.wave(W, 10, 4); s.say('vale', 'Left side! Left side!'); });
        s.after(34, () => { s.wave(E, 10, 4); s.addPickup(37, 22, 'med'); });
        s.after(52, () => { s.wave([...W, ...E], 15, 5); s.addPickup(35, 14, 'nades'); s.say('wren', 'Lantern, I see heat coming in from four kilometres out. All of it is heading for you.'); });
        s.after(74, () => { s.wave([...S, [30, 25], [44, 25]], 14, 4); s.addPickup(33, 16, 'flares'); });
        s.after(94, () => { s.wave([...W, ...E, ...S], 22, 7); s.addPickup(39, 14, 'med'); s.say('brandt', 'This is the big one!'); });
      },
      tick(s, dt) {
        const near = s.near(37, 17, 11);
        if (near) s.vars.door += dt;
        s.meter = { label: near ? 'Vault door opening' : 'Door stalled: get back to it', value: s.vars.door / 112, bad: !near };
        return s.vars.door >= 112;
      },
      pass: (s) => s.openGate('vault'),
    },
    escape({
      goal: 'Escape into the vault', at: [37, 17], to: [36, 5.6], label: 'Seal the door behind you', siege: { first: 5, size: 8 },
      enter(s) { s.addBodies(36, 6, 9, 4); s.say('okafor', 'Door is open! Get inside. It shuts when we say, and not before we are all through.'); },
      tick(s) { if (s.near(37, 7, 3) && s.once('in')) s.say('vale', 'These are not people. These are harrows. All of them.'); },
    }),
  ],
  after: [
    ['brandt', 'Harrows bite. This is one cut, end to end. It went through bone like it was not there.'],
    ['yun', 'The door was locked from the inside. The people are gone and the harrows are dead. So who locked it?'],
    ['okafor', 'Everybody check your corners.'],
  ],
};

// ------------------------------------------------------------------ 4
const cleanCuts = {
  id: 'clean-cuts', swarm: 1.5, name: 'Clean Cuts', place: 'Coldridge processing works', size: [98, 62], seed: 33, start: [9, 31],
  brief: [
    ['wren', 'There is a service tunnel out of the vault. It ends at the processing works. We had movement there an hour ago. Now we have nothing at all.'],
    ['yun', 'Nothing is good, though? Nothing is good.'],
    ['wren', 'Sixty harrows went into that building, Private. I would like to know what happened to them.'],
    ['okafor', 'Stay close. If your radio starts to hiss, say so.'],
  ],
  build(m) {
    m.rim();
    m.slab(4, 12, 90, 40);
    // Three halls joined by wide doors.
    m.wall(20, 10, 1, 17, { tint: 2 }).wall(20, 36, 1, 17, { tint: 2 }).wall(20, 10, 74, 1, { tint: 2 }).wall(20, 52, 74, 1, { tint: 2 });
    m.wall(50, 11, 1, 10, { tint: 2 }).wall(50, 26, 1, 12, { tint: 2 }).wall(50, 43, 1, 9, { tint: 2 });
    m.wall(76, 11, 1, 14, { tint: 2 }).wall(76, 32, 1, 20, { tint: 2 });
    // Machinery to lose sight of each other behind.
    for (const [x, y] of [[26, 16], [26, 24], [26, 37], [26, 45], [38, 16], [38, 24], [38, 37], [38, 45]]) m.prop('press', x, y, 6, 3);
    m.silo(57, 17, 2.8).silo(66, 17, 2.8).silo(57, 45, 2.8).silo(66, 45, 2.8).prop('press', 58, 28, 8, 3).prop('press', 58, 34, 8, 2);
    m.box(80, 15, 3, 6).box(86, 15, 3, 6).box(80, 41, 3, 6).box(86, 41, 3, 6).crate(53, 23, 2).crate(54, 23).crate(72, 40, 2).crate(35, 31).crate(47, 30, 2);
    m.prop('hatch', 61, 11, 2, 2, { kind: 1 });
    m.prop('breaker', 47, 12, 2, 1, { kind: 1 }).prop('breaker', 72, 50, 2, 1, { kind: 1 }).prop('console', 90, 30, 1, 3, { kind: 1 });
    for (const [x, y] of [[23, 13], [23, 49], [35, 20], [35, 42], [53, 13], [53, 49], [73, 13], [70, 31], [79, 27], [91, 13], [91, 49]]) m.pole(x, y, { on: false, group: 'works' });
    m.pole(14, 26, { on: true, flicker: true });
    m.scatter('rock', 4, [[9, 31]], 6);
  },
  stages: [
    {
      goal: 'Search the works', mark: [55, 32],
      enter(s) {
        s.addBodies(24, 31, 6, 3); s.addBodies(34, 28, 9, 5); s.addBodies(44, 40, 10, 5); s.addBodies(46, 20, 7, 4); s.addBodies(62, 24, 9, 6); s.addBodies(62, 40, 8, 5);
        s.addPickup(23, 44, 'flares'); s.addPickup(35, 47, 'nades'); s.addPickup(47, 48, 'parts'); s.addPickup(24, 19, 'parts');
        s.after(2, () => s.say('vale', 'My radio is hissing.'));
      },
      tick(s) {
        if (s.near(29, 31, 6) && s.once('dead')) s.say('brandt', 'Dead. Dead. All of them dead. We did not do this.');
        if (s.near(40, 31, 6) && s.once('runner')) {
          // One harrow comes hopping, and it is not coming for you.
          s.addHarrow(56, 31.5, { flee: [44, 32] });
          s.vars.ghost = s.addGleaner(58, 32, { calm: true });
          s.vars.ghost.show = 0; s.vars.ghost.shy = true;
          s.after(1.35, () => {
            const h = s.harrows[0], g = s.vars.ghost;
            if (h) { g.x = h.x + 1.6; g.y = h.y; g.a = Math.PI; g.swing = 1; g.show = 1; s.emit('strike', { x: g.x, y: g.y, a: g.a }); s.hurtHarrow(h, 999, Math.PI, g); }
          });
          s.after(3.4, () => { s.vars.ghost.gone = true; s.emit('cloak', { x: s.vars.ghost.x, y: s.vars.ghost.y }); });
          s.after(3.8, () => s.say('yun', 'It was trying to get away. It was scared. What was that? What was that?'));
        }
        return s.vars.runner && s.near(55, 32, 5) && s.stageTime > 4;
      },
    },
    {
      goal: 'Find what is in here with you', secret: true, at: [55, 32], mark: (s) => s.gleaners.map((g) => [g.x, g.y]),
      enter(s) {
        s.vars.seen = 0;
        s.addPickup(56, 24, 'flares'); s.addPickup(69, 36, 'med');
        s.addGleaner(68, 31, { wait: 3 });
        s.say('okafor', 'Backs together. It bends light, so give it some. Nobody fires until I know what it is.');
      },
      tick(s, dt) {
        const g = s.gleaners[0];
        if (!g) return true;
        if (g.show > 0.8 && Math.hypot(g.x - s.leader.x, g.y - s.leader.y) < 13) s.vars.seen += dt;
        return s.vars.seen > 2;
      },
    },
    {
      goal: 'Restore the lights at both breakers', at: [55, 32], mark: open('fuses'),
      enter(s) {
        s.vars.n = 0;
        s.vars.fuses = [[48, 14], [73, 49]].map(([x, y]) => s.addUse(x, y, { label: 'Reset the breaker', time: 2.4, r: 2.3, done: () => {
          s.vars.n++;
          if (s.vars.n === 1) { s.wave([[30, 31], [62, 31]], 9, 2); if (!s.feud) s.after(5, () => s.say('brandt', 'It went straight past me. It could have had my head off, and it went for the harrow.')); }
        } }));
        if (!s.gleaners.length) s.addGleaner(62, 31, { wait: 2 });
        s.pack(66, 23, 6); s.pack(32, 41, 6);
        s.addPickup(53, 47, 'flares'); s.addPickup(43, 13, 'med'); s.addPickup(72, 21, 'nades');
        s.say('vale', 'It is a machine. No, there is somebody in it. Behind the glass. Somebody very small.');
        s.after(5, () => s.say('okafor', s.feud ? 'It did nothing until we shot it. Next one, fingers off triggers.' : 'It is looking right at us and doing nothing. So we do nothing. Fingers off triggers.'));
        s.after(11, () => s.say('wren', 'Lantern, I have no file for that. I have no file for anything like that.'));
      },
      tick: (s) => s.vars.n >= 2,
      pass: (s) => s.setLamps('works', true),
    },
    {
      goal: 'Read the works log', at: [66, 32], mark: [88, 31],
      enter(s) {
        s.addUse(88.6, 31.5, { label: 'Read the works log', time: 1.4, r: 2.4, done: () => { s.vars.read = true; } });
        s.addPickup(69, 26, 'med'); s.addPickup(56, 38, 'nades'); s.addPickup(56, 30, 'flares'); s.addPickup(83, 38, 'parts'); s.addPickup(83, 24, 'parts');
        s.say('brandt', 'Lights! I can see them now. There are three of them.');
        s.after(4, () => s.say('okafor', 'They are only cutting harrows. Keep your fire off them.'));
        s.siege({ first: 2, size: 7 });
        while (s.gleaners.length < 3) s.addGleaner(80 + s.gleaners.length * 4, 30, { wait: 2 });
      },
      tick: (s) => s.vars.read,
    },
    escape({
      goal: 'Escape down the freight shaft', at: [84, 31], to: [62, 14.4], label: 'Take the freight shaft', siege: { first: 6, size: 7 },
      enter(s) {
        while (s.gleaners.length < 3) s.addGleaner(68 + s.gleaners.length * 4, 30, { wait: 2 });
        s.addPickup(72, 26, 'med'); s.addPickup(68, 37, 'nades');
        s.say('okafor', 'That is enough reading. The freight shaft runs to the quarry. The gleaners can keep this place.');
      },
    }),
  ],
  after: [
    ['yun', 'Works log, day sixteen. "They walked past us. They stood in the hall and killed two hundred harrows, and they walked past us. Then Dell shot at one."'],
    ['okafor', 'And after that they did not walk past. Remember Dell, all of you.'],
    ['wren', 'The log has a name for them. Gleaners. The ones who come after the harvest and clean the field.'],
    ['vale', 'The one in the glass had tubes going in. Hundreds. I do not think it has walked on its own legs since before we had legs.'],
  ],
};

// ------------------------------------------------------------------ 5
const burrows = (s) => { for (const [x, y] of [[80, 66], [80, 22], [38, 16], [15, 18]]) s.addBurrow(x, y, { rate: 4.4, cap: 6, wake: 20 }); };
const quarry = (s) => {
  const shut = s.burrows.filter((b) => !b.alive).length;
  if (shut > 0 && s.once('b1')) s.say('okafor', 'One burrow shut. That is fewer behind us.');
  if (shut > 3 && s.once('b4')) s.say('brandt', 'All four. They are only coming from the edges now.');
  // Fresh gleaners keep arriving, though never many at once.
  if (s.gleaners.length === 0 && !s.vars.wait) { s.vars.wait = true; s.after(24, () => { s.vars.wait = false; if (s.gleaners.length < 2) s.addGleaner(s.rng.pick([46, 62]), 38, { wait: 2 }); }); }
};
const threeSides = {
  id: 'three-sides', swarm: 1.08, name: 'Three Sides', place: 'Halden quarry', size: [96, 78], seed: 47, start: [10, 68],
  brief: [
    ['wren', 'The harrows started in the Halden quarry. Four burrows are open there. The way on is a maintenance hatch at the far side, and the key to it is in the site office. Every burrow you close is fewer of them behind you.'],
    ['brandt', 'And the gleaners?'],
    ['wren', 'They have had the same idea.'],
    ['okafor', 'They kill harrows. We kill harrows. Watch where you throw things, and there is no reason for anyone to fall out.'],
  ],
  build(m) {
    m.rim(3);
    m.road(4, 65, 60, 5).road(60, 40, 5, 30).road(25, 38, 40, 5).road(25, 12, 5, 30).road(60, 12, 5, 30);
    // Quarry terraces: long rock faces with ramps between.
    const face = (x, y, len, dir) => { for (let i = 0; i < len; i += 2) m.rock(x + (dir === 'h' ? i : 0), y + (dir === 'h' ? 0 : i), 1.7); };
    face(6, 56, 15, 'h'); face(30, 56, 25, 'h'); face(72, 58, 16, 'h');
    face(36, 28, 20, 'h'); face(12, 30, 8, 'h'); face(72, 34, 16, 'h'); face(44, 7, 14, 'v'); face(48, 47, 6, 'v');
    m.box(33, 60, 5, 2).box(46, 71, 5, 2).truck(38, 45, 'h').truck(67, 49, 'v').truck(30, 20, 'v').prop('crusher', 52, 32, 6, 4).prop('crusher', 14, 38, 5, 4);
    m.silo(82, 50, 3).silo(74, 9, 2.6).box(34, 34, 5, 2).box(68, 20, 2, 5);
    for (const [x, y, r] of [[15, 18, 6], [80, 22, 6], [80, 66, 6], [38, 16, 6]]) m.churn(x, y, r);
    m.room(23, 5, 9, 6, [['s', 3, 3]], { tint: 1 }).prop('desk', 24, 6, 2, 1, { kind: 1 });
    m.room(82, 38, 9, 7, [['w', 3, 2]], { tint: 3, tall: 3 }).prop('hatch', 87, 40, 2, 2, { kind: 1 });
    m.crate(44, 40, 2).crate(45, 40).crate(57, 62, 2).crate(22, 60).crate(66, 44).bags(56, 44, 3, 1).bags(29, 44, 3, 1);
    m.pole(24, 62, { on: true, flicker: true }).pole(58, 46, { on: true }).pole(32, 11, { on: true, flicker: true }).pole(66, 30, { on: false }).pole(80, 47, { on: true });
    m.scatter('rock', 14, [[10, 68], [15, 18], [80, 22], [80, 66], [38, 16], [62, 42]], 7);
  },
  stages: [
    {
      goal: 'Get the hatch key from the site office', mark: (s) => [[27.5, 8], ...s.burrows.filter((b) => b.alive).map((b) => [b.x, b.y, 'Burrow'])],
      enter(s) {
        burrows(s);
        for (const b of s.burrows) s.pack(b.x, b.y + 3, 4);
        s.pack(45, 41, 5); s.pack(62, 52, 4);
        s.addGleaner(62, 30, { wait: 1 }); s.addGleaner(70, 44, { wait: 1 });
        for (const [x, y, w] of [[42, 60, 'nades'], [54, 67, 'med'], [66, 61, 'flares'], [48, 36, 'med'], [58, 38, 'nades'], [28, 32, 'flares'], [66, 16, 'med'], [32, 26, 'nades'], [20, 24, 'med'], [22, 44, 'parts'], [86, 54, 'parts'], [52, 14, 'parts'], [85, 42.5, 'parts']]) s.addPickup(x, y, w);
        s.addUse(27.5, 8, { label: 'Take the hatch key', time: 1.4, r: 2, done: () => { s.vars.key = true; } });
        s.after(2, () => s.say('yun', 'I can hear cutting. They started without us.'));
      },
      tick(s) {
        quarry(s);
        if (s.leader.y < 44 && s.once('call')) s.say('sorley', 'Lantern Squad? This is Sorley. I am alive. I am under the beacon at Highfield. Please listen to me.');
        return s.vars.key;
      },
    },
    {
      goal: 'Cross the quarry', at: [27.5, 13], mark: (s) => [[62, 42], ...s.burrows.filter((b) => b.alive).map((b) => [b.x, b.y, 'Burrow'])],
      enter(s) {
        if (!s.burrows.length) burrows(s);
        s.siege({ first: 3, size: 6 });
        s.say('brandt', 'Key. Good. Something heard the door.');
      },
      tick(s) {
        quarry(s);
        if (s.leader.x > 42 && s.once('old')) s.say('sorley', 'I have watched the gleaners for nineteen days. They are old, Sergeant. I do not mean their kind. I mean each one of them. The machines breathe for them, and mend them, and never stop.');
        return s.near(62, 42, 6);
      },
    },
    escape({
      goal: 'Escape through the hatch', at: [62, 42], to: [86, 41], label: 'Go down the hatch', siege: { first: 10, size: 6 },
      enter(s) {
        if (!s.burrows.length) burrows(s);
        s.pack(80, 43, 5);
        s.addPickup(66, 40, 'med'); s.addPickup(66, 46, 'nades');
        s.say('sorley', 'There is a hatch by the crane shed. It runs all the way to Highfield. Come and see what the beacon is for.');
        s.after(12, () => s.say('sorley', 'If you mean to live forever, you cannot leave something loose that eats worlds. That is all this is to them. Keeping house.'));
      },
      tick(s) {
        quarry(s);
        if (s.near(76, 43, 5) && s.once('watch')) {
          const g = s.addGleaner(77, 50, { calm: true });
          g.show = 0.4; g.a = -1.5;
          s.say('vale', 'It is right there. It is looking at us. It is just looking.');
          s.after(6, () => { g.gone = true; s.emit('cloak', { x: g.x, y: g.y }); });
        }
      },
    }),
  ],
  after: [
    ['sorley', 'Highfield has a harvest beacon. Four billion candela. On a clear night every harrow on this continent can see it.'],
    ['okafor', 'You want to call all of them. To one place.'],
    ['sorley', 'I want to end it in one place. I only ever needed someone to stand there.'],
  ],
};

// ------------------------------------------------------------------ 6
// It ends with a choice: one lift has power, and there are two of them.
const LEVERS = { people: [38, 59.5], harvest: [48, 59.5] };
const witnesses = (s) => { while (s.gleaners.length < 3) s.addGleaner(...[[38.6, 52], [47.4, 52], [43, 47.6]][s.gleaners.length], { wait: 1 }); };
const knock = (s, dt) => { s.vars.knocking = (s.vars.knocking ?? 0.1) + dt; if (s.vars.knocking > 3.6) { s.vars.knocking = 0.1; s.emit('knock', { x: 34.5, y: 59.5, k: 1 }); } };
const lastLight = {
  id: 'last-light', swarm: 1.08, name: 'Last Light', place: 'Highfield beacon', size: [86, 86], seed: 58, start: [43, 77],
  brief: [
    ['wren', 'If you light that beacon, every harrow that can walk will come. I have one ship and no artillery. Say it out loud for me, Sergeant.'],
    ['okafor', 'We light it. We hold it. When they are all there, Sorley drops the beacon\'s reactor charge on the field, and we are in the air before the rest arrive.'],
    ['sorley', 'And the gleaners will come too. They always come to where the harrows are.'],
    ['okafor', 'Then let them see whose side the light is on.'],
  ],
  build(m) {
    m.rim();
    m.road(40, 52, 6, 31).road(4, 40, 78, 6).road(40, 4, 6, 30);
    m.slab(28, 28, 30, 30);
    m.prop('beacon', 40, 38, 6, 6);
    m.prop('console', 42, 45, 2, 1, { kind: 1 });
    m.bags(30, 33, 1, 5).bags(30, 47, 1, 5).bags(55, 33, 1, 5).bags(55, 47, 1, 5).bags(33, 30, 5, 1).bags(47, 30, 5, 1).bags(33, 55, 5, 1).bags(47, 55, 5, 1);
    m.crate(36, 36, 2).crate(49, 36, 2).crate(36, 49, 2).crate(49, 49, 2).box(20, 24, 2, 5).box(63, 24, 2, 5).box(20, 56, 5, 2).box(61, 57, 5, 2);
    m.field(5, 5, 32, 19, { crops: 0.55 }).field(49, 5, 32, 19, { crops: 0.55 }).field(5, 60, 32, 20, { crops: 0.55 }).field(49, 60, 32, 20, { crops: 0.55 });
    // Two cargo lifts, just outside the sandbags. What they are for comes later.
    m.slab(31, 56, 7, 7).slab(48, 56, 7, 7).prop('lift', 32, 57, 5, 5, { kind: 1, cargo: 'people' }).prop('lift', 49, 57, 5, 5, { kind: 1, cargo: 'harvest' });
    m.prop('lander', 35, 73, 5, 6);
    m.house(9, 30, 7, 6, { tint: 2 }).house(70, 49, 7, 6, { tint: 1 }).silo(72, 33, 2.8).silo(12, 52, 2.8).truck(37, 64, 'v').truck(47, 22, 'v');
    m.pole(32, 32, { on: false, group: 'field' }).pole(53, 32, { on: false, group: 'field' }).pole(32, 53, { on: false, group: 'field' }).pole(53, 53, { on: false, group: 'field' }).pole(38, 70, { on: true, flicker: true });
    m.scatter('tree', 10, [[43, 77], [43, 43]], 15).scatter('rock', 8, [[43, 77], [43, 43]], 15);
  },
  stages: [
    {
      goal: 'Fight through to the beacon', mark: [43, 47],
      enter(s) {
        s.pack(43, 62, 7); s.pack(43, 52, 6); s.pack(24, 43, 6); s.pack(62, 43, 6);
        s.addGleaner(35, 58, { wait: 2 }); s.addGleaner(52, 50, { wait: 3 });
        s.addPickup(46, 72, 'flares'); s.addPickup(33, 66, 'nades'); s.addPickup(52, 66, 'med');
        s.after(1.5, () => s.say('sorley', 'I can see your lamps from up here. So can they. Hurry.'));
      },
      tick: (s) => s.near(43, 48, 4),
    },
    {
      goal: 'Light the beacon', at: [43, 50], mark: [43, 46.5],
      enter(s) {
        for (const [x, y, w] of [[34, 34, 'nades'], [51, 34, 'nades'], [34, 51, 'flares'], [51, 51, 'med'], [38, 47, 'med']]) s.addPickup(x, y, w);
        s.addUse(43, 46.6, { label: 'Light the beacon', time: 2.2, r: 2.4, done: () => { s.vars.lit = true; } });
        s.say('okafor', 'Take everything in those crates. There is no second try at this.');
        s.after(6, () => s.say('sorley', 'There is something under Highfield I have not told you about. Afterwards. You will need your hands free.'));
      },
      tick: (s) => s.vars.lit,
      pass(s) { s.setLamps('field', true); s.vars.beacon = true; s.emit('beacon'); },
    },
    {
      goal: 'Hold the beacon', at: [43, 50],
      enter(s) {
        const N = [[36, 14], [50, 14]], S = [[36, 72], [50, 72]], W = [[10, 42], [16, 44]], E = [[76, 42], [70, 44]];
        for (const g of s.gleaners) g.gone = true;
        s.wave(S, 12, 4);
        s.after(8, () => s.say('yun', 'The horizon is moving. The whole horizon.'));
        s.after(16, () => s.wave([...W, ...E], 16, 5));
        s.after(33, () => { s.wave([...N, ...S], 20, 6); s.addPickup(40, 48, 'nades'); });
        s.after(40, () => {
          for (const [x, y] of [[43, 53], [35, 43], [51, 43]]) { const g = s.addGleaner(x, y, { calm: true }); g.show = 0; g.a = Math.atan2(43 - y, 43 - x); }
          s.after(1.4, () => s.say('vale', 'Behind us! Gleaners, inside the line. Three of them. They just walked in.'));
          s.after(5, () => s.say('okafor', 'Leave them be. Look at them. They are facing out.'));
          s.after(8, () => { s.makeTruce(); s.say('gleaner', 'YOUR LIVES ARE SHORT. OURS ARE NOT. WE WILL STAND IN FRONT.'); });
        });
        s.after(56, () => { s.wave([...N, ...E, ...W], 26, 7); s.addPickup(46, 48, 'med'); s.addPickup(38, 41, 'flares'); });
        s.after(78, () => { s.wave([...N, ...S, ...E, ...W], 34, 10); s.addPickup(43, 35, 'nades'); s.say('sorley', 'Reactor charge at eighty percent. Keep them out there a little longer!'); });
        s.after(98, () => s.wave([...N, ...S, ...E, ...W], 30, 9));
      },
      tick(s) { s.meter = { label: 'Reactor charge', value: s.stageTime / 116 }; return s.stageTime > 116; },
      pass: (s) => { if (!s.truce) s.makeTruce(); },
    },
    {
      goal: 'Find out what is knocking', at: [43, 48], mark: (s) => (s.stageTime > 8 ? [LEVERS.people] : []),
      enter(s) {
        witnesses(s);
        s.emit('sweep');
        s.say('sorley', 'Get down!');
        // The charge clears the field, but not the slab the squad stands on.
        for (const h of [...s.harrows]) if (Math.hypot(h.x - 43, h.y - 43) > 13) s.hurtHarrow(h, 999, Math.atan2(h.y - 43, h.x - 43), null);
        s.queue.length = 0;
        s.addPickup(43, 48.5, 'med');
        s.after(3, () => s.say('wren', 'Field is clear, Lantern, but not for long. More are coming over the ridge. Get to the ship.'));
        s.after(9, () => s.say('vale', 'Sergeant. Something is knocking. Under the ground.'));
      },
      tick(s, dt) { if (s.stageTime > 7) knock(s, dt); return s.stageTime > 12 && s.near(...LEVERS.people, 3); },
    },
    {
      goal: 'Raise one lift', note: 'There is power for one, once', choice: true, at: [43, 55],
      mark: (s) => s.vars.lifts.filter((u) => u.on).map((u) => [u.x, u.y]),
      enter(s) {
        s.choice = null;
        witnesses(s);
        const lever = (what, label) => s.addUse(...LEVERS[what], { label, time: 3, r: 1.9, on: false, done: () => s.choose(what) });
        s.vars.lifts = [lever('people', 'Raise the shelter: 412 people'), lever('harvest', 'Raise the harvest: grain for 900,000')];
        const say = (at, who, text) => s.after(at, () => { if (!s.choice) s.say(who, text); });
        const live = (at) => s.after(at, () => { for (const u of s.vars.lifts) u.on = true; });
        const which = 'West lift is the shelter. East lift is the harvest store. There is power left to raise one of them.';
        const ridge = [[34, 22], [52, 22], [16, 40], [70, 40]];
        s.siege({ first: s.again ? 15 : 44, size: 4, from: ridge });
        if (s.again) { say(0.3, 'sorley', which); live(1); return; }
        say(0.3, 'sorley', 'The last tram from Eastfield. Four hundred and twelve people. The gleaners got them out of the vault and locked it behind them.');
        say(8.8, 'sorley', 'My charge brought down their stairs and set the stores alight. I knew it might. You would never have lit the beacon.');
        say(16.8, 'sorley', which);
        live(19);
        say(24, 'wren', 'Caldera Ring lives on that grain. Nine hundred thousand people, already on quarter rations. I will not order this one.');
        say(32.3, 'yun', 'My sister is on Caldera.');
        say(35.6, 'brandt', 'I can hear them, Yun. I can hear them from up here.');
        say(40.2, 'gleaner', 'WE CHOSE ONCE. WE HAVE HAD A LONG TIME TO THINK ABOUT IT.');
        say(48, 'wren', 'They are over the ridge. Whatever you are going to do, Sergeant, do it now.');
      },
      tick(s, dt) { knock(s, dt); return !!s.choice; },
      pass(s) { s.choice ??= 'people'; },
    },
    escape({
      goal: 'Escape to the ship', at: [43, 58], to: [42.6, 76], label: 'Board and leave Fallow', siege: { first: 9, size: 13, from: [[34, 24], [52, 24], [20, 42], [66, 42]] },
      enter(s) {
        witnesses(s);
        if (s.choice === 'people') {
          s.after(4.6, () => s.say('vale', 'They are coming up. Sergeant, there are children.'));
          s.after(9.3, () => s.say('sorley', 'The east lift is dead. That was a whole year of Fallow down there.'));
          s.after(15, () => s.say('wren', 'Bring them home, Lantern. I will call Caldera myself.'));
          s.after(20, () => s.say('yun', 'She will understand. She has to.'));
          return;
        }
        for (const [at, k] of [[1.2, 0.8], [3.6, 0.45], [5.8, 0.2]]) s.after(at, () => s.emit('knock', { x: 34.5, y: 59.5, k }));
        s.after(4.4, () => s.say('sorley', 'It is dry. All of it. Caldera eats this winter.'));
        s.after(9.5, () => s.say('vale', 'The knocking has stopped.'));
        s.after(12, () => {
          // They go and stand where the knocking was.
          s.gleaners.forEach((g, i) => {
            s.emit('cloak', { x: g.x, y: g.y });
            [g.x, g.y] = [[38, 57.4], [38, 61.6], [34.5, 56.4]][i % 3];
            g.show = 0; g.calm = true; g.vx = g.vy = 0; g.a = Math.atan2(59.5 - g.y, 34.5 - g.x);
          });
        });
        s.after(13.5, () => s.say('brandt', 'Nobody say anything. Just go.'));
        s.after(18, () => s.say('yun', 'The gleaners are standing at the west lift. All three of them. They are not leaving.'));
      },
      tick(s) { if (s.choice === 'people' && s.stageTime > 12 && s.near(43, 68, 5) && s.once('wave')) s.say('yun', 'The gleaners are holding them off. All three of them. Do we wave?'); },
    }),
  ],
  after: (choice) => [
    ...(choice === 'harvest' ? [
      ['sorley', 'I kept them alive for thirteen days on a promise. I would rather not talk, if you do not mind.'],
      ['wren', 'The hold is full. Caldera Ring sends its thanks to everyone on Fallow. I have not answered yet.'],
    ] : [
      ['sorley', 'I watched the beacon until we were through the cloud. The gleaners were still standing in front of it.'],
      ['wren', 'Four hundred and twelve, all counted, asleep in my corridors. Caldera Ring asked me when the grain is coming. I told them the truth.'],
    ]),
    ['okafor', 'Captain, one of the gleaners left something on our ramp. It is a lamp. A Halden work lamp, switched off, set down very carefully.'],
    ['wren', 'Sergeant, I pulled the rest of the Halden filing. Fallow was the first world they seeded with harrows. There are forty more.'],
    ['okafor', 'Then somebody should go and turn their lights off.'],
  ],
};

// What is said once a mission is over. The last one depends on the choice.
export const afterword = (m, choice) => (typeof m.after === 'function' ? m.after(choice) : m.after);

export const MISSIONS = [deadAir, elevenThousand, seedVault, cleanCuts, threeSides, lastLight];

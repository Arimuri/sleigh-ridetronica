(function (createSleigh) {
  if (typeof module === 'object' && module.exports) {
    module.exports = createSleigh(require('./data.js'));
  } else {
    window.Sleigh = createSleigh(window.SleighData);
  }
})(function (data) {
  'use strict';
  const { onsets, melody } = data;
  const width = 1920;
  const height = 1080;
  const fps = 12;
  const frames = 444;
  const leadSeconds = 1;

  // Shift music cues past the silent opening.
  const videoFrame = (f) => leadSeconds * fps + f;
  const cueFrame = (t) => videoFrame(Math.round(t * fps));
  const firstBeat = videoFrame(2 * fps),
    theme = videoFrame(13 * fps);
  const finalWide = videoFrame(28 * fps),
    impact = videoFrame(30 * fps);

  // Give each drum hit three frames to squash and release the trees.
  const hits = new Set();
  for (const { t, strength } of [...onsets.drum].sort((a, b) => b.strength - a.strength)) {
    const f = cueFrame(t);
    if (strength >= 0.4 && ![...hits].some((h) => Math.abs(h - f) < 3)) hits.add(f);
  }
  const treeHeight = (f) => (f < firstBeat ? 1 : hits.has(f) ? 0.7 : hits.has(f - 1) ? 1.1 : 1);

  const paper = '#12746b',
    ink = '#f5f0e2',
    green = '#94d9ba',
    orange = '#e07b30';
  const { sin, cos, PI, min, max } = Math;
  const tau = PI * 2,
    mod = (a, b) => a - b * Math.floor(a / b);
  const clamp = (x) => max(0, min(1, x));
  const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  // A fixed seed gives each frame the same pen jitter on every pass.
  const rand = (a) => {
    let n = Math.imul(a, 0x9e3779b1);
    n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
    return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
  };

  // Match each jump cue to an attack in the melody stem.
  function note(t) {
    const key = melody.find((n) => n.t === t);
    if (!key || !onsets['serum-06'].some((n) => n.frame === key.frame && Math.abs(n.t - t) < 0.5 / fps))
      throw Error('Missing serum-06 note at ' + t);
    return videoFrame(key.frame);
  }

  const level = 442,
    slope = (10.5 * PI) / 180,
    grade = Math.tan(slope);
  // Ease the sled into the first beat and let the pen strokes follow it.
  const origin = firstBeat + 2;
  const clock = (f) => {
    if (f < firstBeat) return origin + 1 / 12 + (f - firstBeat);
    const t = f - firstBeat + 1;
    return t < 6 ? origin + (t * t) / 12 : min(f, impact);
  };
  const phase = (f) => clock(f) - theme;
  const glideX = (f) => (f >= finalWide ? 691 : 741 + 68 * sin(((phase(f) - 18) * tau) / 144));
  const entranceX = glideX(firstBeat);
  const sledX = (f) =>
    f < firstBeat ? entranceX - (entranceX + 65) * (1 - f / firstBeat) ** 2 : glideX(f);
  // The ridgeline runs almost level in the distance. The foreground
  // pitches down the full 10.5 degrees at the runner.
  const hill = (x, y) => y + (x - 630) * 0.047;
  const snow = (x, y = level) =>
    y + (x - 630) * (0.047 + (grade - 0.047) * clamp((y - 356) / (level - 356)));

  const relief = 31,
    left = 102,
    right = 53,
    offset = 11;
  const effects = ['ribbon', 'arcs', 'tree', 'ribbon-stripe', 'tree-row'];
  // Jump on short pickups and land on the next downbeat.
  const tune = melody.flatMap(({ t, length }) =>
    t % 1 === 0.25 && length < 0.75 && t + 0.75 <= 29 ? [[note(t), note(t + 0.75)]] : []
  );
  const contacts = tune.map(([off, land], j) => {
    const effect = effects[j % effects.length];
    const c = { off, land, effect, runOut: j === 1 || j === 5, height: 174, distance: 378 };
    if (effect === 'arcs')
      Object.assign(c, j === 6 ? { radius: 342, spin: -1 } : { radius: 330, spin: 1 });
    if (effect === 'tree') c.colour = j === 7 ? green : ink;
    return c;
  });

  // Each cut sets the frame and zoom for the next camera position.
  const cuts = [0, 4, 6, 9, 11, 14, 16, 18, 20, 22, 24, 26, 28].map((t, i) => [
    i ? videoFrame(t * fps) : 0,
    t >= 14 && i % 2 ? 1.43 : 1,
  ]);
  const cruise = 40; // Drawing units per frame between jumps.
  function travel(f) {
    f = min(f, impact);
    // Glide into the theme, then alternate run-ups and jumps.
    if (f <= theme) return (f - origin) * cruise;
    let from = theme,
      distance = (theme - origin) * cruise;
    for (const c of contacts) {
      const glide = (t) => (c.runOut ? 75 * t - 4 * t * t : t * (c.off - from > 3 ? cruise : 46));
      if (f <= c.off) return distance + glide(f - from);
      distance += glide(c.off - from);
      if (f <= c.land) return distance + (c.distance * (f - c.off)) / (c.land - c.off);
      distance += c.distance;
      from = c.land;
    }
    return distance + (f - from) * cruise;
  }
  function bank(dx) {
    return relief * ease(1 - Math.abs(dx) / (dx < 0 ? left : right));
  }

  // Find the smallest lift that clears the bank along the entire runner.
  function support(dx, angle) {
    const ca = cos(angle),
      sa = sin(angle);
    let lift = -Infinity,
      foot = 0;
    function sample(u, v) {
      const px = u * ca - v * sa,
        py = u * sa + v * ca;
      const h = bank(dx + px) + py - grade * px;
      if (h > lift) {
        lift = h;
        foot = px;
      }
    }
    for (let u = -45; u <= 24; u++) sample(u, 0);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      sample(24 + 38 * t - 15 * t * t, -20 * t * t);
    }
    return { lift, foot };
  }
  const launchAngle = -0.065;
  const lip = support(offset, launchAngle);
  for (const c of contacts) c.crest = travel(c.off) - offset;
  function flight(c, t) {
    const lift = (1 - t) * lip.lift + 4 * t * (1 - t) * c.height;
    const tangent = Math.atan(grade + (lip.lift + 4 * c.height * (2 * t - 1)) / c.distance);
    const pitch = slope - 0.27 * sin(tau * t) - 0.115 * sin(PI * t);
    const angle = 0.38 * pitch + 0.62 * (0.79 * tangent - 0.3 * sin(PI * t));
    const leaving = launchAngle + (angle - launchAngle) * ease(t / 0.17);
    return { lift, angle: leaving + (slope - leaving) * ease((t - 0.8) / 0.2) };
  }
  const noseX = (a) => 47 * cos(a) + 21 * sin(a),
    noseY = (a) => 47 * sin(a) - 21 * cos(a);
  function motion(f) {
    const x = sledX(f),
      run = travel(f),
      scale = cuts.findLast(([at]) => at <= f)[1];
    // Rotate about the end of the quadratic runner, keeping it on the trunk.
    if (f >= impact) {
      const angle = slope + (([12, 7, 2][f - impact] || 0) * PI) / 180;
      return {
        x,
        run,
        scale,
        angle,
        bodyX: x + noseX(slope) - noseX(angle),
        lift: noseY(angle) - noseY(slope),
      };
    }
    const active = contacts.find((c) => f >= c.off && f <= c.land);
    if (active)
      return { x, run, scale, ...flight(active, (f - active.off) / (active.land - active.off)) };
    const next = contacts.find((c) => c.off > f);
    const dx = next ? run - next.crest : -Infinity;
    if (dx <= -left - 47) return { x, run, scale, lift: 0, angle: slope };
    const angle = slope - 0.4 * ease((dx + 125) / 89);
    return { x, run, scale, angle, ...support(dx, angle) };
  }

  // Both takeoff and landing count as ground contact.
  const grounded = (f) => !contacts.some((c) => c.off < f && f < c.land);
  const mint = '#7fe0a8',
    vermilion = '#ff6739';
  function phrase(t) {
    const hit = onsets['serum-05'].find((o) => Math.abs(o.t - t) < 0.5 / fps);
    if (!hit) throw Error('Missing serum-05 attack at ' + t);
    return videoFrame(hit.frame);
  }
  // The first ornament trail follows the opening synth phrase.
  const introFrames = [];
  for (const [from, to] of [
    [2.25, 3.25],
    [4.25, 5.25],
    [6.25, 13],
  ]) {
    for (let t = from; t <= to; t += 0.25) introFrames.push(phrase(t));
  }
  if (new Set(introFrames).size !== 38) throw Error('Expected 38 distinct serum-05 attacks');
  function track(f, i) {
    const heel = travel(f) - 73;
    const dy = -max(...contacts.map((c) => bank(heel - c.crest)));
    return { f, heel, dy, kind: ['ball', 'star', 'bell'][i % 3], colour: i % 2 ? vermilion : '#ffffff' };
  }

  // Restart the ornament pattern at the first jump and skip airborne hits.
  const laterTracks = onsets['serum-23']
    .map(({ t }) => cueFrame(t))
    .filter((f) => f >= contacts[0].off && f < impact && grounded(f))
    .map(track);
  const tracks = [...introFrames.map(track), ...laterTracks];

  // Stamp each airborne note in world coordinates so it survives camera cuts.
  const colourGhosts = [];
  const gold = '#e9c15a';
  const colours = ['#ff6855', mint, gold];
  function stamp(f, colour) {
    const { run, lift, angle } = motion(f);
    return { f, run, lift, angle, colour };
  }
  for (const c of contacts) {
    const notes = melody.map((n) => videoFrame(n.frame)).filter((f) => f >= c.off && f < c.land);
    for (const f of notes) colourGhosts.push(stamp(f, colours[colourGhosts.length % 3]));
  }

  // Near and distant pines share three tiers with slanted lower edges.
  function pineTiers(px, h, foot) {
    const top = foot - h;
    return [
      [0.385, 0.9, 0.222],
      [0.205, 0.675, 0.186],
      [0, 0.45, 0.149],
    ].map(([apex, base, span]) => {
      const y = top + base * h,
        r = h * span;
      return [
        [px - r, y + 0.013 * h],
        [px, top + apex * h],
        [px + r, y - 0.013 * h],
      ];
    });
  }

  // Screen coordinates, independent of the zoom cuts and drum pulse.
  const darkPine = '#0b4640';
  const sizes = [
    { h: 960, foot: 702, step: 180 },
    { h: 1330, foot: 773, step: 325 },
    { h: 1040, foot: 707, step: 195 },
  ];
  function makePasses(seed) {
    const passes = [];
    let center = 15 + Math.floor(rand(seed++) * 10); // frames 15–24 (1.25–2.0 s)
    while (center + 4 < 27.5 * fps) {
      const colour = rand(seed++) < 0.5 ? ink : darkPine;
      const size = sizes[Math.floor(rand(seed++) * sizes.length)];
      passes.push({ center, colour, ...size });
      center += 7 * fps + Math.floor(rand(seed++) * (6 * fps + 1));
    }
    return passes;
  }
  const passes = makePasses(43328);
  function foreground(ctx, f) {
    for (const { center, h, foot, step, colour } of passes) {
      const px = 600 - (f - center) * step;
      if (Math.abs(px - 600) >= 600 + 0.222 * h) continue;
      ctx.save();
      ctx.fillStyle = colour;
      // Scale the trunk of the 60-unit grove tree into a solid rectangle.
      const trunk = h * ((1.21 * 1.35) / 60);
      ctx.fillRect(px - trunk / 2, foot - 0.16 * h, trunk, 0.16 * h);
      for (const [a, b, c] of pineTiers(px, h, foot)) {
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.lineTo(...c);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Same pine tiers and ornament outlines as the grove and the sled trail.
  // The ground anchor is one runner tip past the sled's last world position.
  const firH = 474,
    headroom = 124,
    trunk = travel(impact) + noseX(slope);
  const spring = [0.7, 1.15, 1, 0.925, 1.056, 1, 0.982, 1];
  const baubles = [
    // tier (from the bottom), offset from the trunk, shape, ink, fall time, landing
    [2, -13, 'star', '#ffffff'],
    [2, 47, 'ball', vermilion, 10],
    [2, -49, 'ball', vermilion],
    [1, -49, 'bell', vermilion, 8, 'sled'],
    [1, 1, 'ball', vermilion],
    [1, 87, 'star', '#ffffff'],
    [0, 3, 'star', '#ffffff'],
    [0, 95, 'bell', vermilion, 7],
  ];
  function finale(f) {
    const age = f - impact,
      px = sledX(f) + (trunk - travel(f)),
      foot = snow(px);
    const pulse = spring[age] ?? 1;
    const tiers = pineTiers(0, firH, 0);
    const marks = baubles.map(([i, dx, kind, colour, duration, where]) => {
      const [a, tip, b] = tiers[i];
      // Leave the bottom left branch clear for the runner and the falling bell.
      const rim =
        i === 2 && dx < -40
          ? tip[1] + ((a[1] - tip[1]) * dx) / a[0]
          : a[1] + ((b[1] - a[1]) * (dx - a[0])) / (b[0] - a[0]) - (i === 0 && !duration ? 26 : 6);
      const sx = px + dx;
      let sy = foot + pulse * rim;
      if (duration && age >= 0) {
        // Detached ornaments keep their pre-squash height on the hit.
        // The sled's seat is y=-24 in its own tilted coordinates.
        const rest = snow(sx) - (where === 'sled' ? 24 / cos(slope) : 0) - 19;
        sy = foot + rim + (rest - foot - rim) * clamp(age / duration) ** 2;
      }
      return { sx, sy, kind, colour };
    });
    marks.push({ sx: px, sy: foot - firH * pulse, kind: 'star', colour: gold, size: 1.25, solid: true });
    return { px, foot, pulse, marks };
  }

  function drawScene(ctx, f) {
    const time = phase(f);
    let seed = Math.round(time * 14509);
    const tremble = () => rand(++seed) - 0.5;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 1200, 675);

    const { x, run, scale, lift, angle, bodyX = x } = motion(f);
    const runnerY = snow(x) - lift;
    // Frame the whole tree, including its 115% rebound, at the 29s cut.
    if (f >= finalWide) ctx.translate(0, headroom);
    if (scale > 1) {
      ctx.translate(848, 485);
      ctx.scale(scale, scale);
      ctx.translate(-x, -snow(x));
    }
    const pen = (colour, w) => {
      ctx.lineWidth = w / scale ** 0.4;
      ctx.strokeStyle = colour;
      ctx.beginPath();
    };
    const line = (x, y, u, v, j = 0.58) => {
      ctx.moveTo(x + j * tremble(), y + j * tremble());
      ctx.lineTo(u + j * tremble(), v + j * tremble());
    };

    // Outline the polygon, then fill pairs of edge intersections with hatch lines.
    function plot(pts, colour, gap, angle, w = 1.04, weight = 1.3, hatch = colour) {
      pen(colour, weight);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.stroke();
      if (!gap) return;
      const ca = cos(angle),
        sa = sin(angle);
      const q = pts.map(([x, y]) => [ca * x + sa * y, ca * y - sa * x]),
        ys = q.map((p) => p[1]);
      const top = min(...ys),
        bottom = max(...ys);
      pen(hatch, w);
      for (let y = top + gap * (0.5 + tremble() * 0.13); y < bottom; y += gap) {
        const xs = [];
        let a = q.at(-1);
        for (const b of q) {
          if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
          a = b;
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const l = xs[i],
            r = xs[i + 1];
          line(ca * l - sa * y, sa * l + ca * y, ca * r - sa * y, sa * r + ca * y, 1.35);
        }
      }
      ctx.stroke();
    }
    const repeat = (period, shift, margin, cb) => {
      const at = -mod(shift, period);
      for (let x = at - period; x < 1200 + margin; x += period) if (x + period >= -margin) cb(x);
    };

    // Hatch the distant hills in paper coordinates.
    function cape(x, y, outline, colour, gap, angle, w, hatch = colour) {
      const pts = outline.map(([dx, dy]) => [x + dx, hill(x + dx, y - dy)]);
      plot(pts, colour, gap, angle, w, 1.3, hatch);
    }
    const strip = (period, shift, y, shape, colour, gap, angle, w) => {
      const x = -mod(shift, period) - period;
      const points = [[x, 0]];
      // Stitch before hatching to avoid vertical closing marks at tile edges.
      let offset = 0;
      while (x + offset < 1200 + period) {
        for (const [u, v] of shape) points.push([x + offset + u, v]);
        offset += period;
      }
      points.push([x + offset, shape[0][1]], [x + offset, 0]);
      // Only the rear strip's diagonal strokes pulse. Preserve the contour and mesh.
      const hit = f >= firstBeat && hits.has(f);
      cape(0, y, points, colour, gap, angle, hit ? 1.8 * w : w, hit ? '#ffffff' : colour);
    };
    const advance = (run - travel(theme + 4)) / 42;
    const drift = 44 + advance;
    strip(
      880,
      (drift * 880) / 144,
      348,
      [
        [0, 43],
        [99, 59],
        [156, 54],
        [303, 76],
        [402, 74],
        [501, 51],
        [702, 49],
        [815, 55],
      ],
      green,
      7,
      -0.61,
      1
    );
    repeat(1070, (1070 * drift) / 144 + 190, 0, (x) => {
      cape(
        x,
        356,
        [
          [0, 0],
          [54, 12],
          [91, 30],
          [201, 33],
          [224, 31],
          [260, 39],
          [379, 27],
          [483, 8],
          [638, 0],
        ],
        ink,
        4.3,
        0.45,
        1.05
      );
      cape(
        x + 210,
        362,
        [
          [0, 0],
          [210, 20],
          [326, 26],
          [388, 25],
          [451, 30],
          [632, 12],
          [673, 0],
        ],
        green,
        6,
        -0.41,
        1.05
      );
      cape(
        x + 674,
        356,
        [
          [0, 0],
          [132, 12],
          [161, 23],
          [203, 32],
          [278, 35],
          [356, 16],
          [393, 0],
        ],
        ink,
        5,
        0.45,
        1
      );
    });
    pen(ink, 1.28);
    line(-20, hill(-20, 356), 1220, hill(1220, 356));
    ctx.stroke();
    // Keep the short slope strokes clear of the upturned runner.
    ctx.save();
    ctx.beginPath();
    ctx.rect(-100, -100, 1400, 875);
    ctx.save();
    ctx.translate(bodyX, runnerY);
    ctx.rotate(angle);
    ctx.rect(-51, -36, 104, 44);
    ctx.restore();
    ctx.clip('evenodd');
    for (let k = 0; k < 2; k++) {
      pen(k ? green : ink, k ? 1.25 : 1);
      for (let j = 0; j < 96; j++) {
        const a = j * 13 + k * 1428,
          d = rand(a + 44);
        const y = 358 + 167 * d * d + sin(0.26 * j + (tau * time) / 12) * 1.15;
        const x =
          mod(rand(a + 3) * 1600 - (((advance + 39) * 1600) / 144) * (d > 0.65 ? 2 : 1), 1600) - 190;
        const w = 7 + rand(a + 98) ** 3 * 132;
        const endX = x + w * (1 + 0.28 * cos((tau * time) / 24 + j));
        const v = snow(x, y);
        line(x, v, endX, v + (endX - x) * grade + 0.65 * tremble());
      }
      ctx.stroke();
    }

    ctx.restore();

    // Give each tree its own pen seed so the sled stays independent of the grove.
    const sceneSeed = seed;
    function mask(vertices) {
      ctx.beginPath();
      for (const p of vertices) ctx.lineTo(...p);
      ctx.closePath();
      ctx.fillStyle = paper;
      ctx.fill();
    }
    function pine(px, h, col, foot, age = Infinity, pulse = treeHeight(f)) {
      ctx.save();
      if (age >= 3) {
        ctx.translate(0, foot);
        ctx.scale(1, pulse);
        ctx.translate(0, -foot);
      }
      const width = age === Infinity ? min(1.21, 0.76 + 0.009 * h) : 1.5;
      const tiers = pineTiers(px, h, foot);
      // Grow the tree from the bottom and draw the crown in two passes.
      if (age < 1) tiers.length = 1;
      else if (age < 2) tiers.length = 2;
      // A narrow paper margin separates each silhouette from the distant mesh.
      for (const tier of tiers) {
        mask(tier);
        ctx.strokeStyle = paper;
        ctx.lineWidth = (width + 1.35) / scale ** 0.4;
        ctx.stroke();
      }
      pen(col, width * 1.35);
      line(px, foot - 0.16 * h, px, foot, 0.32);
      ctx.stroke();
      for (const tier of tiers) {
        mask(tier);
        if (age === 2 && tier === tiers[2]) {
          const [a, b, c] = tier;
          pen(col, width);
          line(...a, ...b);
          line(...b, px + (c[0] - px) * 0.22, b[1] + (c[1] - b[1]) * 0.22);
          line(...c, ...a);
          for (let j = 0; j < 5; j++) {
            const t = 0.98 - j * 0.101,
              r = 0.66 - j * 0.067;
            line(
              px + (a[0] - px) * t,
              b[1] + (a[1] - b[1]) * t,
              px + (c[0] - px) * r,
              b[1] + (c[1] - b[1]) * r
            );
          }
          ctx.stroke();
        } else plot(tier, col, min(6, max(3.4, h * 0.072)), -0.61, min(1.15, 0.83 * width), width);
      }
      ctx.restore();
    }
    const grove = [
      [80, 35, green, 12],
      [109, 60, ink, 15],
      [295, 28, green, 7],
      [457, 49, ink, 15],
      [488, 32, green, 14],
      [835, 41, green, 13],
      [987, 62, ink, 17],
      [1016, 43, green, 18],
    ];
    // Tile outside both edges so even paired trees enter tip by tip.
    grove.sort((a, b) => a[3] - b[3]);
    for (const [px, h, col, d] of grove) {
      repeat(1200, (advance * 1600) / 144, 36, (origin) => {
        seed = 4114 + px * 179;
        pine(origin + px, h, col, hill(origin + px, 356) + d);
      });
    }
    seed = sceneSeed;
    // A broad approach and a shorter back slope. Leave the hatch ends
    // open where they meet the snow, so the mound grows out of the grade.
    function mound(cx) {
      const rim = [];
      for (let i = -30; i <= 30; i++) {
        const dx = ((i < 0 ? left : right) * i) / 30;
        const u = cx + dx;
        rim.push([u, snow(u) - bank(dx)]);
      }
      mask(rim);
      ctx.save();
      ctx.clip();
      pen(ink, 1.02);
      for (let u = cx - left - 10; u < cx + right + 60; u += 9.2)
        line(u - 6, snow(u) + 4, u + 48, snow(u) - 41, 1.05);
      ctx.stroke();
      ctx.restore();
      pen(ink, 1.55);
      ctx.moveTo(cx - left - 28, snow(cx - left - 28));
      for (const [u, v] of rim) ctx.lineTo(u + tremble() * 0.29, v + tremble() * 0.38);
      ctx.lineTo(cx + right + 25, snow(cx + right + 25));
      ctx.stroke();
    }
    const screen = (c) => x + c.crest - run;
    for (const c of contacts) {
      const cx = screen(c);
      if (f >= firstBeat && cx >= -100 && cx <= 1355) mound(cx);
    }

    function ornament(mark) {
      const sx = x + mark.heel - run;
      if (sx < -32) return;
      bauble({ sx, sy: snow(sx) + mark.dy - 19, ...mark });
    }
    function bauble({ sx, sy, kind, colour: col, size = 1, solid = false }) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(size, size);
      const w = 2;
      const ring = (r, cy = 0, n = 28) =>
        Array.from({ length: n }, (_, i) => [r * cos((tau * i) / n), cy + r * sin((tau * i) / n)]);
      const parts = [];
      const outline = (pts) => parts.push(pts);
      if (kind === 'ball') {
        outline([
          [-5, -13.2],
          [-5, -22],
          [5, -22],
          [5, -13.2],
        ]);
        outline(ring(16, 2));
      } else if (kind === 'star') {
        outline(
          Array.from({ length: 10 }, (_, i) => {
            const a = (tau * i) / 10 - PI / 2,
              r = i % 2 ? 9.6 : 22;
            return [r * cos(a), r * sin(a)];
          })
        );
      } else {
        outline(ring(4, 15, 14));
        outline([
          [-18, 9],
          [-12, 1],
          [-11, -9],
          [-8, -15],
          [-4, -18],
          [4, -18],
          [8, -15],
          [11, -9],
          [12, 1],
          [18, 9],
        ]);
      }
      for (const pts of parts) plot(pts, paper, 0, 0, 0, w + 2.2);
      for (const pts of parts) {
        plot(pts, col, 0, 0, 0, w);
        if (solid) {
          ctx.fillStyle = col;
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // The prints stay in slope coordinates, including across camera cuts.
    function pose(c, t) {
      const px = screen(c) + offset + c.distance * t;
      const { lift, angle } = flight(c, t);
      return [px, snow(px) - lift, angle];
    }
    function ribbon(jump, end) {
      const n = 16,
        steps = Math.ceil(75 * end);
      // Extend the ribbon from the bank to the heel of the runner.
      const x = screen(jump),
        y = snow(x) - relief;
      const [u, v, a] = pose(jump, end);
      const heel = end === 1 ? 0 : 44;
      const dx = u - heel * cos(a) - x,
        dy = v - heel * sin(a) - y;
      const bow = 4 * jump.height * end * end;
      const lines = [];
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) * 0.5) * 3.25;
        const accent = i === 0 || i === 6 || i === 15;
        const pts = [];
        lines.push({
          pts,
          col: accent ? orange : i < 7 ? ink : green,
          weight: accent ? 1.72 : 1.28 + tremble() * 0.16,
        });
        for (let k = 0; k <= steps; k++) {
          const q = k / steps,
            t = q * end;
          const lean = Math.atan2(dy + bow * (2 * q - 1), dx);
          const width =
            off *
            (0.09 + 0.91 * sin(PI * t) ** 0.63) *
            (end === 1 ? 1 : 1 - 0.46 * ease((q - 0.57) / 0.43));
          pts.push([
            x + q * dx - width * sin(lean) + tremble() * 0.65,
            y + q * dy - bow * q * (1 - q) + width * cos(lean) + tremble() * 0.74,
          ]);
        }
      }
      mask([...lines[0].pts, ...lines.at(-1).pts.slice().reverse()]);
      const striped = jump.effect === 'ribbon-stripe';
      if (striped) {
        // Space the hatch marks evenly along the arc.
        const a = lines[0].pts,
          b = lines.at(-1).pts;
        const dist = [0];
        for (let i = 1; i <= steps; i++) {
          const delta = (k) => (a[i][k] + b[i][k] - a[i - 1][k] - b[i - 1][k]) * 0.5;
          dist.push(dist[i - 1] + Math.hypot(delta(0), delta(1)));
        }
        const at = (edge, d) => {
          const i = max(
              1,
              dist.findIndex((v) => v >= d)
            ),
            t = (d - dist[i - 1]) / (dist[i] - dist[i - 1]);
          return edge[i].map((v, k) => edge[i - 1][k] + (v - edge[i - 1][k]) * t);
        };
        for (let i = 0, d = 2; d + 12 < dist.at(-1); i++, d += 9) {
          pen(i % 2 ? ink : vermilion, 1.48);
          ctx.moveTo(...at(a, d + 12));
          ctx.lineTo(...at(b, d));
          ctx.stroke();
        }
      }
      for (const { pts, col, weight } of striped ? [lines[0], lines.at(-1)] : lines) {
        pen(col, weight);
        for (const p of pts) ctx.lineTo(...p);
        ctx.stroke();
      }
    }

    function bridge(age, opening, contact) {
      const { radius, spin } = contact;
      const heel = -30;
      const origin = offset + lip.foot;
      ctx.save();
      ctx.translate(0, -bank(origin));
      pen(ink, 1.48);
      line(-43 - heel, 1, 24 - heel, 1);
      line(-48 - heel, 5, 17 - heel, 5);
      ctx.stroke();
      ctx.restore();
      const n = 15;
      const size = 0.4 * radius * (0.08 + 0.92 * (1 - (1 - min(opening / 32, 1)) ** 2));
      for (let j = 0; j < n; j++) {
        const q = j / (n - 1),
          t = opening - q * 11;
        if (t < 0.55) continue;
        const r = size * (1 - 0.54 * q) * (0.125 + 0.875 * ease(t / 7));
        const tilt = ease((t - 0.5) / 11) * max(0.26, 1 - ease((t - 13) / 19));
        const h = r * (0.122 + (radius > 300 ? 1.01 : 0.91) * tilt) + 10 * (1 - ease(t / 7));
        const lean = spin * r * tilt * (0.66 - q * 1.5);
        const colour = j % 5 === 0 ? vermilion : j < 9 ? ink : mint;
        pen(colour, j % 5 === 0 ? 1.7 : 1.27 + tremble() * 0.16);
        // Both feet follow the actual snow profile as the arc leaves the mound.
        const footY = (bank(origin - r) + bank(origin + r)) * 0.5;
        const pitchY = (bank(origin + r) - bank(origin - r)) * 0.5;
        for (let m = 0; m <= 56; m++) {
          const a = (m * PI) / 56;
          ctx.lineTo(
            r * cos(a) + lean * sin(a) + tremble() * 0.65,
            -footY - pitchY * cos(a) - h * sin(a) + tremble() * 0.74
          );
        }
        ctx.stroke();
      }
      if (age < 12) {
        ctx.translate(0, -bank(origin));
        for (let b = 0; b < 2; b++) {
          pen(b ? vermilion : ink, 1.65);
          for (let d = b; d < 29; d += 2) {
            const speed = rand(240 + d * 17),
              vx = (rand(d * 5 + 8) - 0.55) * 18;
            const rise = 4 + speed * 13;
            const t = age + rand(d * 19 + 28) * 1.12;
            const y = t * (t * 1.51 - rise) - 3;
            // Powder comes off the heel along a short section of the blade.
            const sx = -10 - 24 * rand(d * 37 + 17);
            if (y < 0)
              line(
                sx + vx * t,
                y,
                sx + vx * (t + 0.42),
                y + (t * 3 - rise) * (0.27 + 0.3 * ease(t / 3))
              );
          }
          ctx.stroke();
        }
      }
    }
    function burst(x) {
      const y = snow(x) - relief;
      for (let j = 0; j < 12; j++) {
        const a = 0.31 + 0.17 * j,
          d = 10 + (j % 3) * 5;
        pen(j % 4 === 0 ? orange : j < 6 ? green : ink, 1.55);
        line(x - d * cos(a), y - d * sin(a), x - (d + 15) * cos(a), y - (d + 15) * sin(a));
        ctx.stroke();
      }
    }

    const shape = [
      [-41, -31],
      [-31, -31],
      [-24, -24],
      [34, -24],
      [28, -13],
      [-32, -13],
    ];
    function runner() {
      ctx.moveTo(-45, -1);
      ctx.lineTo(24, -1);
      ctx.quadraticCurveTo(43, -1, 47, -21);
      ctx.moveTo(-25, -1);
      ctx.lineTo(-22, -14);
      ctx.moveTo(18, -1);
      ctx.lineTo(21, -14);
      ctx.stroke();
    }
    // Thin the coloured outline over its last three frames.
    function ghost(mark) {
      const age = f - mark.f,
        life = 8;
      if (age < 0 || age >= life) return;
      const u = x + mark.run - run;
      const taper = [0.26, 0.51, 0.76][life - age - 1] ?? 1;
      ctx.save();
      ctx.translate(u, snow(u) - mark.lift);
      ctx.rotate(mark.angle);
      const width = 2 * taper;
      pen(paper, width + 2.2 * taper);
      runner();
      plot(shape, paper, 0, 0, 0, width + 2.2 * taper);
      pen(mark.colour, width);
      runner();
      plot(shape, mark.colour, 0, 0, 0, width);
      ctx.restore();
    }
    function sleigh([x, y, a]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      for (const margin of [true, false]) {
        if (margin && grounded(f)) {
          plot(shape, paper, 0, 0, 0, 4.6);
          continue;
        }
        pen(margin ? paper : ink, margin ? 4.8 : 2.6);
        runner();
        if (margin) plot(shape, paper, 0, 0, 0, 4.6);
      }
      mask(shape);
      plot(shape, orange, 2.35, -0.67, 1.55, 2.1);
      ctx.restore();
    }

    // Each jump leaves a ribbon, a fan of arcs or a stand of trees.
    for (const c of contacts) {
      const age = f - c.off,
        cx = screen(c);
      if (age < 0 || cx + c.distance + 90 < 0) continue;
      const progress = clamp(age / (c.land - c.off));
      seed = (c.off - theme) * 711;
      if (c.effect.startsWith('ribbon') && age > 0) ribbon(c, progress);
      if (c.effect === 'arcs') {
        const u = cx + offset + lip.foot;
        ctx.save();
        ctx.translate(u, snow(u));
        ctx.transform(1, grade, 0, 1, 0, 0);
        // Hold the arcs open as the sled moves away.
        const opening = min(21, (run - travel(c.off)) / 18);
        bridge(age, opening, c);
        ctx.restore();
      }
      if (c.effect === 'tree-row') {
        for (let i = 0; i < 3 && age >= 2 * i; i++) {
          const dx = offset + lip.foot + 64 * i,
            u = cx + dx;
          pine(u, 80, ink, snow(u) - bank(dx), age - 2 * i);
        }
      }
      if (c.effect === 'tree') {
        // This tree and the burst share the lip's slope and speed.
        pine(cx - 18, 160, c.colour, snow(cx) - relief - 40, age);
        burst(cx);
      }
    }
    for (const mark of tracks) {
      if (mark.f > f) break;
      seed = (mark.f - theme) * 913;
      ornament(mark);
    }
    for (const mark of colourGhosts) ghost(mark);
    if (f >= finalWide) {
      const { px, foot, pulse, marks } = finale(f);
      if (px - firH * 0.222 < 1225) {
        seed = 4114;
        pine(px, firH, ink, foot, Infinity, pulse);
        for (const mark of marks) bauble(mark);
      }
    }
    seed = sceneSeed;
    sleigh([bodyX, runnerY, angle]);
    ctx.restore();
    foreground(ctx, f);
  }

  // The drawing uses a 1200 by 675 coordinate system.
  function draw(ctx, frame) {
    ctx.save();
    ctx.setTransform(width / 1200, 0, 0, height / 675, 0, 0);
    ctx.beginPath();
    drawScene(ctx, frame);
    ctx.restore();
  }
  return { draw, frames, fps, width, height, leadSeconds };
});

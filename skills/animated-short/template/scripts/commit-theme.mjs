#!/usr/bin/env node
// Make a look the project's theme: writes theme/theme.json, copies the chosen preview stills to
// theme/reference/, renders the combined frame there, and writes STYLE.md (the look in plain words).
//
//   npm run commit-theme -- B                       candidate B as it is
//   npm run commit-theme -- --preset retro          a built-in preset as it is
//   npm run commit-theme -- --character A --scene B --captions C [--palette B]
//   npm run commit-theme -- A --captions C          A, with C's captions
//   add --no-render to skip rendering theme/reference/frame.png
//
// A pick is a candidate id (theme/candidates/<id>.json) or a preset name (theme/presets/<name>.json).
// Groups: character = theme.character; scene = theme.scene and theme.format; captions = theme.captions;
// palette = theme.palette, theme.grade and theme.fog (defaults to the scene pick, so sets keep their colours).
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, bundleProject, candidateIds, loadCandidate, loadPresets, loadSchema, openRenderer, readJson, rel, withRetry} from './lib/common.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const noRender = argv.includes('--no-render');
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && argv[i - 1] !== '--no-render'));

const main = async () => {
  const schema = await loadSchema();
  const presets = loadPresets();
  const ids = new Set(candidateIds());

  /** A pick: candidate or preset, resolved to a full theme (and the candidate's preview brief, if any). */
  const pick = (name) => {
    if (!name) return null;
    if (ids.has(name)) {
      const c = loadCandidate(schema, presets, name);
      return {name, kind: 'candidate', theme: c.theme, brief: c.candidate.preview};
    }
    if (presets[name]) return {name, kind: 'preset', theme: schema.resolveTheme(presets[name], presets, `theme/presets/${name}.json`), brief: null};
    throw new Error(`"${name}" is neither a candidate (theme/candidates/${name}.json) nor a preset (${Object.keys(presets).join(', ')})`);
  };

  const base = pick(positional[0] ?? flag('preset') ?? flag('scene') ?? flag('character') ?? flag('captions'));
  if (!base) {
    console.error('Name what to commit, e.g. `npm run commit-theme -- B` or `-- --character A --scene B --captions C`.');
    process.exit(1);
  }
  const ch = pick(flag('character')) ?? base;
  const sc = pick(flag('scene')) ?? base;
  const cap = pick(flag('captions')) ?? base;
  const pal = pick(flag('palette')) ?? sc;

  // The character keeps the colours it was chosen with. Its colour fields may say "outline" (the palette's line
  // colour); when the palette comes from another pick, those would silently change. Unless --palette was given
  // (an explicit request to recolour), pin them to hex from the character's own theme.
  const character = structuredClone(ch.theme.character);
  const carry = !flag('palette') && ch.name !== pal.name;
  if (carry) {
    const own = ch.theme.palette.outline;
    const pin = (o, k) => {
      if (o[k] === 'outline') o[k] = own;
    };
    pin(character.outline, 'color');
    pin(character.eyes, 'color');
    pin(character.limbs, 'color');
  }

  const mixed = new Set([ch.name, sc.name, cap.name, pal.name]).size > 1;
  const theme = {
    name: mixed ? `${ch.theme.name} / ${sc.theme.name} / ${cap.theme.name}` : base.theme.name,
    description: mixed
      ? `Characters from "${ch.theme.name}", sets from "${sc.theme.name}", captions from "${cap.theme.name}", colours from "${pal.theme.name}".`
      : base.theme.description,
    format: sc.theme.format,
    palette: pal.theme.palette,
    grade: pal.theme.grade,
    fog: pal.theme.fog,
    character,
    scene: sc.theme.scene,
    captions: cap.theme.captions,
  };
  // fully resolved and validated: what the engine will read
  const resolved = schema.resolveTheme(theme, presets, 'the committed theme');
  fs.writeFileSync(rel('theme/theme.json'), JSON.stringify(resolved, null, 2) + '\n');
  console.log(`wrote theme/theme.json  (${resolved.name})`);
  // say where every part came from
  const from = (p) => (p.kind === 'candidate' ? `candidate ${p.name} ("${p.theme.name}")` : `preset ${p.name}`);
  const rows = [
    ['characters (theme.character: body, face, outline, limbs, hands, shoes, skin)', from(ch)],
    ['sets (theme.scene: shapes, materials, light) and format', from(sc)],
    ['captions (theme.captions)', from(cap)],
    ['colours (theme.palette, grade, fog: walls, props, outfit roles hero1/rival1...)', `${from(pal)}${flag('palette') ? ' (--palette)' : ' (follows the sets)'}`],
    [
      'character line, eye and limb colours',
      carry
        ? `${from(ch)}: pinned to ${ch.theme.palette.outline} so the characters match their board`
        : flag('palette') && ch.name !== pal.name
          ? `${from(pal)}: --palette recolours the characters' lines too`
          : from(ch),
    ],
  ];
  console.log('\nWhere each part came from:');
  for (const [what, src] of rows) console.log(`  ${what}\n      <- ${src}`);
  console.log('');

  // characters must stand out from the floor and walls they stand on (most of all when parts are mixed)
  const rgb = (h) => {
    const m = /^#?([0-9a-f]{6})/i.exec(h ?? '');
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const dist = (a, b) => {
    const x = rgb(a);
    const y = rgb(b);
    return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : 999;
  };
  const line = resolved.character.outline.color === 'outline' ? resolved.palette.outline : resolved.character.outline.color;
  if (resolved.character.outline.width > 0) {
    const near = [
      ['floor (palette.ground)', resolved.palette.ground],
      ['wall (palette.wall)', resolved.palette.wall],
      ['second wall (palette.wallAlt)', resolved.palette.wallAlt],
      ['furniture (palette.wood)', resolved.palette.wood],
    ].filter(([, c]) => dist(line, c) < 70);
    for (const [what, c] of near)
      console.log(`WARNING: the characters' outline ${line} is close to the ${what} ${c}: they will melt into it. Floors, tables and counters are pushed apart automatically, but walls are not: pick another --palette, or change that colour.`);
    if (near.length) console.log('');
  }

  // reference stills: what each group looked like when it was chosen
  const refDir = rel('theme/reference');
  fs.mkdirSync(refDir, {recursive: true});
  for (const f of fs.readdirSync(refDir)) if (/\.(png|json)$/.test(f)) fs.rmSync(path.join(refDir, f));
  const copies = [
    [ch, 'character'],
    [sc, 'scene'],
    [cap, 'captions'],
  ];
  for (const [p, kind] of copies) {
    const src = rel('out/previews', `${p.name}-${kind}.png`);
    if (p.kind === 'candidate' && fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(refDir, `${kind}.png`));
      console.log(`copied out/previews/${p.name}-${kind}.png -> theme/reference/${kind}.png`);
    }
  }
  const brief = sc.brief ?? ch.brief ?? cap.brief ?? schema.DEFAULT_PREVIEW;
  fs.writeFileSync(path.join(refDir, 'preview.json'), JSON.stringify(brief, null, 2) + '\n');

  if (!noRender) {
    const {renderStill, selectComposition} = await import('@remotion/renderer');
    const serveUrl = await bundleProject(rel('out/work/commit-bundle'));
    const r = await openRenderer();
    try {
      const inputProps = {candidate: {theme: resolved, preview: brief}};
      const output = path.join(refDir, 'frame.png');
      await withRetry('frame', async () => {
        const composition = await selectComposition({serveUrl, id: 'Preview-Frame', inputProps, ...r.opts});
        await renderStill({serveUrl, composition, output, frame: 60, inputProps, imageFormat: 'png', ...r.opts});
      });
      console.log('rendered theme/reference/frame.png (the committed look, all together)');
    } finally {
      await r.close();
    }
  }

  fs.writeFileSync(rel('STYLE.md'), styleDoc(resolved, {ch, sc, cap, pal}));
  console.log('wrote STYLE.md');
};

// ---------------------------------------------------------------- STYLE.md

const words = {
  head: {softSquare: 'soft square', round: 'round', tallOval: 'tall oval', bean: 'bean-shaped', flatTop: 'flat-topped'},
  eyes: {tallOval: 'tall oval eyes', dot: 'dot eyes', bigRound: 'big round eyes with pupils', halfLid: 'half-lidded eyes'},
  limbs: {hose: 'bendy rubber-hose limbs', tube: 'thick tube limbs', tapered: 'tapered limbs'},
  hands: {ball: 'round hands', mitten: 'mitten hands', small: 'small dot hands'},
  shoes: {oval: 'oval shoes', boot: 'boots', pointy: 'pointed shoes', round: 'round shoes'},
  torso: {rounded: 'a rounded torso', tapered: 'a torso that narrows to the waist', pear: 'a pear-shaped torso', barrel: 'a barrel torso', box: 'a boxy torso'},
  geometry: {chunky: 'chunky shapes with rounded edges', sharp: 'sharp low-poly shapes', clay: 'puffy clay-like shapes'},
  material: {matte: 'matte', satin: 'softly glossy', toon: 'cel-shaded (flat bands of light)'},
  bg: {gradient: 'a soft gradient sky', flat: 'a flat background colour', paper: 'a paper texture background'},
  box: {none: 'no box behind them', pill: 'a rounded pill behind them', box: 'a box behind them', bar: 'a full-width bar behind them'},
  hl: {color: 'painted in', underline: 'underlined in', box: 'boxed in'},
  entrance: {pop: 'pop in with a small bounce', slide: 'slide up into place', fade: 'fade in', none: 'cut in'},
};

/** A colour field as plain hex ('outline' is the palette's line colour). */
const inkOf = (t, c) => (c === 'outline' ? t.palette.outline : c);

const cap1 = (x) => x.charAt(0).toUpperCase() + x.slice(1);

const styleDoc = (t, src) => {
  const c = t.character;
  const s = t.scene;
  const k = t.captions;
  const fmt = t.format.width > t.format.height ? `landscape ${t.format.width} x ${t.format.height}` : t.format.width === t.format.height ? `square ${t.format.width} x ${t.format.height}` : `vertical ${t.format.width} x ${t.format.height}`;
  const pick = (p) => (p.kind === 'candidate' ? `candidate ${p.name}` : `preset "${p.name}"`);
  return `# Style: ${t.name}

${t.description}

This file describes the committed look in plain words. The look itself lives in \`theme/theme.json\`; the
pictures it was chosen from are in \`theme/reference/\`. Change the look with \`npm run commit-theme\`, not by
editing this file.

- Format: ${fmt}, ${t.format.fps} fps.
- Chosen from: characters ${pick(src.ch)}, sets ${pick(src.sc)}, captions ${pick(src.cap)}, colours ${pick(src.pal)}.

## Characters

${cap1(words.head[c.head.shape])} heads (head ${Math.round(c.head.ratio * 100)}% of the body height), ${words.eyes[c.eyes.style]}${c.brows.style === 'none' ? ', no eyebrows' : `, ${c.brows.style} eyebrows`}${c.blush.on ? ', blushing cheeks' : ''}${c.nose.style === 'none' ? '' : `, a ${c.nose.style} nose`}${c.ears.style === 'none' ? ', no ears' : `, ${c.ears.style} ears`}.
${cap1(words.torso[c.torso.shape])}, ${words.limbs[c.limbs.style]} (${c.limbs.color === 'clothes' ? 'in the clothes colours' : c.limbs.color === 'outline' ? `in the line colour, ${t.palette.outline}` : c.limbs.color === 'skin' ? 'bare skin' : `coloured ${c.limbs.color}`}), ${words.hands[c.hands.style]}${c.hands.color === 'skin' ? '' : ` (gloves, ${c.hands.color})`}, ${words.shoes[c.shoes.style]} in ${c.shoes.color}. Eyes ${inkOf(t, c.eyes.color)}.
${c.outline.width > 0 ? `Outlined ${c.outline.width} su thick (a character is 300 su tall, so about ${((c.outline.width / 300) * 100).toFixed(1)}% of its height) in ${inkOf(t, c.outline.color)}.` : 'No outlines: shapes meet edge to edge.'} Shading: ${c.shading.style === 'flat' ? 'none, flat colour' : c.shading.style === 'strip' ? 'a shadow strip down one side' : 'a soft shadow and a highlight'}.
Everyone shares this body; who they are comes from the outfit (top, hat, hair, glasses, facial hair, skin).

## Sets

${cap1(words.geometry[s.geometry.style])}, ${words.material[s.material.style]}, under ${s.light.keyIntensity >= 2.2 ? 'bright' : 'soft'} light from the ${s.light.keyAngle < 0 ? 'left' : 'right'}. ${cap1(words.bg[s.background.style])}${t.fog.density > 0 ? ', fog in the distance' : ''}${s.tiltShift ? ', a miniature (tilt-shift) blur at the top and bottom of frame' : ''}${s.vignette > 0 ? ', darkened corners' : ''}.

## Colours

Leads wear ${t.palette.hero1} and ${t.palette.hero2}; the other side ${t.palette.rival1} and ${t.palette.rival2}; background people ${t.palette.extras}. Key words and highlights are ${t.palette.highlight}. Walls ${t.palette.wall} and ${t.palette.wallAlt}, ground ${t.palette.ground}, wood ${t.palette.wood}, leaves ${t.palette.foliage}.

## Captions

${k.font} ${k.weight}, ${k.case === 'upper' ? 'ALL CAPS' : k.case === 'lower' ? 'all lower case' : 'sentence case'}, ${k.fill} letters${k.stroke.width > 0 ? ` with a ${k.stroke.width} px ${k.stroke.color} outline` : ''}, ${words.box[k.box.style]}. Up to ${k.wordsPerCaption} words at a time, centred ${Math.round(k.position * 100)}% down the frame; they ${words.entrance[k.entrance]}. The key word is ${words.hl[k.highlight.style]} ${k.highlight.color}${k.numbersHighlight ? '; numbers are always key words' : ''}.
`;
};

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});

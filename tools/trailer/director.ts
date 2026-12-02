/**
 * The trailer's director: runs in the game (vite dev server), sets up one shot
 * at a time and steps the game frame by frame, returning each frame as a PNG.
 * The node script tools/trailer/capture.mjs drives it; tools/trailer/edit.py
 * cuts the frames into the trailer.
 *
 * Every shot is played with Dagny steered by a small script (walk, fight,
 * cast), invulnerable, with the HUD and room names hidden – the trailer's
 * text and sound are put on in the edit, not in the game.
 */
import { SideScene } from '../../src/game/sidescene';
import { OverworldScene } from '../../src/game/overworld';
import { newGame, type GameState } from '../../src/game/state';
import { castSpell } from '../../src/game/side/spells';
import { SPELLS } from '../../src/data/spells';
import type { AreaDef, SpellId } from '../../src/data/types';
import type { Game } from '../../src/game/game';

type Keys = Partial<Record<'left' | 'right' | 'up' | 'down' | 'jump' | 'sword' | 'magic', boolean>>;
const ACT = { left: 0, right: 1, up: 2, down: 3, jump: 4, sword: 5, magic: 6 } as const;

interface Shot {
  /** Frames to record (30 per second). */
  frames: number;
  /** Logic steps per frame: 2 is real speed, 1 is half speed (slow motion). */
  speed?: number;
  /** Steps to run before recording starts (let a guardian wake, a scene settle). */
  warm?: number;
  setup(g: Game, s: GameState): SideScene | OverworldScene;
  steer?(f: number, sc: SideScene, s: GameState): Keys;
}

const g = (): Game => (window as unknown as { dagny: Game }).dagny;

function fresh(extra: (s: GameState) => void = () => undefined): GameState {
  const s = newGame();
  s.flags.push('intro_done');
  s.spells = Object.keys(SPELLS) as SpellId[];
  s.skills = ['nedatstot', 'uppatstot'];
  s.levels = { styrka: 6, magi: 8, liv: 8 };
  s.items.push('svard', 'karbidlampa', 'ficklampa');
  extra(s);
  return s;
}

function side(game: Game, area: string, tx: number, ty: number, facing: 1 | -1 = 1, tone?: string): SideScene {
  const sc = new SideScene(game, area, { x: tx * 16 + 3, y: (ty + 1) * 16 - 22, facing });
  // Another time of day than the room's own (the bell tower by night).
  if (tone) (sc as unknown as { area: AreaDef }).area = { ...sc.area, tone };
  game.setScene(sc);
  sc.nameT = 0;
  return sc;
}

/** Walk up to the guardian and fight: jump and strike, now high, now from above. */
function fight(f: number, sc: SideScene): Keys {
  const b = sc.boss;
  const p = sc.player;
  if (!b || b.dead) return {};
  const dx = b.x + b.w / 2 - (p.x + p.w / 2);
  const k: Keys = {};
  if (Math.abs(dx) > 34) k[dx > 0 ? 'right' : 'left'] = true;
  else if (Math.abs(dx) < 18) k[dx > 0 ? 'left' : 'right'] = true;
  if (f % 26 === 0) k.jump = true;
  if (f % 26 > 6 && f % 26 < 12) k.down = true;
  if (f % 13 === 3) k.sword = true;
  return k;
}

/** A guardian room: Dagny just inside the arena, the guardian woken (and lit, in the dark ones). */
const guardian = (area: string, col: number, steer: Shot['steer'] = (f, sc) => fight(f, sc)): Pick<Shot, 'setup' | 'steer'> => ({
  setup: (game) => {
    const sc = side(game, area, col, 9);
    sc.spell.lyse = 99999;
    return sc;
  },
  steer,
});

export const SHOTS: Record<string, Shot> = {
  // --- The story: home, the bell tower, midsummer ---------------------------------------
  // Mormors by: Dagny comes home to Hulda by the red cottage.
  hem: { frames: 150, setup: (game) => side(game, 'mormors_by', 1, 9), steer: (f) => ({ right: f > 20 && f < 150 }) },
  // Kyrkbyn: up to the bell tower where she was found.
  klockstapel: { frames: 150, setup: (game) => side(game, 'kyrkbyn', 18, 9), steer: (f) => ({ right: f > 16 && f < 190 }) },
  // The same bell tower by night: the bell has started ringing again.
  natt: { frames: 140, speed: 1, setup: (game) => side(game, 'kyrkbyn', 22, 9, 1, 'lyktsken'), steer: (f) => ({ right: f > 30 && f < 70 }) },
  // Midsummer: the maypole, coffee and neighbours.
  midsommar: { frames: 150, setup: (game) => side(game, 'epilog', 22, 9), steer: (f) => ({ right: f > 10 && f < 200 }) },
  // The churchyard under the moon.
  kyrkogarden: { frames: 120, setup: (game) => side(game, 'kyrkogarden', 2, 9), steer: (f) => ({ right: f > 10 }) },
  // The lit dance floor in the park.
  folkparken: { frames: 120, setup: (game) => side(game, 'folkparken_1', 2, 9), steer: (f) => ({ right: f > 10 }) },
  // The far shore where someone once signalled across the water.
  signal: { frames: 210, speed: 1, setup: (game) => side(game, 'signalstranden', 6, 9, 1, 'lyktsken'), steer: (f) => ({ right: f > 10 && f < 110 }) },
  // The lighthouse in a storm.
  fyren: { frames: 50, setup: (game) => side(game, 'fyren_1', 3, 9), steer: () => ({ right: true }) },
  // Mormors by at dusk: Dagny walks past the red cottages.
  by: { frames: 120, setup: (game) => side(game, 'mormors_by', 14, 9), steer: (f) => ({ right: f > 10 }) },
  // The lake on the map: rowing out.
  sjon: {
    frames: 120,
    setup: (game, s) => {
      s.items.push('eka');
      s.ow = { x: 33, y: 48 };
      s.loc = { area: 'overworld', x: 33, y: 48 };
      const ow = new OverworldScene(game);
      game.setScene(ow);
      return ow;
    },
    steer: (f) => ({ right: f % 60 < 44, up: f % 60 >= 44 }),
  },
  // The places of grandmother's rules – the places only, never what lives there.
  forsen: { frames: 110, setup: (game) => side(game, 'kvarnen_1', 3, 9), steer: (f) => ({ right: f > 20 && f < 150 }) },
  skogen: { frames: 110, setup: (game) => side(game, 'fabod_2', 3, 9), steer: (f) => ({ right: f > 10 }) },
  gruvan: { frames: 110, setup: (game) => side(game, 'gruvan_3', 3, 9), steer: (f) => ({ right: f > 10 }) },
  dansbanan: {
    frames: 110,
    setup: (game, s) => {
      s.flags.push('dansbanan_vaknat');
      return side(game, 'folkparken_3', 3, 9);
    },
    steer: (f) => ({ right: f > 10 && f < 120 }),
  },
  // The fast montage.
  grim: { frames: 40, warm: 60, ...guardian('krypta_4', 30) },
  eld: {
    frames: 40,
    setup: (game) => {
      const sc = side(game, 'gruvan_1', 15, 9, -1);
      sc.spell.eld = 9999;
      return sc;
    },
    steer: (f) => ({ sword: f % 12 === 2, left: f < 4 }),
  },
  hamn: {
    frames: 40,
    warm: 8,
    setup: (game, s) => {
      const sc = side(game, 'fabod_1', 6, 9);
      s.selectedSpell = 'hamn';
      castSpell(sc);
      return sc;
    },
    steer: (f) => ({ right: true, jump: f % 10 < 4, up: f % 20 < 10 }),
  },
  aska: {
    frames: 40,
    warm: 4,
    setup: (game, s) => {
      const sc = side(game, 'fyren_3', 27, 9, -1);
      s.selectedSpell = 'aska';
      return sc;
    },
    steer: (f) => ({ magic: f === 6 }),
  },
  lyse: {
    frames: 40,
    setup: (game) => {
      const sc = side(game, 'kvarnen_2', 15, 9);
      sc.spell.lyse = 9999;
      return sc;
    },
    steer: (f) => ({ right: f < 26, jump: f === 4 || f === 20 }),
  },
  klockaren: { frames: 40, warm: 40, setup: (game) => side(game, 'krypta_sakristia', 12, 9), steer: (f, sc) => {
    const e = sc.enemies.find((x) => !x.dead);
    const dx = e ? e.x - sc.player.x : 0;
    return { right: dx > 30, left: dx < 14, sword: f % 9 === 1, down: f % 30 > 15 };
  } },
  ratten: {
    frames: 50,
    warm: 10,
    setup: (game) => side(game, 'kvarnen_2', 4, 9),
    steer: (f) => ({ up: f === 8 }),
  },
  vev: {
    frames: 40,
    setup: (game, s) => {
      s.items.push('hissvev');
      return side(game, 'gruvan_2', 8, 5);
    },
    steer: () => ({}),
  },
  // The mountain: the low way in towards the drapes, and no further.
  berget: { frames: 150, speed: 1, setup: (game) => side(game, 'troll_4', 6, 9), steer: () => ({ right: true }) },
};

const hide = { hideHud: true, update: () => true, render: () => undefined };

/** Sets up a shot and records it: one PNG (data URL) per frame. */
export function record(id: string): string[] {
  const shot = SHOTS[id];
  const game = g();
  const s = fresh();
  game.state = s;
  game.overlays.length = 0;
  const sc = shot.setup(game, s);
  const canvas = document.querySelector('canvas') as HTMLCanvasElement;
  const kb = game.input.keyboard;
  const step = (keys: Keys): void => {
    kb.fill(false);
    for (const [k, on] of Object.entries(keys)) if (on) kb[ACT[k as keyof typeof ACT]] = true;
    game.input.poll();
    (game as unknown as { frame: number }).frame++;
    s.hp = 99;
    s.mp = 99;
    sc.update();
    // No dialogs, banners, toasts or the HUD in a trailer.
    game.overlays.length = 0;
    (game as unknown as { toasts: unknown[] }).toasts.length = 0;
    game.overlays.push(hide as never);
    if (sc instanceof SideScene) sc.nameT = 0;
  };
  for (let i = 0; i < (shot.warm ?? 0); i++) step(sc instanceof SideScene && shot.steer ? shot.steer(-1, sc, s) : {});
  const out: string[] = [];
  for (let f = 0; f < shot.frames; f++) {
    for (let k = 0; k < (shot.speed ?? 2); k++) step(sc instanceof SideScene && shot.steer ? shot.steer(f * 2 + k, sc, s) : shot.steer ? shot.steer(f * 2 + k, sc as never, s) : {});
    game.render();
    out.push(canvas.toDataURL('image/png'));
  }
  game.overlays.length = 0;
  return out;
}

/** One still of any room, for choosing shots: Dagny at (tx, ty) after a few steps. */
export function peek(area: string, tx: number, ty: number, steps = 30): string {
  SHOTS._peek = { frames: 1, warm: steps, setup: (game) => side(game, area, tx, ty) };
  const [f] = record('_peek');
  delete SHOTS._peek;
  return f;
}

(window as unknown as { trailer: unknown }).trailer = { record, peek, shots: Object.keys(SHOTS) };

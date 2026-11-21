/**
 * The card in the middle of the screen, for two moments: while the run is paused, and after a fall, when the screen has
 * gone black and the game waits for the player. Both have the same layout: a soft oval shade, the title in pale gold
 * between two key-fret rules, an optional line under it (how far the player got), the keys that carry on followed by the
 * move's name, and at the foot a small button linking to the source code (the GitHub mark and "Source code"). The words are centred, so a longer translation only widens
 * them; the card's area leaves room for that.
 */
import { DESIGN_H, DESIGN_W, GOLD, JADE } from "../../constants";
import type { Box, Ctx, HudTexts } from "../types";
import { hair, scaleOf, setFont, text } from "./draw";
import { tapIcon } from "./gestures";
import { paintCap } from "./hints";

/** The card's centre, in design pixels. */
const CX = DESIGN_W / 2;
const CY = DESIGN_H / 2;
/** The rows, from the centre: the title's baseline, the line under it, the keys, and the link. */
const TITLE_Y = CY - 12;
const INFO_Y = CY + 18;
const KEYS_Y = CY + 50;
const LINK_Y = CY + 100;
/** The card after enough falls has two buttons, one under the other, in place of the keys' row: the link is that much lower. */
const START_Y = KEYS_Y + 38;
const LOW = 52;

/** The size of the card's smallest lettering (the link and the move's name), in design pixels. */
export const CARD_SMALLEST_TEXT = 12;

/** The area the card's layer covers. */
export const CARD_BOX: Box = [CX - 420, CY - 130, CX + 420, CY + 190];
/** The area a click on the link counts in: a little larger than the words. */
export const LINK_HIT: Box = [CX - 115, LINK_Y - 24, CX + 115, LINK_Y + 12];
/** The same with the second choice showing (the link is lower), and the area a click on that choice counts in. */
export const LINK_HIT_LOW: Box = [
  LINK_HIT[0],
  LINK_HIT[1] + LOW,
  LINK_HIT[2],
  LINK_HIT[3] + LOW,
];
export const CONTINUE_HIT: Box = [CX - 170, KEYS_Y - 19, CX + 170, KEYS_Y + 19];
export const START_HIT: Box = [CX - 170, START_Y - 19, CX + 170, START_Y + 19];

/** The widths of the key caps the card can show. */
const CAP_WIDTH: Record<string, number> = { ESC: 34, ENTER: 50 };

/** What a card shows. */
interface Card {
  title: string;
  /** A line under the title, or nothing. */
  info?: string;
  /** The caps of the keys that carry on, and the move's name. */
  keys: string[];
  action: string;
}

/** A rule from `x0` to `x1` at `y`, with a small key-fret curl at its outer end (`dir` -1 for the left one). */
function rule(ctx: Ctx, x0: number, x1: number, y: number, dir: 1 | -1) {
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.lineTo(x1, y - 5);
  ctx.lineTo(x1 - dir * 4, y - 5);
  ctx.lineTo(x1 - dir * 4, y - 2);
  hair(ctx, `rgba(${GOLD},0.75)`, 1.1);
}

/** The GitHub mark (Octicons "mark-github", MIT license), on a 16 x 16 grid. */
const GITHUB_MARK =
  "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z";
const MARK = new Path2D(GITHUB_MARK);

/**
 * The link: a small button like the key caps (dark, a fine gold ring), the GitHub mark in jade and "Source code" beside
 * it. `lit` is the same button glowing jade, for while the pointer is over it (a layer of its own, shown then).
 */
export function paintLink(ctx: Ctx, label: string, lit = false, low = false) {
  const linkY = LINK_Y + (low ? LOW : 0);
  const word = label.toUpperCase();
  const style = { size: CARD_SMALLEST_TEXT, weight: 500, spacing: 2.2 };
  ctx.save();
  setFont(ctx, style);
  const textW = ctx.measureText(word).width - style.spacing;
  ctx.restore();
  const icon = 17;
  const w = 16 + icon + 10 + textW + 18;
  const h = 32;
  const x0 = CX - w / 2;
  const y0 = linkY - h / 2 - 4;
  const k = scaleOf(ctx);
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 5);
  if (lit) {
    ctx.shadowColor = `rgba(${JADE},0.95)`;
    ctx.shadowBlur = 9 * k;
    ctx.fillStyle = `rgba(${JADE},0.32)`;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    hair(ctx, "rgba(220,255,240,1)", 1.4);
  } else {
    ctx.fillStyle = "rgba(10,10,18,0.5)";
    ctx.fill();
    hair(ctx, `rgba(${GOLD},0.82)`, 1.1);
  }
  // The mark: drawn from its own 16-unit grid, scaled to the icon's size.
  ctx.save();
  ctx.translate(x0 + 16, linkY - 4 - icon / 2);
  ctx.scale(icon / 16, icon / 16);
  ctx.fillStyle = lit ? "rgb(230,255,244)" : `rgb(${JADE})`;
  ctx.fill(MARK);
  ctx.restore();
  text(ctx, word, x0 + 16 + icon + 10, linkY + 0.3, {
    ...style,
    color: "rgba(255,255,255,0.92)",
  });
}

/**
 * The two buttons of the card after enough falls, one under the other: "Continue from here" (the main one, in jade; Enter) and
 * "From the start" (R). On a screen with a keyboard each carries its key's cap; on a touch screen they are only buttons.
 */
function paintChoices(ctx: Ctx, tx: HudTexts, touch: boolean) {
  const style = { size: CARD_SMALLEST_TEXT, weight: 500, spacing: 2 };
  const choices = [
    { label: tx.carryOn, key: "ENTER", y: KEYS_Y, main: true },
    { label: tx.fromStart, key: "R", y: START_Y, main: false },
  ];
  // Each one's cap and words are centred in it; both buttons are as wide as the longer.
  ctx.save();
  setFont(ctx, style);
  const sizes = choices.map((c) => {
    const word = ctx.measureText(c.label.toUpperCase()).width - style.spacing;
    const cap = touch ? 0 : (CAP_WIDTH[c.key] ?? 34) + 10;
    return { word, cap };
  });
  ctx.restore();
  const w = 40 + Math.max(...sizes.map((z) => z.cap + z.word));
  const h = 28;
  const x0 = CX - w / 2;
  choices.forEach((c, i) => {
    const { word, cap } = sizes[i];
    ctx.beginPath();
    ctx.roundRect(x0, c.y - h / 2, w, h, 5);
    ctx.fillStyle = c.main ? `rgba(${JADE},0.14)` : "rgba(10,10,18,0.5)";
    ctx.fill();
    hair(ctx, c.main ? `rgba(${JADE},0.85)` : `rgba(${GOLD},0.6)`, 1.2);
    const x = CX - (cap + word) / 2;
    if (!touch) {
      const capW = CAP_WIDTH[c.key] ?? 34;
      paintCap(ctx, c.key, x + capW / 2, c.y, capW);
    }
    text(ctx, c.label.toUpperCase(), x + cap, c.y + 4.3, {
      ...style,
      color: c.main ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.8)",
    });
  });
}

/**
 * Paints a card; on a touch screen (`touch`) it shows a tap where the keys would be. With `second` (the card after enough
 * falls) the keys' row is replaced by two buttons (see paintChoices) and the link is moved down.
 */
function paintCard(
  ctx: Ctx,
  tx: HudTexts,
  card: Card,
  touch: boolean,
  second = false,
) {
  // The shade: a wide, soft oval, darkest in the middle.
  ctx.save();
  ctx.translate(CX, CY + 22);
  ctx.scale(400, 125);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(6,6,12,0.5)");
  g.addColorStop(0.55, "rgba(6,6,12,0.3)");
  g.addColorStop(1, "rgba(6,6,12,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // The title, and a rule either side of it.
  const width = text(ctx, card.title.toUpperCase(), CX, TITLE_Y, {
    size: 34,
    weight: 600,
    align: "center",
    spacing: 6,
    color: `rgb(${GOLD})`,
  });
  const gap = 22;
  rule(ctx, CX - width / 2 - gap, CX - width / 2 - gap - 70, TITLE_Y - 11, -1);
  rule(ctx, CX + width / 2 + gap, CX + width / 2 + gap + 70, TITLE_Y - 11, 1);

  if (card.info) {
    text(ctx, card.info.toUpperCase(), CX, INFO_Y, {
      size: 13,
      weight: 500,
      align: "center",
      spacing: 2.4,
      color: "rgba(255,255,255,0.78)",
    });
  }

  if (second) paintChoices(ctx, tx, touch);
  else paintMove(ctx, card, touch);

  // A fine line sets the link apart from the card's own move.
  const lineY = LINK_Y - 36 + (second ? LOW : 0);
  ctx.beginPath();
  ctx.moveTo(CX - 70, lineY);
  ctx.lineTo(CX + 70, lineY);
  hair(ctx, `rgba(${GOLD},0.22)`, 1);
  paintLink(ctx, tx.link, false, second);
}

/** The keys that carry on and the move's name, centred as one row (on a touch screen, a tap in place of the keys). */
function paintMove(ctx: Ctx, card: Card, touch: boolean) {
  const name = { size: CARD_SMALLEST_TEXT, weight: 500, spacing: 1.6 };
  const action = card.action.toUpperCase();
  ctx.save();
  setFont(ctx, name);
  const nameW = ctx.measureText(action).width - name.spacing;
  ctx.restore();
  let x: number;
  if (touch) {
    const icon = 20;
    x = CX - (icon + 12 + nameW) / 2;
    tapIcon(ctx, x + icon / 2, KEYS_Y);
    x += icon + 12;
  } else {
    const gapCaps = 6;
    const caps = card.keys.map((k) => CAP_WIDTH[k] ?? 40);
    const capsW = caps.reduce((a, b) => a + b, 0) + gapCaps * (caps.length - 1);
    x = CX - (capsW + 14 + nameW) / 2;
    card.keys.forEach((k, i) => {
      paintCap(ctx, k, x + caps[i] / 2, KEYS_Y, caps[i]);
      x += caps[i] + gapCaps;
    });
    x += 14 - gapCaps;
  }
  text(ctx, action, x, KEYS_Y + 4.3, {
    ...name,
    color: "rgba(255,255,255,0.92)",
  });
}

/**
 * The pause card: "Paused", Esc or Enter to carry on. Before the run has begun (`first`) it says "Ready" and "Start"
 * instead, so a touch screen waiting for its first tap does not look as if it had been paused.
 */
export function paintPause(
  ctx: Ctx,
  tx: HudTexts,
  touch = false,
  first = false,
) {
  paintCard(
    ctx,
    tx,
    {
      title: first ? tx.ready : tx.paused,
      keys: ["ESC", "ENTER"],
      action: first ? tx.start : tx.resume,
    },
    touch,
  );
}

/** The card after a fall: "You fell" ("Knocked out" after a ring), how far the player got (0 to 100), Enter to try again. */
export function paintFell(
  ctx: Ctx,
  tx: HudTexts,
  reached: number,
  touch = false,
  knocked = false,
  ended = false,
  second = false,
) {
  paintCard(
    ctx,
    tx,
    ended
      ? {
          title: tx.thanks,
          info: tx.endInfo,
          keys: ["ENTER"],
          action: tx.again,
        }
      : {
          title: knocked ? tx.knocked : tx.fell,
          info: tx.reached.replace("{n}", String(reached)),
          keys: ["ENTER"],
          action: second ? tx.carryOn : tx.retry,
        },
    touch,
    second && !ended,
  );
}

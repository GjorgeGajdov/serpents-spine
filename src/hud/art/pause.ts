/**
 * The pause card, in the middle of the screen while the run is paused: a soft oval shade, the title in pale gold
 * between two key-fret rules, and under it the keys that carry on (Esc, Enter) followed by the move's name. The
 * words are centred, so a longer translation only widens them; the card's area leaves room for that.
 */
import { DESIGN_H, DESIGN_W, GOLD } from "../../constants";
import type { Box, Ctx, HudTexts } from "../types";
import { hair, setFont, text } from "./draw";
import { tapIcon } from "./gestures";
import { paintCap } from "./hints";

/** The card's centre, in design pixels. */
const CX = DESIGN_W / 2;
const CY = DESIGN_H / 2;
/** The title's baseline and the keys' row, from the centre. */
const TITLE_Y = CY - 4;
const KEYS_Y = CY + 34;

/** The area the card's layer covers. */
export const PAUSE_BOX: Box = [CX - 420, CY - 120, CX + 420, CY + 110];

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

/** The pause card; on a touch screen (`touch`) it shows a tap where the keys would be. */
export function paintPause(ctx: Ctx, tx: HudTexts, touch = false) {
  // The shade: a wide, soft oval, darkest in the middle.
  ctx.save();
  ctx.translate(CX, CY + 10);
  ctx.scale(400, 105);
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
  const title = tx.paused.toUpperCase();
  const width = text(ctx, title, CX, TITLE_Y, {
    size: 34,
    weight: 600,
    align: "center",
    spacing: 6,
    color: `rgb(${GOLD})`,
  });
  const gap = 22;
  rule(ctx, CX - width / 2 - gap, CX - width / 2 - gap - 70, TITLE_Y - 11, -1);
  rule(ctx, CX + width / 2 + gap, CX + width / 2 + gap + 70, TITLE_Y - 11, 1);

  // The keys and the move's name, centred as one row.
  const resume = tx.resume.toUpperCase();
  const name = { size: 12, weight: 500, spacing: 1.6 };
  ctx.save();
  setFont(ctx, name);
  const nameW = ctx.measureText(resume).width - name.spacing;
  ctx.restore();
  let x: number;
  if (touch) {
    const icon = 20;
    x = CX - (icon + 12 + nameW) / 2;
    tapIcon(ctx, x + icon / 2, KEYS_Y);
    x += icon + 12;
  } else {
    const esc = 34;
    const enter = 50;
    x = CX - (esc + 6 + enter + 14 + nameW) / 2;
    paintCap(ctx, "ESC", x + esc / 2, KEYS_Y, esc);
    x += esc + 6;
    paintCap(ctx, "ENTER", x + enter / 2, KEYS_Y, enter);
    x += enter + 14;
  }
  text(ctx, resume, x, KEYS_Y + 4.3, {
    ...name,
    color: "rgba(255,255,255,0.92)",
  });
}

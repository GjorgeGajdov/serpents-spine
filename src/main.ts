// The fonts and the page's styles are loaded by index.html's own script, which then loads this one once the loading
// screen's opening is over (BOOT_START_MS).
import { bootStage } from "./boot";
import { Game } from "./game/Game";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

// The code is in (this runs once it has downloaded and been read): the first step of the bar.
bootStage("code", 1);
new Game(root);

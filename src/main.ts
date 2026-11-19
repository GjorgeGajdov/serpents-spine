import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "./index.css";
import { bootStage } from "./boot";
import { Game } from "./game/Game";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

// The code is in (this runs once it has downloaded and been read): the first step of the bar.
bootStage("code", 1);
new Game(root);

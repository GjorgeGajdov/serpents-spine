import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "./index.css";
import { bootProgress } from "./boot";
import { Game } from "./game/Game";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

bootProgress(0.3);
new Game(root);

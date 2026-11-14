import { useEffect, useRef } from "react";
import { Game } from "./game/Game";

export default function App() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const game = new Game(el);
    return () => game.dispose();
  }, []);

  return <div ref={host} style={{ width: "100%", height: "100%" }} />;
}

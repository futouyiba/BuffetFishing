import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { FightLab } from "./fight-lab/FightLab";
import { GameMode } from "./game-mode/GameMode";
import "./styles.css";

function Root() {
  const [hash, setHash] = React.useState(window.location.hash);

  React.useEffect(() => {
    const handleHashChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  if (hash === "#fight-lab") return <FightLab />;
  if (hash === "#simulator") return <App />;
  return <GameMode />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<Root />);

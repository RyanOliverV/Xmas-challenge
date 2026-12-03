import { useState } from "react";
import Slingshot from "./Slingshot";
import StartScreen from "./StartScreen";
import "./App.css";

function App() {
  const [started, setStarted] = useState(false);

  if (!started) {
    // Level select isn't built yet, so both buttons begin the game
    return <StartScreen onPlay={() => setStarted(true)} onChooseLevel={() => setStarted(true)} />;
  }

  return <Slingshot />;
}

export default App;

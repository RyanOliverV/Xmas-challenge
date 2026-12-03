import { useState } from "react";
import Slingshot from "./Slingshot";
import StartScreen from "./StartScreen";
import "./App.css";

function App() {
  const [startLevel, setStartLevel] = useState(null);

  if (startLevel === null) {
    return <StartScreen onPlay={setStartLevel} />;
  }

  return <Slingshot startLevel={startLevel} />;
}

export default App;

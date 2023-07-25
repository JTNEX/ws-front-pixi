import Game from "./game";

import Login from "./login";
import Room from "./room";
import { Routes, Route } from "react-router-dom";
import Headers from "./header";
function App() {
  return (
    <div>

      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/room" element={<Room />} />
        <Route path="/game/:roomId" element={<Game />} />
      </Routes>
    </div>
  );
}

export default App;
import { Route, Routes, useParams } from 'react-router-dom';
import { GamePage } from './pages/GamePage';
import { LoginPage } from './pages/LoginPage';
import { RoomPage } from './pages/RoomPage';

/** 部屋が変わったら GamePage ごと作り直し、前の部屋の状態を持ち越さない */
function KeyedGamePage() {
  const { roomId } = useParams();
  return <GamePage key={roomId} />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/room" element={<RoomPage />} />
      <Route path="/game/:roomId" element={<KeyedGamePage />} />
    </Routes>
  );
}

import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import { useState } from 'react';
import { SEATS } from '../../core/board';
import type { RoomSummary, SeatChoice } from '../../core/ports';

interface Props {
  rooms: readonly RoomSummary[];
  /** 表示だけを担当し、入室処理そのものは呼び出し側に任せる */
  onEnter: (roomId: string, seat: SeatChoice) => Promise<void> | void;
}

export function RoomTable({ rooms, onEnter }: Props) {
  const [pending, setPending] = useState<string | null>(null);

  const enter = async (roomId: string, seat: SeatChoice) => {
    setPending(roomId);
    try {
      await onEnter(roomId, seat);
    } finally {
      setPending(null);
    }
  };

  const joinButton = (roomId: string, seat: SeatChoice, label: string) => (
    <Button variant="contained" disabled={pending !== null} onClick={() => void enter(roomId, seat)}>
      {label}
    </Button>
  );

  return (
    <Paper sx={{ width: '100%', overflow: 'hidden' }}>
      <TableContainer sx={{ maxHeight: 800 }}>
        <Table stickyHeader aria-label="部屋一覧">
          <TableHead>
            <TableRow>
              <TableCell>RoomID</TableCell>
              <TableCell>Player0</TableCell>
              <TableCell>Player1</TableCell>
              <TableCell align="right">Observers</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rooms.map((room) => (
              <TableRow hover key={room.roomId}>
                <TableCell>{room.roomId}</TableCell>
                {SEATS.map((seat) => (
                  <TableCell key={seat}>{room.players[seat] ?? joinButton(room.roomId, seat, '参加する')}</TableCell>
                ))}
                <TableCell align="right">
                  {room.observers} {joinButton(room.roomId, 'observer', '観戦する')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

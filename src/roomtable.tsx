import * as React from 'react';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import { Button, useRadioGroup } from '@mui/material';
import { Link } from 'react-router-dom';
import { idText } from 'typescript';
import axios from 'axios';
interface Column {
    id: 'roomId' | 'player0' | 'player1' | 'observers';
    label: string;
    minWidth?: number;
    align?: 'right';
    format?: (value: number) => string;
}
const baseURL = "https://api.ws-simu.top";
const columns: readonly Column[] = [
    { id: "roomId", label: "RoomID", minWidth: 170 },
    { id: 'player0', label: 'Player0', minWidth: 170 },
    { id: 'player1', label: 'Player1', minWidth: 170 },
    {
        id: 'observers',
        label: 'Observers',
        minWidth: 170,
        align: 'right',
    },

];

interface Data {
    roomId: string;
    player0: string;
    player1: string;
    observers: number;
    id: string;
}//これをRowsといれかえる


const rows = [
    { roomId: 0, player0: 'Canada', player: 'CA', observers: 37602103, },
    { roomId: 1, player0: 'India', player2: 'IN', observers: 1324171354 },
    { roomId: 2, player0: 'China', player2: 'CN', observers: 1403500365 },
    { roomId: 3, player0: 'Italy', player2: null, observers: 60483973 },
    { roomId: 4, player0: 'United States', player2: 'US', observers: 327167434 },

];
interface Props {
    rooms: Data[];
}

export default function RoomTable(Props: any) {
    const { rooms } = Props;
    const { user } = Props;
    console.log(rooms);
    const [page, setPage] = React.useState(0);
    const [rowsPerPage, setRowsPerPage] = React.useState(10);
    console.log("test");
    const handleChangePage = (event: unknown, newPage: number) => {
        setPage(newPage);
    };

    const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
        setRowsPerPage(+event.target.value);
        setPage(0);
    };

    return (
        <Paper sx={{ width: '100%', overflow: 'hidden' }}>
            <TableContainer sx={{ maxHeight: 800 }}>
                <Table stickyHeader aria-label="sticky table">
                    <TableHead>
                        <TableRow>
                            {columns.map((column) => (
                                <TableCell
                                    key={column.id}
                                    align={column.align}
                                    style={{ minWidth: column.minWidth }}
                                >
                                    {column.label}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rooms
                            .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                            .map((row: Data, index: number) => {
                                { row.roomId = index.toString() }
                                return (
                                    <TableRow hover role="checkbox" tabIndex={-1} key={row.player1}>

                                        {columns.map((column, index) => {

                                            const value = row[column.id];

                                            return (
                                                <TableCell key={column.id} align={column.align}>
                                                    {(value || value === 0 || column.id === "roomId") && (column.id !== "observers") ? value :
                                                        <Link to={value || column.id === "observers" ? `/game/${row.id}` : `/game/${row.id}`}> <Button style={{ color: 'white', backgroundColor: 'blue' }} onClick={() =>
                                                            axios.post(baseURL + `/rooms/enter/${row.id}`, {
                                                                withCredentials: true
                                                                , playerId: user.id, playerName: user.userName,
                                                                playerNumber: column.id === "observers" ? -1 : (column.id === "player0" ? 0 : 1)
                                                            }).then((response) => {
                                                                console.log(response.data);
                                                            })} >参加する</Button ></Link>}
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                );
                            })}
                    </TableBody>
                </Table>
            </TableContainer>

        </Paper >
    );
}
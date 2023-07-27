import './App.css';
import axios from "axios";
import React from 'react';
import RoomTable from './roomtable';
import Headers from './header';
const baseURL = "https://api.ws-simu.top";
function Room() {

    const [user, setUser] = React.useState(Object);
    const [rooms, setRooms] = React.useState([Object]);

    React.useEffect(() => {
        axios.get(baseURL + "/user/me", { withCredentials: true }).then((response) => {
            setUser(response.data);
        });
        axios.get(baseURL + "/rooms/list", { withCredentials: true }).then((response) => {
            setRooms(response.data);
            console.log(response.data);
        });
        console.log("test");

    }, []);

    if (!user) return null;//ユーザー情報がない場合は何も表示しない

    return (
        <div>
            <Headers userId={user.userId} userName={user.userName}></Headers>
            <RoomTable rooms={rooms} user={user}></RoomTable>
        </div>

    );
}

export default Room;
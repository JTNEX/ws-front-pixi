import './App.css';
import axios from "axios";
import React from 'react';
import RoomTable from './roomtable';
import Headers from './header';
const baseURL = "https://api.ws-simu.top/user/me";
function Room() {

    const [post, setPost] = React.useState(Object);

    React.useEffect(() => {
        axios.get(baseURL, { withCredentials: true }).then((response) => {
            setPost(response.data);
        });
    }, []);

    if (!post) return null;

    return (
        <div>
            <Headers userId={post.userId} userName={post.userName}></Headers>
            <h1>{post.userId}</h1>
            <p>{post.userName}</p>
            <RoomTable></RoomTable>
        </div>

    );
}

export default Room;
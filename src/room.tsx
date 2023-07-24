import './App.css';
import axios from "axios";
import React from 'react';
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
            <h1>{post.userId}</h1>
            <p>{post.userName}</p>
        </div>
    );
}

export default Room;
import { useEffect, useRef } from "react";
import io from "socket.io-client";
import { useSelector } from "react-redux";

export const useSocket = () => {
    const socketRef = useRef(null);
    const { user } = useSelector((state) => state.auth);

    useEffect(() => {
        if (user) {
            socketRef.current = io("http://localhost:3000", {
                withCredentials: true,
                auth: { token: user.token }
            })
            socketRef.current.emit('join', user._id)
        }
        return () => {
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
        };
    }, [user]);

    return socketRef.current

}
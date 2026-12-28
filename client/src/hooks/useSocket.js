import { useEffect, useState } from "react";
import io from "socket.io-client";
import { useSelector } from "react-redux";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3000";

export const useSocket = () => {
  const [socket, setSocket] = useState(null);
  const { user, accessToken } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    const instance = io(SOCKET_URL, {
      withCredentials: true,
      auth: { token: accessToken || undefined },
    });

    instance.on("connect", () => {
      instance.emit("join", user.id || user._id);
      setSocket(instance);
    });

    return () => {
      instance.disconnect();
      setSocket(null);
    };
  }, [user, accessToken]);

  return user ? socket : null;
};

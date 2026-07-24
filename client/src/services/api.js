import axios from "axios";
import { store } from "../store/store";
import { setCredentials } from "../store/authSlice";

const api = axios.create({
  baseURL: "http://localhost:3000/api",
});
api.interceptors.request.use((config) => {
  const token = store.getState().auth.accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response, //success -> just return reponse
  async (error) => {
    if (error.response?.status == 401) {
      //refreshtoken logic
      const refreshToken = localStorage.getItem("refreshToken");
      const { data } = await axios.post(
        "http://localhost:3000/api/auth/refresh",
        {
          refreshToken,
        },
      );
      store.dispatch(
        setCredentials({
          user: store.getState().auth.user,
          accessToken: data.accessToken,
        }),
      );
      error.config.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(error.config);
    }
    return Promise.reject(error);
  },
);
export default api;
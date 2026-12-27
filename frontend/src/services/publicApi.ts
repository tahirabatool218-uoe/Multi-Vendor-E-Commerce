import axios from "axios";
import { API_BASE_URL } from "../config";

// For public catalog reads only. It never sends the login token, so the
// responses are identical for everyone and safe for HTTP caches to store.
const publicApi = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

export default publicApi;

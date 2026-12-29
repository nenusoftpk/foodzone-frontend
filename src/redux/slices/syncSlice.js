import { createSlice } from "@reduxjs/toolkit";
// Frontend-only: there is no server, so we only track network state and offline-readiness. Never "Synced to server".
const slice = createSlice({ name: "sync", initialState: { online: true, offline: { state: "idle", message: "" }, pending: 0 }, reducers: {
  setOnline: (s, a) => { s.online = a.payload; }, setOffline: (s, a) => { s.offline = a.payload; }, setPending: (s, a) => { s.pending = a.payload; } } });
export const { setOnline, setOffline, setPending } = slice.actions; export default slice.reducer;

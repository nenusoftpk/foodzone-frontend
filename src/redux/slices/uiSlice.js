import { createSlice } from "@reduxjs/toolkit";
const slice = createSlice({ name: "ui", initialState: { collapsed: false, mobileOpen: false }, reducers: {
  toggleCollapsed: (s) => { s.collapsed = !s.collapsed; }, setMobileOpen: (s, a) => { s.mobileOpen = a.payload; } } });
export const { toggleCollapsed, setMobileOpen } = slice.actions; export default slice.reducer;

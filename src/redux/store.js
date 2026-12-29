import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "./api/baseApi";
import "./api/dataApi";
import "./api/authApi";
import "./api/subscriptionApi";
import "./api/superAdminApi";
import "./api/restaurantApi";
import auth from "./slices/authSlice"; import ui from "./slices/uiSlice"; import pos from "./slices/posSlice"; import sync from "./slices/syncSlice";
export const makeStore = () => configureStore({ reducer: { [baseApi.reducerPath]: baseApi.reducer, auth, ui, pos, sync }, middleware: (g) => g().concat(baseApi.middleware) });

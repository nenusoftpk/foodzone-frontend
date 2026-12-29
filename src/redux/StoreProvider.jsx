"use client";
import { useRef } from "react";
import { Provider } from "react-redux";
import { makeStore } from "./store";
import { loadCart } from "./slices/posSlice";
const CART_KEY = "rpos_cart";
export default function StoreProvider({ children }) {
  const ref = useRef(null);
  if (!ref.current) {
    const store = makeStore(); ref.current = store;
    if (typeof window !== "undefined") {
      try { const c = JSON.parse(sessionStorage.getItem(CART_KEY) || "null"); if (c) store.dispatch(loadCart(c)); } catch {}
      let t; store.subscribe(() => { clearTimeout(t); t = setTimeout(() => { try { sessionStorage.setItem(CART_KEY, JSON.stringify(store.getState().pos)); } catch {} }, 200); });
    }
  }
  return <Provider store={ref.current}>{children}</Provider>;
}

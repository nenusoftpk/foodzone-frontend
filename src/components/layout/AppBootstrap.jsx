"use client";

import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { dataApi } from "@/redux/api/dataApi";
import { setUser, clearUser } from "@/redux/slices/authSlice";
import { setOffline, setPending } from "@/redux/slices/syncSlice";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { requestPersistentStorage } from "@/offline/db";
import {
  registerServiceWorker,
  prepareOfflineAssets,
} from "@/offline/serviceWorker";
import { syncEngine } from "@/offline/syncEngine";
import { countPending } from "@/offline/outbox";
import { ALL_NAV } from "@/constants/navigation";
import { ENV } from "@/config/env";
import { baseApi } from "@/redux/api/baseApi";

function buildUserFromSession(rawUser, tokenFallback) {
  const businessId = String(
    rawUser.businessId ||
    rawUser.business?._id ||
    rawUser.business ||
    ""
  );

  return {
    ...rawUser,
    id: String(rawUser.id || rawUser._id || ""),
    _id: String(rawUser._id || rawUser.id || ""),
    businessId,
    business: businessId,
    permissions: rawUser.permissions ?? [],
    token: tokenFallback || rawUser.token || null,
    subscription: rawUser.subscription,
    role: rawUser.role || "admin",
    name: rawUser.name,
    email: rawUser.email,
  };
}

export default function AppBootstrap({ children }) {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);

  // Network + automatic push/pull on reconnect
  useNetworkStatus();

  // ────────────────────────────────────────────────
  // Restore session on app start
  // ────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      let cached = null;
      try {
        cached = JSON.parse(localStorage.getItem("pos_session") || "null");
      } catch {
        /* ignore */
      }

      if (cached?.user) {
        const restored = buildUserFromSession(
          cached.user,
          cached.token || cached.user?.token
        );
        dispatch(setUser(restored));

        // Optional: refresh profile when online
        if (navigator.onLine && restored.token) {
          try {
            const r = await dispatch(
              dataApi.endpoints.runOp.initiate({
                op: "restoreSession",
                payload: {},
              })
            ).unwrap();

            const data = r?.data ?? r;
            const raw = data?.user;
            if (raw) {
              const fresh = buildUserFromSession(raw, data.token ?? raw.token ?? restored.token);
              // keep businessId if server omits it
              if (!fresh.businessId) fresh.businessId = restored.businessId;
              if (!fresh.business) fresh.business = restored.businessId;

              dispatch(setUser(fresh));
              try {
                localStorage.setItem(
                  "pos_session",
                  JSON.stringify({
                    user: fresh,
                    token: fresh.token,
                    at: Date.now(),
                  })
                );
              } catch {
                /* ignore */
              }

              if (fresh.role === "super_admin") return;

              // One sync after successful online restore
              const result = await syncEngine.sync({
                user: fresh,
                businessId: fresh.businessId,
              });
              if (result?.ok) {
                dispatch(
                  baseApi.util.invalidateTags([
                    "tables",
                    "floors",
                    "orders",
                    "Dashboard",
                    "Settings",
                  ])
                );
              }
              try {
                dispatch(setPending(await countPending(fresh.businessId)));
              } catch {
                /* ignore */
              }
            }
          } catch (err) {
            console.warn(
              "[AppBootstrap] Online restore failed, keeping cached session",
              err
            );
          }
        } else if (restored.businessId) {
          try {
            dispatch(setPending(await countPending(restored.businessId)));
          } catch {
            /* ignore */
          }
        }
      } else {
        dispatch(clearUser());
      }

      requestPersistentStorage();
    })();
  }, [dispatch]);

  // ────────────────────────────────────────────────
  // Offline assets preparation (once per user)
  // ────────────────────────────────────────────────
  useEffect(() => {
    if (!user || !ENV.enableOffline || user.role === "super_admin") return;

    dispatch(
      dataApi.endpoints.runOp.initiate({
        op: "refreshNotifications",
        payload: {},
      })
    );

    (async () => {
      dispatch(
        setOffline({ state: "preparing", message: "Preparing Local Database" })
      );
      const sw = await registerServiceWorker();
      if (!sw.ok) {
        return dispatch(
          setOffline({ state: "idle", message: sw.reason || "SW skipped" })
        );
      }

      try {
        dispatch(
          setOffline({
            state: "preparing",
            message: "Caching Required Assets",
          })
        );
        await prepareOfflineAssets([
          "/login",
          ...ALL_NAV.map((n) => n.href),
        ]);
        dispatch(setOffline({ state: "ready", message: "Offline Ready" }));
      } catch (e) {
        dispatch(
          setOffline({
            state: "failed",
            message: "Offline Preparation Failed: " + e.message,
          })
        );
      }
    })();
  }, [user?.id, dispatch]);

  return children;
}


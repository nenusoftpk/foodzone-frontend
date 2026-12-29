"use client";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { useRunOpMutation } from "@/redux/api/dataApi";
import { setUser } from "@/redux/slices/authSlice";
import { errMsg } from "@/utils/apiError";
import { syncEngine } from "@/offline/syncEngine";   // ← ADD THIS

function normalizeUser(data) {
  const user = data?.user;
  if (!user) return null;

  const businessId = String(
    user.businessId ||
    user.business?._id ||
    user.business ||
    data.business?._id ||
    data.business ||
    ""
  );

  return {
    ...user,
    id: String(user.id || user._id),
    _id: String(user._id || user.id || ""),
    businessId,
    business: businessId,
    permissions: data.permissions ?? user.permissions ?? [],
    token: data.token ?? user.token,
    subscription: data.subscription,
    businessDoc: data.business,
    role: user.role || "admin",
    name: user.name,
    email: user.email,
  };
}

export function useAuthActions() {
  const [run, { isLoading }] = useRunOpMutation();
  const dispatch = useDispatch();
  const router = useRouter();

  const go = async (op, payload, successMsg) => {
    try {
      const r = await run({ op, payload }).unwrap();
      const data = r?.data ?? r;
      const user = normalizeUser(data);

      const isSuper = user?.role === "super_admin";
      if (!user || (!isSuper && !user.businessId)) {
        throw new Error("Login ok but businessId missing — check API response");
      }

      dispatch(setUser(user));

      // Save session
      try {
        localStorage.setItem(
          "pos_session",
          JSON.stringify({
            user,
            token: user.token || data.token || null,
            at: Date.now(),
          })
        );
      } catch (_) { }

      // ──────────────────────────────────────
      // SYNC: Pull real data from MongoDB → IndexedDB
      // ──────────────────────────────────────
      if (!isSuper && navigator.onLine && user.token) {
        syncEngine.sync({ user }).then((result) => {
          console.log("Post-login sync:", result);
        }).catch((err) => {
          console.error("Sync error after login:", err);
        });
      }

      toast.success(successMsg || data.message || "OK");
      router.replace(isSuper ? "/superadmin/users" : "/dashboard");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return {
    isLoading,
    login: (v) =>
      go("login", { email: v.email, password: v.password }, "Welcome back!"),
    signup: (v) =>
      go(
        "signup",
        {
          restaurantName: v.restaurantName,
          ownerName: v.ownerName,
          mobile: v.mobile,
          email: v.email,
          address: v.address,
          password: v.password,
          confirmPassword: v.confirm,
          terms: !!v.terms,
        },
        "Account created — your free trial has started"
      ),
    demoLogin: () => go("demoLogin", {}, "Demo restaurant ready"),
  };
}
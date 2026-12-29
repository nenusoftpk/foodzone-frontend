import { baseApi } from "./baseApi";

/**
 * Auth API – exact match with backend:
 * Routes   → authRoutes.js
 * Controller → authController.js
 * Model    → User.js
 *
 * Contract: every endpoint sends { op, payload } so requestAdapter
 * can route to local handlers (offline) or real HTTP (remote).
 */
export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ─────────────────────────────────────────────
    // Public routes (no token)
    // ─────────────────────────────────────────────

    // POST /api/auth/signup
    // Body: { restaurantName, ownerName, mobile, email, address, password }
    signup: builder.mutation({
      query: (body) => ({
        op: "auth.signup",
        payload: body,
      }),
    }),

    // POST /api/auth/login
    // Body: { email, password }
    login: builder.mutation({
      query: (body) => ({
        op: "auth.login",
        payload: body,
      }),
    }),

    // POST /api/auth/logout
    logout: builder.mutation({
      query: () => ({
        op: "auth.logout",
        payload: {},
      }),
      invalidatesTags: ["Auth"],
    }),

    // POST /api/auth/forgot-password
    // Body: { email }
    forgotPassword: builder.mutation({
      query: (body) => ({
        op: "auth.forgotPassword",
        payload: body,
      }),
    }),

    // POST /api/auth/reset-password/:token
    // Body: { password, confirmPassword }
    resetPassword: builder.mutation({
      query: ({ token, ...body }) => ({
        op: "auth.resetPassword",
        payload: { token, ...body },
      }),
    }),

    // ─────────────────────────────────────────────
    // Protected routes (require token)
    // ─────────────────────────────────────────────

    // GET /api/auth/me
    // Returns: { user, permissions, business, subscription }
    getMe: builder.query({
      query: () => ({
        op: "auth.me",
        payload: {},
      }),
      providesTags: ["Auth"],
    }),

    // PATCH /api/auth/profile
    // Multipart: name, mobile, avatar (file), removeImage (boolean)
    // Can accept FormData or plain object
    updateProfile: builder.mutation({
      query: (data) => ({
        op: "auth.updateProfile",
        payload: data,
      }),
      invalidatesTags: ["Auth"],
    }),

    // PATCH /api/auth/change-password
    // Body: { currentPassword, newPassword }
    changePassword: builder.mutation({
      query: (body) => ({
        op: "auth.changePassword",
        payload: body,
      }),
    }),
  }),
});

// ─────────────────────────────────────────────────
// Exported hooks
// ─────────────────────────────────────────────────
export const {
  useSignupMutation,
  useLoginMutation,
  useLogoutMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useGetMeQuery,
  useLazyGetMeQuery,
  useUpdateProfileMutation,
  useChangePasswordMutation,
} = authApi;
import { baseApi } from "./baseApi";

/**
 * Super Admin API
 * Matches:
 *   - superAdminRoutes.js
 *   - superAdminController.js
 *   - User / Business / Subscription models
 *
 * All endpoints use the { op, payload } contract
 * so requestAdapter can route to local or remote.
 */
export const superAdminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ─────────────────────────────────────────────
    // GET /api/super-admin/stats
    // ─────────────────────────────────────────────
    getStats: builder.query({
      query: () => ({
        op: "superAdmin.stats",
        payload: {},
      }),
      providesTags: ["SuperAdmin"],
    }),

    // ─────────────────────────────────────────────
    // GET /api/super-admin/businesses
    // Query params: search, status, page, limit
    // ─────────────────────────────────────────────
    listBusinesses: builder.query({
      query: (params = {}) => ({
        op: "superAdmin.businesses",
        payload: params, // { search?, status?, page?, limit? }
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Businesses", id: _id })),
              { type: "Businesses", id: "LIST" },
            ]
          : [{ type: "Businesses", id: "LIST" }],
    }),

    // ─────────────────────────────────────────────
    // GET /api/super-admin/businesses/:id
    // ─────────────────────────────────────────────
    getBusiness: builder.query({
      query: (id) => ({
        op: "superAdmin.business",
        payload: { id },
      }),
      providesTags: (result, error, id) => [{ type: "Businesses", id }],
    }),

    // ─────────────────────────────────────────────
    // PATCH /api/super-admin/businesses/:id
    // Body: { status?, suspendedReason?, notes? }
    // status must be "active" | "suspended"
    // ─────────────────────────────────────────────
    updateBusiness: builder.mutation({
      query: ({ id, ...body }) => ({
        op: "superAdmin.updateBusiness",
        payload: { id, ...body },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Businesses", id },
        { type: "Businesses", id: "LIST" },
        "SuperAdmin",
      ],
    }),

    // ─────────────────────────────────────────────
    // DELETE /api/super-admin/businesses/:id
    // Body: { confirmName: "<exact restaurant name>" }
    // ─────────────────────────────────────────────
    deleteBusiness: builder.mutation({
      query: ({ id, confirmName }) => ({
        op: "superAdmin.deleteBusiness",
        payload: { id, confirmName },
      }),
      invalidatesTags: [
        { type: "Businesses", id: "LIST" },
        "SuperAdmin",
      ],
    }),

    // ─────────────────────────────────────────────
    // GET /api/super-admin/businesses/:id/users
    // ─────────────────────────────────────────────
    listBusinessUsers: builder.query({
      query: (businessId) => ({
        op: "superAdmin.businessUsers",
        payload: { businessId },
      }),
      providesTags: (result, error, businessId) => [
        { type: "Businesses", id: businessId },
      ],
    }),

    // ─────────────────────────────────────────────
    // PATCH /api/super-admin/users/:id/reset-password
    // Body: { password }  (min 8 characters)
    // ─────────────────────────────────────────────
    resetUserPassword: builder.mutation({
      query: ({ userId, password }) => ({
        op: "superAdmin.resetPassword",
        payload: { userId, password },
      }),
    }),
  }),
});

// ─────────────────────────────────────────────────
// Hooks
// ─────────────────────────────────────────────────
export const {
  useGetStatsQuery,
  useListBusinessesQuery,
  useGetBusinessQuery,
  useUpdateBusinessMutation,
  useDeleteBusinessMutation,
  useListBusinessUsersQuery,
  useResetUserPasswordMutation,
} = superAdminApi;
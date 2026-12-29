import { baseApi } from "./baseApi";

/**
 * Subscription + Plans API
 * Exact match with:
 *   - subscriptionRoutes.js
 *   - subscriptionController.js
 *   - Subscription.js / SubscriptionPayment.js
 *   - planController (getPlans + updatePlan)
 *
 * Contract: every call uses { op, payload }
 * so requestAdapter can route to local or remote.
 */
export const subscriptionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ═══════════════════════════════════════════════
    // PUBLIC – Plans (pricing page)
    // ═══════════════════════════════════════════════

    // GET /api/plans
    getPlans: builder.query({
      query: () => ({
        op: "plans.list",
        payload: {},
      }),
      providesTags: ["Plans"],
    }),

    // PATCH /api/plans/:id  (super_admin only)
    updatePlan: builder.mutation({
      query: ({ id, ...body }) => ({
        op: "plans.update",
        payload: { id, ...body },
      }),
      invalidatesTags: ["Plans"],
    }),

    // ═══════════════════════════════════════════════
    // RESTAURANT ADMIN / EMPLOYEE
    // ═══════════════════════════════════════════════

    // GET /api/subscriptions/me
    // Returns: { subscription, plans, payments }
    getMySubscription: builder.query({
      query: () => ({
        op: "subscription.me",
        payload: {},
      }),
      providesTags: ["Subscription"],
    }),

    // POST /api/subscriptions/me/request
    // Multipart: plan, method, reference, note, receipt=<file>
    // Accepts FormData or plain object
    requestPlan: builder.mutation({
      query: (data) => ({
        op: "subscription.request",
        payload: data,
      }),
      invalidatesTags: ["Subscription"],
    }),

    // GET /api/subscriptions/payments
    // Query: status?, business? (super_admin only)
    listPayments: builder.query({
      query: (params = {}) => ({
        op: "subscription.payments",
        payload: params,
      }),
      providesTags: ["Subscription"],
    }),

    // ═══════════════════════════════════════════════
    // SUPER ADMIN ONLY
    // ═══════════════════════════════════════════════

    // GET /api/subscriptions
    // Query: status?, plan?, search?, page?, limit?
    listSubscriptions: builder.query({
      query: (params = {}) => ({
        op: "subscription.list",
        payload: params,
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map((s) => ({
                type: "Subscription",
                id: s.business?._id || s.business,
              })),
              { type: "Subscription", id: "LIST" },
            ]
          : [{ type: "Subscription", id: "LIST" }],
    }),

    // GET /api/subscriptions/:businessId
    getBusinessSubscription: builder.query({
      query: (businessId) => ({
        op: "subscription.get",
        payload: { businessId },
      }),
      providesTags: (result, error, businessId) => [
        { type: "Subscription", id: businessId },
      ],
    }),

    // POST /api/subscriptions/payments/:id/approve
    approvePayment: builder.mutation({
      query: (paymentId) => ({
        op: "subscription.approvePayment",
        payload: { paymentId },
      }),
      invalidatesTags: ["Subscription"],
    }),

    // POST /api/subscriptions/payments/:id/reject
    // Body: { reason? }
    rejectPayment: builder.mutation({
      query: ({ paymentId, reason }) => ({
        op: "subscription.rejectPayment",
        payload: { paymentId, reason },
      }),
      invalidatesTags: ["Subscription"],
    }),

    // PATCH /api/subscriptions/:businessId/extend-trial
    // Body: { days, note? }
    extendTrial: builder.mutation({
      query: ({ businessId, days, note }) => ({
        op: "subscription.extendTrial",
        payload: { businessId, days, note },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),

    // PATCH /api/subscriptions/:businessId/set-trial
    // Body: { days, note? }  → sets TOTAL trial length
    setTrialDays: builder.mutation({
      query: ({ businessId, days, note }) => ({
        op: "subscription.setTrial",
        payload: { businessId, days, note },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),

    // PATCH /api/subscriptions/:businessId/extend-plan
    // Body: { days, note? }
    extendPlan: builder.mutation({
      query: ({ businessId, days, note }) => ({
        op: "subscription.extendPlan",
        payload: { businessId, days, note },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),

    // POST /api/subscriptions/:businessId/activate
    // Body: { plan, amount?, method?, reference?, note? }
    // plan: "monthly" | "yearly" | "lifetime"
    activatePlan: builder.mutation({
      query: ({ businessId, ...body }) => ({
        op: "subscription.activate",
        payload: { businessId, ...body },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),

    // POST /api/subscriptions/:businessId/suspend
    // Body: { note? }
    suspendSubscription: builder.mutation({
      query: ({ businessId, note }) => ({
        op: "subscription.suspend",
        payload: { businessId, note },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),

    // POST /api/subscriptions/:businessId/reactivate
    // Body: { note? }
    reactivateSubscription: builder.mutation({
      query: ({ businessId, note }) => ({
        op: "subscription.reactivate",
        payload: { businessId, note },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),

    // POST /api/subscriptions/:businessId/cancel
    // Body: { note? }
    cancelSubscription: builder.mutation({
      query: ({ businessId, note }) => ({
        op: "subscription.cancel",
        payload: { businessId, note },
      }),
      invalidatesTags: (result, error, { businessId }) => [
        { type: "Subscription", id: businessId },
        { type: "Subscription", id: "LIST" },
      ],
    }),
  }),
});

// ─────────────────────────────────────────────────
// Hooks
// ─────────────────────────────────────────────────
export const {
  // Plans
  useGetPlansQuery,
  useUpdatePlanMutation,

  // Restaurant side
  useGetMySubscriptionQuery,
  useRequestPlanMutation,
  useListPaymentsQuery,

  // Super admin
  useListSubscriptionsQuery,
  useGetBusinessSubscriptionQuery,
  useApprovePaymentMutation,
  useRejectPaymentMutation,
  useExtendTrialMutation,
  useSetTrialDaysMutation,
  useExtendPlanMutation,
  useActivatePlanMutation,
  useSuspendSubscriptionMutation,
  useReactivateSubscriptionMutation,
  useCancelSubscriptionMutation,
} = subscriptionApi;
import { baseApi, TAGS } from "./baseApi";
const DEP = { floors: ["tables"], tables: ["floors", "Dashboard"], categories: ["menuItems"], menuItems: ["categories"], income: ["Finance", "Dashboard", "Reports", "CashPosition"], customers: [], employees: ["tables"], inventory: ["Settings"] };
const SALE = ["orders", "tables", "kitchenTickets", "customers", "payments", "notifications", "Dashboard", "Finance", "Reports", "CashPosition"];
const MONEY = ["expenses", "Finance", "Dashboard", "Reports", "CashPosition"];
export const OP_TAGS = {
  saveOrder: SALE, addPayment: SALE, completeOrder: SALE, cancelOrder: SALE, refundOrder: SALE, tableAction: SALE, updateDelivery: SALE, riderHandover: [...SALE],
  updateKot: ["kitchenTickets", "orders", "notifications", "Dashboard"], receiveCustomerPayment: SALE, cashMovement: ["CashPosition", "Finance"],
  generateSalary: ["salaries", "employees"], paySalary: ["salaries", "employees", ...MONEY], giveAdvance: ["advances", "salaries", ...MONEY],
  stockOp: ["inventory", "stockMovements", "notifications"], createPurchase: ["purchases", "inventory", "suppliers", "stockMovements", ...MONEY], paySupplier: ["purchases", "suppliers", ...MONEY],
  createExpense: ["salaries", "advances", "suppliers", "purchases", ...MONEY], createIncome: ["income", "Finance", "Dashboard", "Reports", "CashPosition"],
  createCollection: ["cashCollections", "CashPosition", "Reports"], reverseCollection: ["cashCollections", "CashPosition", "Reports"],
  saveSettings: ["Settings"], markNotifications: ["notifications"], importBackup: TAGS, resetDemo: TAGS, refreshNotifications: ["notifications"],
  updateProfile: [], changePassword: [],
};
const QUERY_TAGS = { dashboard: ["Dashboard"], financeSummary: ["Finance"], financeTables: ["Finance"], report: ["Reports"], cashPosition: ["CashPosition"], getSettings: ["Settings"], dbInfo: ["Settings"], exportBackup: [] , globalSearch: [] };
export const dataApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    list: b.query({ query: ({ entity, params }) => ({ op: "list", entity, params }), providesTags: (r, e, a) => [a.entity] }),
    get: b.query({ query: ({ entity, id }) => ({ op: "get", entity, id }), providesTags: (r, e, a) => [{ type: a.entity, id: a.id }, a.entity] }),
    create: b.mutation({ query: ({ entity, data }) => ({ op: "create", entity, data }), invalidatesTags: (r, e, a) => [a.entity, ...(DEP[a.entity] || [])] }),
    update: b.mutation({ query: ({ entity, id, data }) => ({ op: "update", entity, id, data }), invalidatesTags: (r, e, a) => [a.entity, ...(DEP[a.entity] || [])] }),
    remove: b.mutation({ query: ({ entity, id }) => ({ op: "remove", entity, id }), invalidatesTags: (r, e, a) => [a.entity, ...(DEP[a.entity] || [])] }),
    runOp: b.mutation({ query: ({ op, payload }) => ({ op, payload }), invalidatesTags: (r, e, a) => OP_TAGS[a.op] || [] }),
    queryOp: b.query({ query: ({ op, payload }) => ({ op, payload }), providesTags: (r, e, a) => QUERY_TAGS[a.op] || [] }),
  }),
});
export const { useListQuery, useGetQuery, useCreateMutation, useUpdateMutation, useRemoveMutation, useRunOpMutation, useQueryOpQuery, useLazyQueryOpQuery } = dataApi;

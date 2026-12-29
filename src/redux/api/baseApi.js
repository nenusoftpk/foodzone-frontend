import { createApi } from "@reduxjs/toolkit/query/react";
import { requestAdapter } from "@/services/requestAdapter";

export const ENTITY_TAGS = [
  "floors", "tables", "categories", "menuItems", "orders", "kitchenTickets",
  "reservations", "customers", "employees", "shifts", "attendance",
  "salaries", "advances", "payments", "income", "expenses", "financeCategories",
  "inventory", "stockMovements", "suppliers", "purchases", "cashCollections",
  "notifications", "heldCarts",
];

export const TAGS = [
  ...ENTITY_TAGS,
  "Dashboard", "Finance", "Reports", "CashPosition", "Settings",
  "Auth", "Subscription", "Plans", "SuperAdmin", "Businesses",
];

const baseQuery = async (args, { getState }) => {
  const user = getState().auth.user;
  try {
    return { data: await requestAdapter(args, { user }) };
  } catch (e) {
    return {
      error: {
        status: "CUSTOM_ERROR",
        message: e.message,
        code: e.code || "ERROR",
        errors: e.errors || [],
      },
    };
  }
};

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: TAGS,
  keepUnusedDataFor: 60,
  endpoints: () => ({}),
});
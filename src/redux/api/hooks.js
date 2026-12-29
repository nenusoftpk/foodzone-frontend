
// Generic CRUD hooks
// These are registered in dataApi.js, NOT restaurantApi.js.

import {
  useListQuery,
  useGetQuery,
  useRunOpMutation,
  useQueryOpQuery,
  useCreateMutation,
  useUpdateMutation,
  useRemoveMutation,
  useLazyQueryOpQuery,
} from "./dataApi";

// Restaurant-specific hooks
import {
  useGetDashboardQuery,
  useGetFinanceSummaryQuery,
  useGetSettingsQuery,
  useGetOrdersQuery,
  useGetOrderQuery,
  useSaveOrderMutation,
  useCreateExpenseMutation,
  useCreateCollectionMutation,
} from "./restaurantApi";

// ==========================================
// GENERIC LIST HOOKS
// ==========================================

const list = (entity) => (params, opts) =>
  useListQuery({ entity, params }, opts);

export const useGetCustomersQuery = list("customers");
export const useGetExpensesQuery = list("expenses");
export const useGetCashCollectionsQuery = list("cashCollections");
export const useGetTablesQuery = list("tables");
export const useGetMenuItemsQuery = list("menuItems");
export const useGetEmployeesQuery = list("employees");
export const useGetFloorsQuery = list("floors");
export const useGetCategoriesQuery = list("categories");
export const useGetInventoryQuery = list("inventory");
export const useGetSuppliersQuery = list("suppliers");
export const useGetPurchasesQuery = list("purchases");
export const useGetReservationsQuery = list("reservations");
export const useGetShiftsQuery = list("shifts");
export const useGetAttendanceQuery = list("attendance");
export const useGetSalariesQuery = list("salaries");

// ==========================================
// GENERIC CRUD & OPERATION HOOKS
// ==========================================

export {
  useListQuery,
  useGetQuery,
  useCreateMutation,
  useUpdateMutation,
  useRemoveMutation,
  useRunOpMutation,
  useQueryOpQuery,
  useLazyQueryOpQuery,
};

// ==========================================
// RESTAURANT-SPECIFIC HOOKS
// ==========================================

export {
  useGetOrdersQuery,
  useGetOrderQuery,
  useGetDashboardQuery,
  useGetFinanceSummaryQuery,
  useGetSettingsQuery,
  useSaveOrderMutation,
  useCreateExpenseMutation,
  useCreateCollectionMutation,
};

// ==========================================
// CONVENIENCE ORDER HOOKS
// ==========================================

export const useCreateOrderMutation = () => {
  const [run, state] = useSaveOrderMutation();

  const createOrder = (cart) =>
    run({
      cart,
      sendKot: true,
    });

  return [createOrder, state];
};

export const useUpdateOrderMutation = useCreateOrderMutation;

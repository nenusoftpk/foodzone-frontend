import { baseApi, TAGS } from "./baseApi";

// ─────────────────────────────────────────────────
// Cache dependency maps
// ─────────────────────────────────────────────────
const DEP = {
  floors: ["tables"],
  tables: ["floors", "Dashboard"],
  categories: ["menuItems"],
  menuItems: ["categories"],
  income: ["Finance", "Dashboard", "Reports", "CashPosition"],
  customers: [],
  employees: ["tables"],
  inventory: ["Settings"],
};

const SALE = [
  "orders", "tables", "kitchenTickets", "customers", "payments",
  "notifications", "Dashboard", "Finance", "Reports", "CashPosition",
];
const MONEY = ["expenses", "Finance", "Dashboard", "Reports", "CashPosition"];

export const OP_TAGS = {
  // Orders
  saveOrder: SALE,
  addPayment: SALE,
  completeOrder: SALE,
  cancelOrder: SALE,
  refundOrder: SALE,
  reprintKot: ["kitchenTickets", "orders"],

  // Tables
  tableAction: SALE,          // status / assign-waiter / move / merge
  setTableStatus: ["tables", "Dashboard"],
  assignWaiter: ["tables"],
  moveOrder: SALE,
  mergeTables: SALE,

  // Kitchen / Delivery
  updateKot: ["kitchenTickets", "orders", "notifications", "Dashboard"],
  updateDelivery: SALE,
  riderHandover: [...SALE, "CashPosition"],

  // Customers
  receiveCustomerPayment: SALE,

  // Employees / Salary
  generateSalary: ["salaries", "employees"],
  paySalary: ["salaries", "employees", ...MONEY],
  giveAdvance: ["advances", "salaries", ...MONEY],
  setPermissions: ["employees"],
  checkIn: ["attendance", "Dashboard"],
  checkOut: ["attendance", "Dashboard"],

  // Stock
  stockOp: ["inventory", "stockMovements", "notifications"],
  createPurchase: ["purchases", "inventory", "suppliers", "stockMovements", ...MONEY],
  paySupplier: ["purchases", "suppliers", ...MONEY],
  returnPurchase: ["purchases", "inventory", "stockMovements"],

  // Finance / Cash
  createExpense: [...MONEY, "salaries", "advances", "suppliers", "purchases"],
  createIncome: ["income", "Finance", "Dashboard", "Reports", "CashPosition"],
  reverseExpense: MONEY,
  reverseIncome: ["income", "Finance", "Dashboard", "Reports", "CashPosition"],
  createCollection: ["cashCollections", "CashPosition", "Reports"],
  reverseCollection: ["cashCollections", "CashPosition", "Reports"],
  cashMovement: ["CashPosition", "Finance"],

  // Settings / Notifications / Backup
  saveSettings: ["Settings"],
  markNotifications: ["notifications"],
  refreshNotifications: ["notifications"],
  importBackup: TAGS,
  resetDemo: TAGS,

  // Reservations
  startOrderFromReservation: SALE,
};

const QUERY_TAGS = {
  dashboard: ["Dashboard"],
  financeSummary: ["Finance"],
  financeTables: ["Finance"],
  report: ["Reports"],
  cashPosition: ["CashPosition"],
  getSettings: ["Settings"],
  globalSearch: [],
  exportBackup: [],
};

// ─────────────────────────────────────────────────
// Restaurant API
// ─────────────────────────────────────────────────
export const restaurantApi = baseApi.injectEndpoints({
  endpoints: (b) => ({


    // ═══════════════════════════════════════════════
    // DASHBOARD & SEARCH
    // ═══════════════════════════════════════════════
    getDashboard: b.query({
      query: (range) => ({ op: "dashboard", payload: range }),
      providesTags: QUERY_TAGS.dashboard,
    }),
    globalSearch: b.query({
      query: (q) => ({ op: "globalSearch", payload: { q } }),
      providesTags: QUERY_TAGS.globalSearch,
    }),

    // ═══════════════════════════════════════════════
    // SETTINGS
    // ═══════════════════════════════════════════════
    getSettings: b.query({
      query: () => ({ op: "getSettings", payload: {} }),
      providesTags: QUERY_TAGS.getSettings,
    }),
    updateSettings: b.mutation({
      query: (data) => ({ op: "saveSettings", payload: data }),
      invalidatesTags: OP_TAGS.saveSettings,
    }),

    // ═══════════════════════════════════════════════
    // NOTIFICATIONS
    // ═══════════════════════════════════════════════
    getNotifications: b.query({
      query: (params) => ({ op: "list", entity: "notifications", params }),
      providesTags: ["notifications"],
    }),
    markNotificationRead: b.mutation({
      query: (id) => ({ op: "markNotifications", payload: { id, read: true } }),
      invalidatesTags: OP_TAGS.markNotifications,
    }),
    markAllNotificationsRead: b.mutation({
      query: () => ({ op: "markNotifications", payload: { all: true } }),
      invalidatesTags: OP_TAGS.markNotifications,
    }),
    deleteNotification: b.mutation({
      query: (id) => ({ op: "remove", entity: "notifications", id }),
      invalidatesTags: ["notifications"],
    }),
    refreshNotifications: b.mutation({
      query: () => ({ op: "refreshNotifications", payload: {} }),
      invalidatesTags: OP_TAGS.refreshNotifications,
    }),

    // ═══════════════════════════════════════════════
    // BACKUP
    // ═══════════════════════════════════════════════
    exportBackup: b.query({
      query: () => ({ op: "exportBackup", payload: {} }),
      providesTags: QUERY_TAGS.exportBackup,
    }),
    importBackup: b.mutation({
      query: (data) => ({ op: "importBackup", payload: data }),
      invalidatesTags: OP_TAGS.importBackup,
    }),

    // ═══════════════════════════════════════════════
    // FLOORS / TABLES / MENU
    // ═══════════════════════════════════════════════
    // (use generic list/get/create/update/remove with entity:
    //  "floors" | "tables" | "categories" | "menuItems")

    setTableStatus: b.mutation({
      query: ({ id, status }) => ({
        op: "setTableStatus",
        payload: { id, status },
      }),
      invalidatesTags: OP_TAGS.setTableStatus,
    }),
    assignWaiter: b.mutation({
      query: ({ id, waiter }) => ({
        op: "assignWaiter",
        payload: { id, waiter },
      }),
      invalidatesTags: OP_TAGS.assignWaiter,
    }),
    moveOrder: b.mutation({
      query: ({ id, toTable }) => ({
        op: "moveOrder",
        payload: { id, toTable },
      }),
      invalidatesTags: OP_TAGS.moveOrder,
    }),
    mergeTables: b.mutation({
      query: ({ id, withTable }) => ({
        op: "mergeTables",
        payload: { id, withTable },
      }),
      invalidatesTags: OP_TAGS.mergeTables,
    }),

    // ═══════════════════════════════════════════════
    // CUSTOMERS
    // ═══════════════════════════════════════════════
    getCustomerLedger: b.query({
      query: (id) => ({ op: "customerLedger", payload: { id } }),
      providesTags: (r, e, id) => [{ type: "customers", id }, "customers"],
    }),
    receiveCustomerPayment: b.mutation({
      query: ({ id, ...body }) => ({
        op: "receiveCustomerPayment",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.receiveCustomerPayment,
    }),

    // ═══════════════════════════════════════════════
    // EMPLOYEES / SHIFTS / ATTENDANCE / SALARIES
    // ═══════════════════════════════════════════════
    getPermissionCatalog: b.query({
      query: () => ({ op: "permissionCatalog", payload: {} }),
    }),
    getEmployeeOverview: b.query({
      query: (id) => ({ op: "employeeOverview", payload: { id } }),
      providesTags: (r, e, id) => [{ type: "employees", id }],
    }),
    setEmployeePermissions: b.mutation({
      query: ({ id, ...body }) => ({
        op: "setPermissions",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.setPermissions,
    }),

    getOnDuty: b.query({
      query: () => ({ op: "onDuty", payload: {} }),
      providesTags: ["attendance", "Dashboard"],
    }),
    checkIn: b.mutation({
      query: (body) => ({ op: "checkIn", payload: body }),
      invalidatesTags: OP_TAGS.checkIn,
    }),
    checkOut: b.mutation({
      query: ({ id, ...body }) => ({
        op: "checkOut",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.checkOut,
    }),

    generateSalary: b.mutation({
      query: (body) => ({ op: "generateSalary", payload: body }),
      invalidatesTags: OP_TAGS.generateSalary,
    }),
    getSalaries: b.query({
      query: (params) => ({ op: "list", entity: "salaries", params }),
      providesTags: ["salaries"],
    }),
    getSalary: b.query({
      query: (id) => ({ op: "get", entity: "salaries", id }),
      providesTags: (r, e, id) => [{ type: "salaries", id }, "salaries"],
    }),
    paySalary: b.mutation({
      query: ({ id, ...body }) => ({
        op: "paySalary",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.paySalary,
    }),
    getAdvances: b.query({
      query: (params) => ({ op: "list", entity: "advances", params }),
      providesTags: ["advances"],
    }),
    giveAdvance: b.mutation({
      query: (body) => ({ op: "giveAdvance", payload: body }),
      invalidatesTags: OP_TAGS.giveAdvance,
    }),

    // ═══════════════════════════════════════════════
    // INVENTORY / SUPPLIERS / PURCHASES
    // ═══════════════════════════════════════════════
    getStockMovements: b.query({
      query: (params) => ({ op: "list", entity: "stockMovements", params }),
      providesTags: ["stockMovements"],
    }),
    stockOperation: b.mutation({
      query: ({ id, ...body }) => ({
        op: "stockOp",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.stockOp,
    }),
    getSupplierHistory: b.query({
      query: (id) => ({ op: "supplierHistory", payload: { id } }),
      providesTags: (r, e, id) => [{ type: "suppliers", id }],
    }),
    paySupplier: b.mutation({
      query: ({ id, ...body }) => ({
        op: "paySupplier",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.paySupplier,
    }),
    createPurchase: b.mutation({
      query: (data) => ({ op: "createPurchase", payload: data }),
      invalidatesTags: OP_TAGS.createPurchase,
    }),
    getPurchases: b.query({
      query: (params) => ({ op: "list", entity: "purchases", params }),
      providesTags: ["purchases"],
    }),
    getPurchase: b.query({
      query: (id) => ({ op: "get", entity: "purchases", id }),
      providesTags: (r, e, id) => [{ type: "purchases", id }, "purchases"],
    }),
    returnPurchase: b.mutation({
      query: ({ id, ...body }) => ({
        op: "returnPurchase",
        payload: { id, ...body },
      }),
      invalidatesTags: OP_TAGS.returnPurchase,
    }),

    // ═══════════════════════════════════════════════
    // RESERVATIONS
    // ═══════════════════════════════════════════════
    startOrderFromReservation: b.mutation({
      query: (id) => ({ op: "startOrderFromReservation", payload: { id } }),
      invalidatesTags: OP_TAGS.startOrderFromReservation,
    }),

    // ═══════════════════════════════════════════════
    // ORDERS
    // ═══════════════════════════════════════════════
    getOrders: b.query({
      query: (params) => ({ op: "list", entity: "orders", params }),
      providesTags: ["orders"],
    }),
    getOrder: b.query({
      query: (id) => ({ op: "get", entity: "orders", id }),
      providesTags: (r, e, id) => [{ type: "orders", id }, "orders"],
    }),
    saveOrder: b.mutation({
      query: (payload) => ({ op: "saveOrder", payload }),
      invalidatesTags: OP_TAGS.saveOrder,
    }),
    getBill: b.query({
      query: (id) => ({ op: "getBill", payload: { id } }),
    }),
    reprintKot: b.mutation({
      query: (id) => ({ op: "reprintKot", payload: { id } }),
      invalidatesTags: OP_TAGS.reprintKot,
    }),
    addPayment: b.mutation({
      query: ({ orderId, ...payload }) => ({
        op: "addPayment",
        payload: { orderId, ...payload },
      }),
      invalidatesTags: OP_TAGS.addPayment,
    }),
    completeOrder: b.mutation({
      query: (orderId) => ({ op: "completeOrder", payload: { orderId } }),
      invalidatesTags: OP_TAGS.completeOrder,
    }),
    cancelOrder: b.mutation({
      query: ({ orderId, reason }) => ({
        op: "cancelOrder",
        payload: { orderId, reason },
      }),
      invalidatesTags: OP_TAGS.cancelOrder,
    }),
    refundOrder: b.mutation({
      query: ({ orderId, ...payload }) => ({
        op: "refundOrder",
        payload: { orderId, ...payload },
      }),
      invalidatesTags: OP_TAGS.refundOrder,
    }),

    // Held carts
    getHeldOrders: b.query({
      query: (params) => ({ op: "list", entity: "heldCarts", params }),
      providesTags: ["heldCarts"],
    }),
    createHeldOrder: b.mutation({
      query: (data) => ({ op: "create", entity: "heldCarts", data }),
      invalidatesTags: ["heldCarts"],
    }),
    deleteHeldOrder: b.mutation({
      query: (id) => ({ op: "remove", entity: "heldCarts", id }),
      invalidatesTags: ["heldCarts"],
    }),

    // ═══════════════════════════════════════════════
    // KITCHEN
    // ═══════════════════════════════════════════════
    getKitchenTickets: b.query({
      query: (params) => ({ op: "list", entity: "kitchenTickets", params }),
      providesTags: ["kitchenTickets"],
    }),
    updateKot: b.mutation({
      query: ({ id, ...data }) => ({
        op: "updateKot",
        payload: { id, ...data },
      }),
      invalidatesTags: OP_TAGS.updateKot,
    }),

    // ═══════════════════════════════════════════════
    // DELIVERY
    // ═══════════════════════════════════════════════
    getDeliveries: b.query({
      query: (params = {}) => ({
        op: "list",
        entity: "orders",
        params: { ...params, type: "delivery" },
      }),
      providesTags: ["orders"],
    }),
    getDeliveryCharge: b.query({
      query: (area) => ({ op: "deliveryCharge", payload: { area } }),
    }),
    updateDelivery: b.mutation({
      query: ({ id, ...data }) => ({
        op: "updateDelivery",
        payload: { id, ...data },
      }),
      invalidatesTags: OP_TAGS.updateDelivery,
    }),
    riderHandover: b.mutation({
      query: ({ id, amount }) => ({
        op: "riderHandover",
        payload: { id, amount },
      }),
      invalidatesTags: OP_TAGS.riderHandover,
    }),

    // ═══════════════════════════════════════════════
    // FINANCE
    // ═══════════════════════════════════════════════
    // Categories use generic CRUD with entity: "financeCategories"

    getExpenses: b.query({
      query: (params) => ({ op: "list", entity: "expenses", params }),
      providesTags: ["expenses"],
    }),
    getExpense: b.query({
      query: (id) => ({ op: "get", entity: "expenses", id }),
      providesTags: (r, e, id) => [{ type: "expenses", id }],
    }),
    createExpense: b.mutation({
      query: (data) => ({ op: "createExpense", payload: data }),
      invalidatesTags: OP_TAGS.createExpense,
    }),
    updateExpense: b.mutation({
      query: ({ id, ...data }) => ({
        op: "update",
        entity: "expenses",
        id,
        data,
      }),
      invalidatesTags: ["expenses", ...MONEY],
    }),
    reverseExpense: b.mutation({
      query: ({ id, reason }) => ({
        op: "reverseExpense",
        payload: { id, reason },
      }),
      invalidatesTags: OP_TAGS.reverseExpense,
    }),

    getIncomes: b.query({
      query: (params) => ({ op: "list", entity: "income", params }),
      providesTags: ["income"],
    }),
    createIncome: b.mutation({
      query: (data) => ({ op: "createIncome", payload: data }),
      invalidatesTags: OP_TAGS.createIncome,
    }),
    reverseIncome: b.mutation({
      query: ({ id, reason }) => ({
        op: "reverseIncome",
        payload: { id, reason },
      }),
      invalidatesTags: OP_TAGS.reverseIncome,
    }),

    getFinanceSummary: b.query({
      query: (params) => ({ op: "financeSummary", payload: params }),
      providesTags: QUERY_TAGS.financeSummary,
    }),
    getFinanceTables: b.query({
      query: (params) => ({ op: "financeTables", payload: params }),
      providesTags: QUERY_TAGS.financeTables,
    }),

    // ═══════════════════════════════════════════════
    // CASH
    // ═══════════════════════════════════════════════
    getCashPosition: b.query({
      query: (params) => ({ op: "cashPosition", payload: params || {} }),
      providesTags: QUERY_TAGS.cashPosition,
    }),
    getCashCollections: b.query({
      query: (params) => ({ op: "list", entity: "cashCollections", params }),
      providesTags: ["cashCollections"],
    }),
    getCashCollection: b.query({
      query: (id) => ({ op: "get", entity: "cashCollections", id }),
      providesTags: (r, e, id) => [{ type: "cashCollections", id }],
    }),
    createCollection: b.mutation({
      query: (data) => ({ op: "createCollection", payload: data }),
      invalidatesTags: OP_TAGS.createCollection,
    }),
    reverseCollection: b.mutation({
      query: ({ id, reason }) => ({
        op: "reverseCollection",
        payload: { id, reason },
      }),
      invalidatesTags: OP_TAGS.reverseCollection,
    }),
    getCashMovements: b.query({
      query: (params) => ({ op: "list", entity: "cashMovements", params }),
      providesTags: ["CashPosition"],
    }),
    addCashMovement: b.mutation({
      query: (data) => ({ op: "cashMovement", payload: data }),
      invalidatesTags: OP_TAGS.cashMovement,
    }),

    // ═══════════════════════════════════════════════
    // REPORTS
    // ═══════════════════════════════════════════════
    listReports: b.query({
      query: () => ({ op: "listReports", payload: {} }),
      providesTags: QUERY_TAGS.report,
    }),
    getReport: b.query({
      query: ({ type, ...params }) => ({
        op: "report",
        payload: { type, ...params },
      }),
      providesTags: QUERY_TAGS.report,
    }),
  }),
});

// ─────────────────────────────────────────────────
// Hooks
// ─────────────────────────────────────────────────
export const {


  // Dashboard / Search
  useGetDashboardQuery,
  useGlobalSearchQuery,

  // Settings
  useGetSettingsQuery,
  useUpdateSettingsMutation,

  // Notifications
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useDeleteNotificationMutation,
  useRefreshNotificationsMutation,

  // Backup
  useExportBackupQuery,
  useImportBackupMutation,

  // Tables special actions
  useSetTableStatusMutation,
  useAssignWaiterMutation,
  useMoveOrderMutation,
  useMergeTablesMutation,

  // Customers
  useGetCustomerLedgerQuery,
  useReceiveCustomerPaymentMutation,

  // Employees
  useGetPermissionCatalogQuery,
  useGetEmployeeOverviewQuery,
  useSetEmployeePermissionsMutation,
  useGetOnDutyQuery,
  useCheckInMutation,
  useCheckOutMutation,
  useGenerateSalaryMutation,
  useGetSalariesQuery,
  useGetSalaryQuery,
  usePaySalaryMutation,
  useGetAdvancesQuery,
  useGiveAdvanceMutation,

  // Stock
  useGetStockMovementsQuery,
  useStockOperationMutation,
  useGetSupplierHistoryQuery,
  usePaySupplierMutation,
  useCreatePurchaseMutation,
  useGetPurchasesQuery,
  useGetPurchaseQuery,
  useReturnPurchaseMutation,

  // Reservations
  useStartOrderFromReservationMutation,

  // Orders
  useGetOrdersQuery,
  useGetOrderQuery,
  useSaveOrderMutation,
  useGetBillQuery,
  useReprintKotMutation,
  useAddPaymentMutation,
  useCompleteOrderMutation,
  useCancelOrderMutation,
  useRefundOrderMutation,
  useGetHeldOrdersQuery,
  useCreateHeldOrderMutation,
  useDeleteHeldOrderMutation,

  // Kitchen
  useGetKitchenTicketsQuery,
  useUpdateKotMutation,

  // Delivery
  useGetDeliveriesQuery,
  useGetDeliveryChargeQuery,
  useUpdateDeliveryMutation,
  useRiderHandoverMutation,

  // Finance
  useGetExpensesQuery,
  useGetExpenseQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useReverseExpenseMutation,
  useGetIncomesQuery,
  useCreateIncomeMutation,
  useReverseIncomeMutation,
  useGetFinanceSummaryQuery,
  useGetFinanceTablesQuery,

  // Cash
  useGetCashPositionQuery,
  useGetCashCollectionsQuery,
  useGetCashCollectionQuery,
  useCreateCollectionMutation,
  useReverseCollectionMutation,
  useGetCashMovementsQuery,
  useAddCashMovementMutation,

  // Reports
  useListReportsQuery,
  useGetReportQuery,
} = restaurantApi;

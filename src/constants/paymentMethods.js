export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" }, { value: "easypaisa", label: "Easypaisa" }, { value: "jazzcash", label: "JazzCash" },
  { value: "bank_transfer", label: "Bank Transfer" }, { value: "card", label: "Card" }, { value: "other", label: "Other" },
];
export const methodLabel = (v) => PAYMENT_METHODS.find((m) => m.value === v)?.label || v;

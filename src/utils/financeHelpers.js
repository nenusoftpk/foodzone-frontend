export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (f(x) || 0), 0);
// Expected physical register cash. Online money and cash still held by riders are never included.
export function expectedRegisterCash({ opening = 0, cashSales = 0, otherCashReceipts = 0, riderHandovers = 0, cashAdded = 0, cashExpenses = 0, cashRefunds = 0, cashRemoved = 0, previousCollections = 0 }) {
  return opening + cashSales + otherCashReceipts + riderHandovers + cashAdded - cashExpenses - cashRefunds - cashRemoved - previousCollections;
}
export const OPERATING = ["operating_expense", "salary_payment"];

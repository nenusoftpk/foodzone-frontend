export const formatMoney = (n) => {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? "-" : ""}Rs. ${Math.abs(v).toLocaleString("en-PK")}`;
};
export const toInt = (v) => Math.round(Number(v) || 0);

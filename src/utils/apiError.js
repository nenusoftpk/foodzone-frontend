export const errMsg = (e) => e?.message || e?.data?.message || (typeof e === "string" ? e : "Something went wrong.");

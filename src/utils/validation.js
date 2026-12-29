import { z } from "zod";
const mobileRe = /^(\+92|0092|92|0)?3\d{9}$/;
export const cleanPhone = (v) => String(v || "").replace(/[\s-]/g, "");
export const pkMobile = z.string().trim().refine((v) => mobileRe.test(cleanPhone(v)), "Enter a valid Pakistani mobile number (e.g. 0300 1234567)");
export const optionalMobile = z.string().trim().refine((v) => !v || mobileRe.test(cleanPhone(v)), "Enter a valid Pakistani mobile number");
export const strongPassword = z.string().min(8, "At least 8 characters");
export const emailField = z.string().trim().email("Enter a valid email");

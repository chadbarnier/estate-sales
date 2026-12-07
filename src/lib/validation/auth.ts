import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Please enter a valid email address." }));

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, { error: "The code is the 6 numbers in the email." });

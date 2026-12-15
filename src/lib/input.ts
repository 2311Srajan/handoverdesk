import { z } from "zod";

const line = (label: string, max: number) => z.string({ error: `${label} is needed` }).trim().min(1, `${label} is needed`).max(max, `${label} is too long`);
const email = z.string({ error: "Email is needed" }).trim().toLowerCase().max(200).pipe(z.email("Enter a valid email"));

export const registerInput = z.object({
  name: line("Name", 80),
  email,
  password: z.string({ error: "Password is needed" }).min(10, "Use at least 10 characters for the password").max(200),
});
export const loginInput = z.object({ email, password: z.string().min(1, "Password is needed").max(200) });
export const projectInput = z.object({ name: line("Project name", 100), brief: line("Brief", 2000) });
export const journeyInput = z.object({ title: line("User journey", 200) });
export const defectInput = z.object({ title: line("Defect", 200), severity: z.enum(["low", "medium", "high"], { error: "Choose a severity" }) });
export const idInput = z.uuid();

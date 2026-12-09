"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE, expectedToken, safeEqual } from "@/lib/session";

export async function login(_prev: string | null, f: FormData): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return "APP_PASSWORD is not set on the server.";
  const given = String(f.get("password") ?? "");
  if (!safeEqual(given, pw)) {
    await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
    return "Wrong password.";
  }
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  jar.set(SESSION_COOKIE, (await expectedToken())!, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  const tz = String(f.get("tz") ?? "");
  if (/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(tz))
    jar.set("td_tz", tz, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

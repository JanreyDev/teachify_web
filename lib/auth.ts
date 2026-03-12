import api from "./axios";

export type UserRole = "admin" | "teacher";
type SignInCredentials = {
  email: string;
  password: string;
};

const AUTH_COOKIE = "teachify_auth";
const ROLE_COOKIE = "teachify_role";
const MAX_AGE_SECONDS = 60 * 60 * 8;
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function getCsrfCookie(): Promise<void> {
  const response = await fetch(`${API_URL}/sanctum/csrf-cookie`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Failed to initialize CSRF protection.");
  }
}

type RegisterPayload = {
  fullname: string;
  email: string;
  password: string;
  password_confirmation: string;
  role?: "admin" | "teacher" | "student";
};

type RegisterErrorResponse = {
  message?: string;
  errors?: Record<string, string[]>;
};

export async function registerWithApi(payload: RegisterPayload) {
  await getCsrfCookie();
  const csrfToken = getCookie("XSRF-TOKEN");

  const response = await fetch(`${API_URL}/api/register`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(csrfToken ? { "X-XSRF-TOKEN": csrfToken } : {}),
    },
    body: JSON.stringify(payload),
  });

  const data: RegisterErrorResponse = await response.json().catch(() => ({}));

  if (!response.ok) {
    const firstFieldErrors = data.errors ? Object.values(data.errors)[0] : undefined;
    const firstError = Array.isArray(firstFieldErrors) ? firstFieldErrors[0] : undefined;
    const message = data.message ?? firstError ?? "Registration failed.";
    throw new Error(String(message));
  }

  return data;
}

export async function logoutFromApi(): Promise<void> {
  try {
    await getCsrfCookie();
    const csrfToken = getCookie("XSRF-TOKEN");

    await fetch(`${API_URL}/api/logout`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(csrfToken ? { "X-XSRF-TOKEN": csrfToken } : {}),
      },
    });
  } catch {
    // Clear local auth cookies even if API logout request fails.
  }
}

/**
 * Sign in the user via Laravel Sanctum
 */
export async function signIn(credentials: SignInCredentials) {
  await getCsrfCookie();
  const response = await api.post("/api/login", credentials);
  const user = response.data.user;

  // Set shadow cookies for middleware
  setShadowCookies(user.role);

  return response.data;
}

/**
 * Sign out the user
 */
export async function signOut() {
  try {
    await api.post("/api/logout");
  } finally {
    // Clear shadow cookies
    document.cookie = `${AUTH_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    document.cookie = `${ROLE_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
}

/**
 * Set shadow cookies for the Edge Middleware to handle redirection
 */
export function setShadowCookies(role: UserRole) {
  document.cookie = `${AUTH_COOKIE}=1; path=/; max-age=${MAX_AGE_SECONDS}; samesite=lax`;
  document.cookie = `${ROLE_COOKIE}=${role}; path=/; max-age=${MAX_AGE_SECONDS}; samesite=lax`;
}

/**
 * Get the current authenticated user from the API
 */
export async function getUser() {
  try {
    const response = await api.get("/api/user");
    return response.data.user;
  } catch {
    return null;
  }
}

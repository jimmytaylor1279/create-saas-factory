"use client";

import { useState, useEffect } from "react";

/**
 * Parse a cookie value by name from document.cookie.
 */
function getCookie(name: string): string | null {
  const match = document.cookie.match(
    new RegExp("(?:^|;\\s*)" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)")
  );
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * React hook that sets up CSRF protection using the double-submit cookie pattern.
 *
 * On mount, it calls GET /api/csrf which sets a SameSite=Strict cookie.
 * The hook then reads the token from document.cookie and returns it.
 * Include the returned token as the `x-csrf-token` header on mutation requests.
 *
 * Usage:
 *   const csrfToken = useCsrfToken();
 *   fetch("/api/some-mutation", {
 *     method: "POST",
 *     headers: {
 *       "Content-Type": "application/json",
 *       "x-csrf-token": csrfToken,
 *     },
 *     body: JSON.stringify(data),
 *   });
 */
export function useCsrfToken(): string {
  const [token, setToken] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/csrf")
      .then(() => {
        if (!cancelled) {
          const value = getCookie("csrf_token");
          if (value) setToken(value);
        }
      })
      .catch((err) => {
        console.error("Failed to set CSRF cookie:", err);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return token;
}

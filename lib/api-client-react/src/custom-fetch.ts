function getToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem("vorta_token");
}

export const customFetch = async <T>(url: string, options: RequestInit): Promise<T> => {
  const token = getToken();
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("vorta_token");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw Object.assign(new Error(error.error || response.statusText), { status: response.status, data: error });
  }

  return response.json() as Promise<T>;
};

export type ErrorType<ErrorData> = ErrorData & { status: number; data: unknown };
export type BodyType<BodyData> = BodyData;

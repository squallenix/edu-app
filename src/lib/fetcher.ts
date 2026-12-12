export async function apiFetcher<T = unknown>(url: string): Promise<T> {
  const response = await fetch(url);

  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;

    throw new Error(
      errorPayload?.error ||
        errorPayload?.message ||
        "Failed to fetch data"
    );
  }

  return response.json() as Promise<T>;
}

export async function apiDataFetcher<T = unknown>(url: string): Promise<T> {
  const payload = await apiFetcher<T | { data: T }>(url);

  if (
    typeof payload === "object" &&
    payload !== null &&
    "data" in payload
  ) {
    return (payload as { data: T }).data;
  }

  return payload as T;
}

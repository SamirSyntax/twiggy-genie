
const API_BASE_URL =
  process.env.API_BASE_URL || "http://localhost:4000";
export async function commerceApi(
  path: string,
  token: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  body?: unknown
) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || `Commerce API error: ${response.status}`
    );
  }

  return data;
}

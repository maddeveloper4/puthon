const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

export async function request(path: string, options: RequestInit = {}) {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null
  
  const headers = new Headers(options.headers)
  if (token) {
    headers.set("Authorization", `Bearer ${token}`)
  }
  
  // Do not set Content-Type header if body is FormData
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  })
  
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token")
      // Only redirect to login if we aren't already on login or signup pages to prevent redirect loops
      if (!window.location.pathname.startsWith("/login") && !window.location.pathname.startsWith("/signup")) {
        window.location.href = "/login"
      }
    }
    throw new Error("Unauthorized")
  }
  
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}))
    throw new Error(errData.detail || "An error occurred")
  }
  
  // Return parsed JSON or empty object if response is empty
  const text = await res.text()
  return text ? JSON.parse(text) : {}
}

export async function uploadToS3(url: string, file: File) {
  const res = await fetch(url, {
    method: "PUT",
    body: file,
    headers: {
      "Content-Type": "text/csv",
    },
  })
  if (!res.ok) {
    throw new Error("Failed to upload file directly to storage")
  }
  return true
}

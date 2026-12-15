"use client";

import type { ApiError, FeatureKey } from "@/types";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public feature?: FeatureKey,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export async function apiFetch<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("x-requested-with")) headers.set("x-requested-with", "aurora-fetch");
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(url, { ...init, headers, cache: "no-store" });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (data ?? {}) as Partial<ApiError>;
    throw new ApiClientError(err.error || `Permintaan gagal (${res.status})`, res.status, err.code, err.feature);
  }
  return data as T;
}

export const apiGet = <T = unknown>(url: string) => apiFetch<T>(url, { method: "GET" });
export const apiPost = <T = unknown>(url: string, body?: unknown) =>
  apiFetch<T>(url, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body ?? {}) });
export const apiPut = <T = unknown>(url: string, body?: unknown) =>
  apiFetch<T>(url, { method: "PUT", body: JSON.stringify(body ?? {}) });
export const apiDelete = <T = unknown>(url: string) => apiFetch<T>(url, { method: "DELETE" });

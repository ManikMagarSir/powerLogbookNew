import type {
  AuthBootstrapStatus,
  AuthUser,
  EmployeeSummary,
  InspectionLog,
  LogSummary,
  ShiftType,
} from '../types';

let inMemoryToken: string | null = null;

export function setSessionToken(token: string | null): void {
  inMemoryToken = token;
}

export function getSessionToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const message = typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export async function fetchBootstrapStatus(): Promise<AuthBootstrapStatus> {
  return request<AuthBootstrapStatus>('/api/auth/bootstrap-status');
}

export async function setupAdmin(username: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const data = await request<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setSessionToken(data.token);
  return data;
}

export async function login(username: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const data = await request<{ token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setSessionToken(data.token);
  return data;
}

export async function logout(): Promise<void> {
  try {
    if (inMemoryToken) {
      await request('/api/auth/logout', { method: 'POST' });
    }
  } finally {
    setSessionToken(null);
  }
}

export async function fetchEmployees(): Promise<EmployeeSummary[]> {
  const data = await request<{ employees: EmployeeSummary[] }>('/api/employees');
  return data.employees;
}

export async function createEmployee(input: {
  username: string;
  fullName: string;
  password: string;
}): Promise<EmployeeSummary> {
  const data = await request<{ employee: EmployeeSummary }>('/api/employees', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.employee;
}

export async function deleteEmployee(id: string): Promise<void> {
  await request(`/api/employees/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchLogs(filters?: { date?: string; shift?: ShiftType }): Promise<LogSummary[]> {
  const params = new URLSearchParams();
  if (filters?.date) params.set('date', filters.date);
  if (filters?.shift) params.set('shift', filters.shift);
  const qs = params.toString();
  const data = await request<{ logs: LogSummary[] }>(`/api/logs${qs ? `?${qs}` : ''}`);
  return data.logs;
}

export async function fetchLogDetail(date: string, shift: ShiftType): Promise<InspectionLog | null> {
  const data = await request<{ log: InspectionLog | null }>(
    `/api/logs/${encodeURIComponent(date)}/${encodeURIComponent(shift)}`
  );
  return data.log;
}

export async function saveLog(log: InspectionLog): Promise<{ log: InspectionLog; summary: LogSummary }> {
  return request<{ log: InspectionLog; summary: LogSummary }>(
    `/api/logs/${encodeURIComponent(log.date)}/${encodeURIComponent(log.shift)}`,
    {
      method: 'PUT',
      body: JSON.stringify(log),
    }
  );
}

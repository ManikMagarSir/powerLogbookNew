import type {
  AuthBootstrapStatus,
  AuthUser,
  EmployeeSummary,
  InspectionLog,
  LogSummary,
  PhotoAttachment,
  PreviousShiftBaseline,
  ShiftType,
} from '../types';
import {
  buildServerBaseUrl,
  getActiveServerBaseUrl,
  validateServerConfig,
  type ServerConfig,
} from './serverConfig';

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

  const baseUrl = getActiveServerBaseUrl();
  const fullUrl = `${baseUrl}${url}`;

  const res = await fetch(fullUrl, {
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

export async function testServerConnection(config: ServerConfig): Promise<{ ok: boolean; message: string }> {
  const validationError = validateServerConfig(config);
  if (validationError) {
    return { ok: false, message: validationError };
  }
  const baseUrl = buildServerBaseUrl(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${baseUrl}/api/auth/bootstrap-status`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, message: `Server responded with HTTP ${res.status}.` };
    }
    const data = (await res.json()) as Partial<AuthBootstrapStatus>;
    if (typeof data.adminConfiguredByEnv !== 'boolean') {
      return { ok: false, message: 'Reached a server, but it is not the DC Log API.' };
    }
    return {
      ok: true,
      message: baseUrl ? `Connected to ${baseUrl}` : 'Connected to default server.',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, message: 'Connection timed out after 5 seconds.' };
    }
    return {
      ok: false,
      message: 'Could not reach server. Check IP, port, network, and firewall.',
    };
  } finally {
    clearTimeout(timer);
  }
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

export async function resetEmployeePassword(id: string, password: string): Promise<EmployeeSummary> {
  const data = await request<{ ok: boolean; employee: EmployeeSummary }>(
    `/api/employees/${encodeURIComponent(id)}/password`,
    {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    }
  );
  return data.employee;
}

export async function setEmployeeDisabled(id: string, disabled: boolean): Promise<EmployeeSummary> {
  const data = await request<{ ok: boolean; employee: EmployeeSummary }>(
    `/api/employees/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ disabled }),
    }
  );
  return data.employee;
}

export async function fetchLogs(filters?: { date?: string; shift?: ShiftType }): Promise<LogSummary[]> {
  const params = new URLSearchParams();
  if (filters?.date) params.set('date', filters.date);
  if (filters?.shift) params.set('shift', filters.shift);
  const qs = params.toString();
  const data = await request<{ logs: LogSummary[] }>(`/api/logs${qs ? `?${qs}` : ''}`);
  return data.logs;
}

export async function fetchPreviousShiftBaseline(
  date: string,
  shift: ShiftType
): Promise<PreviousShiftBaseline | null> {
  const params = new URLSearchParams({ date, shift });
  const data = await request<{ baseline: PreviousShiftBaseline | null }>(`/api/logs/previous?${params.toString()}`);
  return data.baseline;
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

export async function verifyLog(
  date: string,
  shift: ShiftType,
  verifiedBy: string,
  verifierSignatureData: string
): Promise<{ log: InspectionLog; summary: LogSummary }> {
  return request<{ log: InspectionLog; summary: LogSummary }>(
    `/api/logs/${encodeURIComponent(date)}/${encodeURIComponent(shift)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ verifiedBy, verifierSignatureData }),
    }
  );
}

export async function fetchAttachments(date: string, shift: ShiftType): Promise<PhotoAttachment[]> {
  const data = await request<{ attachments: PhotoAttachment[] }>(
    `/api/logs/${encodeURIComponent(date)}/${encodeURIComponent(shift)}/attachments`
  );
  return data.attachments;
}

export async function uploadAttachment(input: {
  date: string;
  shift: ShiftType;
  targetType: 'item' | 'escalation';
  targetId: string;
  dataUrl: string;
}): Promise<PhotoAttachment> {
  const data = await request<{ attachment: PhotoAttachment }>('/api/attachments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.attachment;
}

export async function deleteAttachment(id: string): Promise<void> {
  await request(`/api/attachments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export type ServerProtocol = 'http' | 'https';

export interface ServerConfig {
  protocol: ServerProtocol;
  host: string;
  port: string;
}

export const SERVER_CONFIG_STORAGE_KEY = 'tg_dc_log_server_config';

export function getDefaultServerConfig(): ServerConfig {
  return {
    protocol: 'http',
    host: '',
    port: '',
  };
}

export function validateServerConfig(config: ServerConfig): string | null {
  const host = config.host.trim();
  const port = config.port.trim();

  if (config.protocol !== 'http' && config.protocol !== 'https') {
    return 'Protocol must be HTTP or HTTPS.';
  }

  // Empty host means same-origin default (used in web preview / hosted mode)
  if (!host) {
    if (port) {
      return 'Enter a server IP or hostname when specifying a port.';
    }
    return null;
  }

  if (host.includes('://')) {
    return 'Enter only the IP address or hostname (without http:// or https://).';
  }
  if (/[\s/?#@\\]/.test(host)) {
    return 'Enter a valid IP address or hostname without spaces, paths, or credentials.';
  }

  const isBracketedIpv6 = /^\[[0-9a-fA-F:]+\]$/.test(host);
  const isBareHostOrIp = /^[a-zA-Z0-9.-]+$/.test(host) && !host.startsWith('.') && !host.endsWith('.');
  if (!isBracketedIpv6 && !isBareHostOrIp) {
    return 'Invalid server IP address or hostname.';
  }

  if (port) {
    if (!/^\d{1,5}$/.test(port)) {
      return 'Port must be a number between 1 and 65535.';
    }
    const portNum = Number(port);
    if (portNum < 1 || portNum > 65535) {
      return 'Port must be between 1 and 65535.';
    }
  }

  // Sanity-parse using URL API
  try {
    const portPart = port ? `:${port}` : '';
    const parsed = new URL(`${config.protocol}://${host}${portPart}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'Only HTTP and HTTPS servers are supported.';
    }
  } catch {
    return 'Invalid server address.';
  }

  return null;
}

export function buildServerBaseUrl(config: ServerConfig): string {
  const host = config.host.trim();
  if (!host) return '';
  const port = config.port.trim();
  const error = validateServerConfig(config);
  if (error) return '';
  const portPart = port ? `:${port}` : '';
  return `${config.protocol}://${host}${portPart}`;
}

export function loadServerConfig(): ServerConfig {
  if (typeof window === 'undefined') return getDefaultServerConfig();
  try {
    const raw = window.localStorage.getItem(SERVER_CONFIG_STORAGE_KEY);
    if (!raw) return getDefaultServerConfig();
    const parsed = JSON.parse(raw) as Partial<ServerConfig>;
    const candidate: ServerConfig = {
      protocol: parsed.protocol === 'https' ? 'https' : 'http',
      host: typeof parsed.host === 'string' ? parsed.host.trim() : '',
      port: typeof parsed.port === 'string' ? parsed.port.trim() : '',
    };
    if (validateServerConfig(candidate)) {
      return getDefaultServerConfig();
    }
    return candidate;
  } catch {
    return getDefaultServerConfig();
  }
}

export function saveServerConfig(config: ServerConfig): string | null {
  const normalized: ServerConfig = {
    protocol: config.protocol === 'https' ? 'https' : 'http',
    host: config.host.trim(),
    port: config.port.trim(),
  };
  const err = validateServerConfig(normalized);
  if (err) return err;

  if (typeof window !== 'undefined') {
    if (!normalized.host) {
      window.localStorage.removeItem(SERVER_CONFIG_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SERVER_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    }
  }
  return null;
}

export function getActiveServerBaseUrl(): string {
  return buildServerBaseUrl(loadServerConfig());
}

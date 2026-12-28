const DEVICE_ID_KEY = 'cf-device-id';
export const MAX_ACTIVE_DEVICES = 2;

let memoryDeviceId = null;

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getDeviceId() {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 16 && existing.length <= 128) return existing;
    const next = generateId();
    window.localStorage.setItem(DEVICE_ID_KEY, next);
    return next;
  } catch {
    if (!memoryDeviceId) memoryDeviceId = generateId();
    return memoryDeviceId;
  }
}

export function getDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Web browser';
  const ua = navigator.userAgent || '';

  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/CriOS\//.test(ua)) browser = 'Chrome';
  else if (/FxiOS\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua) && !/Chromium\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

  let os = '';
  if (/iPhone/.test(ua)) os = 'iPhone';
  else if (/iPad/.test(ua)) os = 'iPad';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/Windows NT/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  const label = os ? `${browser} on ${os}` : browser;
  return label.slice(0, 120);
}

export function isMissingDeviceRpc(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const text = `${error.message || ''} ${error.details || ''}`;
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist/i.test(text)
  );
}

export async function registerDevice(db) {
  if (!db) return { allowed: true, max_devices: MAX_ACTIVE_DEVICES, unconfigured: true };
  const { data, error } = await db.rpc('register_user_device', {
    p_device_id: getDeviceId(),
    p_label: getDeviceLabel(),
  });
  if (error) {
    if (isMissingDeviceRpc(error)) {
      console.warn(
        '[3dmillionaire] 2-device limit RPC missing; apply supabase/migrations/202612190005_device_session_limit.sql',
      );
      return { allowed: true, max_devices: MAX_ACTIVE_DEVICES, unconfigured: true };
    }
    throw error;
  }
  return {
    allowed: Boolean(data?.allowed),
    reason: data?.reason || null,
    max_devices: Number(data?.max_devices || MAX_ACTIVE_DEVICES),
    active_count: Number(data?.active_count || 0),
    active_devices: Array.isArray(data?.active_devices) ? data.active_devices : [],
  };
}

export async function heartbeatDevice(db) {
  if (!db) return { active: true, unconfigured: true };
  const { data, error } = await db.rpc('heartbeat_user_device', {
    p_device_id: getDeviceId(),
  });
  if (error) {
    if (isMissingDeviceRpc(error)) return { active: true, unconfigured: true };
    throw error;
  }
  return {
    active: Boolean(data?.active),
    reason: data?.reason || null,
    max_devices: Number(data?.max_devices || MAX_ACTIVE_DEVICES),
  };
}

export async function replaceDevice(db, oldDeviceId) {
  if (!db) return { allowed: true, max_devices: MAX_ACTIVE_DEVICES, unconfigured: true };
  const { data, error } = await db.rpc('replace_user_device', {
    p_old_device_id: oldDeviceId,
    p_new_device_id: getDeviceId(),
    p_new_label: getDeviceLabel(),
  });
  if (error) {
    if (isMissingDeviceRpc(error))
      return { allowed: true, max_devices: MAX_ACTIVE_DEVICES, unconfigured: true };
    throw error;
  }
  return {
    allowed: Boolean(data?.allowed),
    reason: data?.reason || null,
    max_devices: Number(data?.max_devices || MAX_ACTIVE_DEVICES),
    active_count: Number(data?.active_count || 0),
    active_devices: Array.isArray(data?.active_devices) ? data.active_devices : [],
  };
}

export async function unregisterDevice(db, deviceId = getDeviceId()) {
  if (!db || !deviceId) return;
  const { error } = await db.rpc('unregister_user_device', {
    p_device_id: deviceId,
  });
  if (error && !isMissingDeviceRpc(error)) throw error;
}

export async function listDevices(db) {
  if (!db) return { devices: [], unconfigured: true };
  const { data, error } = await db.rpc('list_user_devices');
  if (error) {
    if (isMissingDeviceRpc(error)) return { devices: [], unconfigured: true };
    throw error;
  }
  return {
    devices: Array.isArray(data) ? data : [],
    unconfigured: false,
  };
}

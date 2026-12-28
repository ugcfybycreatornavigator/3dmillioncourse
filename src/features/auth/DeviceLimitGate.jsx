import React, { useCallback, useEffect, useState } from 'react';
import {
  MonitorSmartphone,
  Monitor,
  Smartphone,
  Tablet,
  ShieldAlert,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { getDeviceId, listDevices, MAX_ACTIVE_DEVICES, unregisterDevice } from './devices';
import { askConfirm } from '../../components/ConfirmDialog';

function DeviceIcon({ label }) {
  const s = String(label || '');
  if (/iPhone|Android/i.test(s)) return <Smartphone size={18} aria-hidden="true" />;
  if (/iPad/i.test(s)) return <Tablet size={18} aria-hidden="true" />;
  return <Monitor size={18} aria-hidden="true" />;
}

function formatLastActive(iso) {
  if (!iso) return 'Unknown activity';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown activity';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Active just now';
  if (diffSec < 3600) return `Active ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `Active ${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `Active ${Math.floor(diffSec / 86400)}d ago`;
  return `Last active ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function DeviceLimitGate({ devices = [], busyId = '', error = '', onReplace, onCancel }) {
  const busy = Boolean(busyId);
  return (
    <main className="device-gate-shell">
      <section
        className="device-gate-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-gate-title"
      >
        <div className="device-gate-icon" aria-hidden="true">
          <ShieldAlert size={22} />
        </div>
        <div className="device-gate-copy">
          <span className="kicker">DEVICE LIMIT REACHED</span>
          <h1 id="device-gate-title">
            {devices.length || MAX_ACTIVE_DEVICES} of {MAX_ACTIVE_DEVICES} devices active
          </h1>
          <p>
            Your account can be signed in on up to {MAX_ACTIVE_DEVICES} devices at a time. Choose a
            device to sign out so you can continue here.
          </p>
        </div>

        {error && (
          <div className="auth-alert" role="alert">
            {error}
          </div>
        )}

        <div className="device-list" role="list" aria-label="Active devices">
          {devices.length === 0 ? (
            <div className="device-empty">
              No device details returned. Refresh or sign out to try again.
            </div>
          ) : (
            devices.map((device) => {
              const isReplacing = busyId === device.device_id;
              return (
                <div className="device-row" role="listitem" key={device.device_id}>
                  <span className="device-row-icon">
                    <DeviceIcon label={device.label} />
                  </span>
                  <div className="device-row-info">
                    <strong>{device.label || 'Web browser'}</strong>
                    <small>{formatLastActive(device.last_seen_at)}</small>
                  </div>
                  <button
                    type="button"
                    className="btn secondary device-row-btn"
                    disabled={busy}
                    onClick={() => onReplace?.(device.device_id)}
                  >
                    {isReplacing ? 'Switching…' : 'Sign out & continue here'}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="device-gate-foot">
          <button type="button" className="device-cancel-btn" disabled={busy} onClick={onCancel}>
            <LogOut size={15} aria-hidden="true" />
            <span>Cancel & sign out</span>
          </button>
        </div>
      </section>
    </main>
  );
}

export function ActiveDevicesCard({ db, notify = () => {} }) {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(Boolean(db));
  const [unconfigured, setUnconfigured] = useState(false);
  const [error, setError] = useState('');
  const [removingId, setRemovingId] = useState('');
  const currentId = getDeviceId();

  const load = useCallback(async () => {
    if (!db) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await listDevices(db);
      setDevices(res.devices);
      setUnconfigured(res.unconfigured);
    } catch (e) {
      setError('Couldn’t load devices. Use the refresh button to try again.');
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    load();
  }, [load]);

  async function removeDevice(device) {
    if (removingId || device.device_id === currentId) return;
    const ok = await askConfirm({
      title: 'Sign out device?',
      message: `Sign out "${device.label || 'this device'}"? It will be signed out on its next check.`,
      confirmLabel: 'Sign out',
      tone: 'danger',
      icon: 'logout',
    });
    if (!ok) return;
    setRemovingId(device.device_id);
    setError('');
    try {
      await unregisterDevice(db, device.device_id);
      setDevices((old) => old.filter((d) => d.device_id !== device.device_id));
      notify('Device removed. It will be signed out on its next check.');
    } catch (e) {
      setError('Couldn’t remove this device. Please try again.');
    } finally {
      setRemovingId('');
    }
  }

  if (!db) return null;

  return (
    <section className="card device-account-card" aria-labelledby="active-devices-title">
      <div className="device-account-head">
        <div>
          <div className="account-heading">
            <MonitorSmartphone size={20} />
            <h2 id="active-devices-title">Active devices</h2>
            {!loading && !error && !unconfigured && (
              <span>
                {devices.length} / {MAX_ACTIVE_DEVICES}
              </span>
            )}
          </div>
          <p>Stay signed in on up to {MAX_ACTIVE_DEVICES} devices at once.</p>
        </div>
        <button
          type="button"
          className="iconbtn"
          onClick={load}
          disabled={loading || !!removingId}
          aria-label="Refresh active devices"
          title="Refresh devices"
        >
          <RefreshCw size={16} className={loading ? 'cf-spin' : ''} />
        </button>
      </div>

      {error && (
        <div className="auth-alert" role="alert">
          {error}
        </div>
      )}

      {error && !devices.length ? null : unconfigured ? (
        <div className="device-empty">Device information is temporarily unavailable.</div>
      ) : loading && devices.length === 0 ? (
        <div className="device-empty">Loading active devices…</div>
      ) : devices.length === 0 ? (
        <div className="device-empty">No active devices recorded yet.</div>
      ) : (
        <div className="device-list" role="list" aria-label="Signed-in devices">
          {devices.map((device) => {
            const isCurrent = device.device_id === currentId;
            return (
              <div className="device-row" role="listitem" key={device.device_id}>
                <span className="device-row-icon">
                  <DeviceIcon label={device.label} />
                </span>
                <div className="device-row-info">
                  <div className="device-row-title">
                    <strong>{device.label || 'Web browser'}</strong>
                    {isCurrent && <span className="device-badge">This device</span>}
                  </div>
                  <small>{formatLastActive(device.last_seen_at)}</small>
                </div>
                {!isCurrent && (
                  <button
                    type="button"
                    className="btn secondary device-row-btn device-remove-btn"
                    disabled={loading || !!removingId}
                    onClick={() => removeDevice(device)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>{removingId === device.device_id ? 'Removing…' : 'Remove'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

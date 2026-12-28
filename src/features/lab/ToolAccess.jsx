import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Lock, Unlock } from 'lucide-react';
import { db, demo } from '../../lib';
import './tool-access.css';

const Access = createContext(null);
const demoKey = 'demo-tool-access';
export const useToolAccess = () => useContext(Access);

export function ToolAccessProvider({ children }) {
  const { pathname } = useLocation();
  // A previous page's snapshot must never authorize a newly opened tool.
  const [snapshot, setSnapshot] = useState(null);
  const rows = snapshot?.path === pathname ? snapshot.rows : null;
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState('');
  const [message, setMessage] = useState('');
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++version.current;
    try {
      let data;
      if (demo) data = JSON.parse(localStorage.getItem(demoKey) || '[]');
      else {
        const result = await db.from('tool_access').select('tool_id,enabled');
        if (result.error || !result.data?.length) throw Error();
        data = result.data;
      }
      if (request === version.current) {
        setSnapshot({ path: pathname, rows: data });
        setFailed(false);
      }
    } catch {
      if (request === version.current) {
        setSnapshot({ path: pathname, rows: [] });
        setFailed(true);
      }
    }
  }, [pathname]);
  useEffect(() => {
    const check = () => {
      if (!document.hidden) refresh();
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('storage', check);
    const timer = /^\/(app\/)?tools(\/|$)|^\/admin(\/|$)/i.test(pathname)
      ? setInterval(check, 30000)
      : null;
    return () => {
      ++version.current;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('storage', check);
    };
  }, [pathname, refresh]);
  const enabled = (id) => !!rows?.some((row) => row.tool_id === id && row.enabled === true);
  async function toggle({ id, name }) {
    if (pending || failed || !rows) return;
    const next = !enabled(id);
    setPending(id);
    setMessage('');
    try {
      const row = { tool_id: id, enabled: next };
      if (demo) {
        localStorage.setItem(
          demoKey,
          JSON.stringify([...rows.filter((r) => r.tool_id !== id), row]),
        );
      } else {
        const result = await db
          .from('tool_access')
          .update({ enabled: next })
          .eq('tool_id', id)
          .eq('enabled', !next)
          .select('tool_id,enabled')
          .single();
        if (result.error || result.data?.enabled !== next) throw Error();
      }
      setMessage(name + (next ? ' is now available.' : ' is now locked.'));
    } catch {
      setMessage('Change could not be saved. Check the current status and try again.');
    } finally {
      if (window.location.pathname === pathname) await refresh();
      setPending('');
    }
  }
  return (
    <Access.Provider
      value={{ enabled, loading: rows === null, failed, refresh, toggle, pending, message }}
    >
      {children}
    </Access.Provider>
  );
}

export function ToolStatus({ id }) {
  const { enabled, loading } = useToolAccess();
  return loading || enabled(id) ? null : (
    <Lock className="tool-lock" size={14} aria-label="Locked" />
  );
}

export function ToolGate({ id, children }) {
  const { enabled, loading, failed, refresh } = useToolAccess();
  const { pathname } = useLocation();
  if (enabled(id)) return children;
  if (loading)
    return (
      <p role="status" className="tool-wait">
        Checking access…
      </p>
    );
  return (
    <section className="tool-closed">
      <Lock size={24} />
      <h2>{failed ? 'Unable to check access' : 'This tool is locked'}</h2>
      <p>
        {failed
          ? 'Check your connection and try again.'
          : 'Your instructor hasn’t opened this tool yet.'}
      </p>
      {failed && (
        <button className="btn secondary" onClick={refresh}>
          Retry
        </button>
      )}
      <Link to={pathname.startsWith('/app/') ? '/app/tools' : '/tools'}>View all tools</Link>
    </section>
  );
}

export function ToolAdmin({ tools }) {
  const { enabled, loading, failed, refresh, toggle, pending, message } = useToolAccess();
  const count = tools.filter((t) => enabled(t.id)).length;
  return (
    <section className="tool-admin">
      <h1>3D tool access</h1>
      <p>
        Unlock a tool for everyone, including visitors without an account. Lock it again to close
        access.
      </p>
      {loading ? (
        <p role="status">Checking access…</p>
      ) : failed ? (
        <p role="alert">
          Couldn’t load tool settings.{' '}
          <button className="btn secondary" onClick={refresh}>
            Retry
          </button>
        </p>
      ) : (
        <div className="card">
          <div className="tool-count">
            {count} of {tools.length} available
          </div>
          {tools.map((tool) => {
            const { id, name, icon: Icon } = tool;
            const open = enabled(id);
            return (
              <div className="tool-row" key={id}>
                <Icon size={20} aria-hidden="true" />
                <div>
                  <strong>{name}</strong>
                  <small>{open ? 'Available to everyone' : 'Locked'}</small>
                </div>
                <button
                  className={'btn ' + (open ? 'secondary' : '')}
                  disabled={!!pending}
                  aria-label={(open ? 'Lock ' : 'Unlock ') + name}
                  onClick={() => toggle(tool)}
                >
                  {open ? <Lock size={15} /> : <Unlock size={15} />}
                  {pending === id ? 'Saving…' : open ? 'Lock' : 'Unlock'}
                </button>
              </div>
            );
          })}
        </div>
      )}
      <p role="status">{message}</p>
    </section>
  );
}

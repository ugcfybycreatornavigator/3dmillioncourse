import React, { useEffect, useRef, useState } from 'react';
import { money } from '../../lib';
import { pay } from '../../Hosted';

export interface EnrollCourse {
  id: string;
  title: string;
  price: number;
  published: boolean;
}

interface EnrollmentFormModalProps {
  isOpen: boolean;
  course: EnrollCourse | null;
  onClose: () => void;
}



interface ResizableIframe extends HTMLIFrameElement {
  iframeResizer?: { disconnect?: () => void };
}

declare global {
  interface Window {
    initDeftform?: (index?: number) => void;
  }
}

const DEFAULT_DEFTFORM_ID = 'e3fe7f1c-0d7b-4dbc-9ad9-464929d86c83';
const DEFTFORM_SCRIPT_ID = 'deftform-embed-script';
const DEFTFORM_SCRIPT_SRC = 'https://cdn.deftform.com/embed.js';

function getDirectFormUrl(formId: string, embedded: boolean): string {
  const base = `https://share.deftform.com/${encodeURIComponent(formId)}`;
  if (!embedded) return base;
  const parentUrl = encodeURIComponent(window.location.href);
  const parentReferrer = encodeURIComponent(document.referrer || '');
  return `${base}?embed=1&align=center&parentUrl=${parentUrl}&parentReferrer=${parentReferrer}`;
}

export function EnrollmentFormModal({ isOpen, course, onClose }: EnrollmentFormModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(false);
  const [iframeReady, setIframeReady] = useState(false);
  const [shouldWarm, setShouldWarm] = useState(false);
  const [actionError, setActionError] = useState('');
  const formId = (import.meta.env.VITE_DEFTFORM_ID?.trim() || DEFAULT_DEFTFORM_ID).replace(/[^a-zA-Z0-9-]/g, '');
  const shareUrl = getDirectFormUrl(formId, false);

  useEffect(() => {
    if (!isOpen) return;
    function submitted(event: MessageEvent) {
      const frame = hostRef.current?.querySelector('iframe');
      if (event.origin !== window.location.origin || !frame?.contentWindow ||
          event.source !== frame.contentWindow || event.data !== 'enrollment:submitted') return;
      window.location.assign('/payment/start');
    }
    window.addEventListener('message', submitted);
    return () => window.removeEventListener('message', submitted);
  }, [isOpen]);

  useEffect(() => {
    if (shouldWarm) return;
    if (isOpen) {
      setShouldWarm(true);
      return;
    }
    const startWarm = () => setShouldWarm(true);
    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(startWarm, { timeout: 1200 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timerId = window.setTimeout(startWarm, 600);
    return () => window.clearTimeout(timerId);
  }, [isOpen, shouldWarm]);

  useEffect(() => {
    if (!shouldWarm || mountedRef.current) return;
    const host = hostRef.current;
    if (!host) return;
    mountedRef.current = true;
    const embed = document.createElement('div');
    embed.className = 'deftform';
    embed.setAttribute('data-form-id', formId);
    embed.setAttribute('data-form-align', 'center');
    host.replaceChildren(embed);
    const observer = new MutationObserver(() => {
      const frame = embed.querySelector('iframe');
      if (frame) {
        frame.title = 'Course enrollment form';
        frame.addEventListener('load', () => setIframeReady(true), { once: true });
        observer.disconnect();
      }
    });
    observer.observe(embed, {childList: true, subtree: true});
    function mountDirectIframe() {
      if (embed.querySelector('iframe')) return;
      const frame = document.createElement('iframe');
      frame.src = getDirectFormUrl(formId, true);
      frame.height = '520';
      embed.appendChild(frame);
    }
    function onScriptLoad() {
      if (!window.initDeftform || embed.querySelector('iframe')) return;
      const index = Array.from(document.getElementsByClassName('deftform')).indexOf(embed);
      if (index >= 0) window.initDeftform(index);
    }
    let scriptEl = document.getElementById(DEFTFORM_SCRIPT_ID) as HTMLScriptElement | null;
    if (window.initDeftform) onScriptLoad();
    else {
      const script = scriptEl || document.createElement('script');
      script.addEventListener('load', onScriptLoad);
      script.addEventListener('error', mountDirectIframe);
      if (!scriptEl) {
        script.id = DEFTFORM_SCRIPT_ID;
        script.src = DEFTFORM_SCRIPT_SRC;
        script.async = true;
        document.head.appendChild(script);
        scriptEl = script;
      }
    }
    const timer = window.setTimeout(() => {
      if (!embed.querySelector('iframe')) mountDirectIframe();
      else setIframeReady(true);
    }, 2200);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      scriptEl?.removeEventListener('load', onScriptLoad);
      scriptEl?.removeEventListener('error', mountDirectIframe);
      const frame = host.querySelector('iframe') as ResizableIframe | null;
      frame?.iframeResizer?.disconnect?.();
      host.replaceChildren();
      mountedRef.current = false;
    };
  }, [shouldWarm, formId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      setActionError('');
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) dialog.close();
  }, [isOpen]);

  return (
    <dialog ref={dialogRef} className="sw5-native-dialog sw5-enroll-dialog sw5-deftform-dialog"
      aria-labelledby="sw5-enroll-title" onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="sw5-enroll-head">
        <div>
          <span className="sw5-enroll-kicker">STEP 1 OF 2 · ENROLLMENT FORM</span>
          <h2 id="sw5-enroll-title">{course?.title || '3D Printing Millionaire'}</h2>
        </div>
        <button type="button" className="sw5-modal-close" aria-label="Close enrollment form" onClick={onClose}>×</button>
      </div>
      {course && <div className="sw5-enroll-summary"><span>Course access</span><strong>{money(course.price)}</strong></div>}
      <div className={'sw5-deftform-frame' + (iframeReady ? ' is-ready' : '')}>
        {!iframeReady && <div className="sw5-deftform-skeleton" aria-hidden="true">
          <span className="lbl"/><span className="fld"/><span className="lbl"/><span className="fld"/>
          <span className="lbl"/><span className="fld"/><span className="cta"/>
        </div>}
        <div className="sw5-deftform-host" ref={hostRef}/>
      </div>
      {actionError && <p role="alert" className="sw5-enroll-error">{actionError}</p>}
      <p className="sw5-enroll-note">
        <a className="sw5-enroll-inline-link" href={shareUrl} target="_blank" rel="noopener noreferrer">Open form in a new tab ↗</a>
        {course && <> · <button type="button" className="sw5-enroll-inline-link" onClick={() => {
          try { pay(course); } catch (e) { setActionError(e instanceof Error ? e.message : 'Payment unavailable'); }
        }}>Already submitted? Open Razorpay ↗</button></>}
      </p>
    </dialog>
  );
}

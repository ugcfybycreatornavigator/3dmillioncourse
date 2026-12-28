import { useEffect, useRef } from 'react';

const pixelId = '1114141651676309';
const workshopPixelId = '1158226827130720';
const purchaseKey = '3dmillionaire:meta-purchase';
const workshopLeadKey = '3dmillionaire:meta-workshop-lead';
let ready;
const initialized = new Set();
let purchaseSent = false;
let workshopLeadSent = false;

function ensureScript() {
  if (!ready) {
    if (!window.fbq) {
      const fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      fbq.queue = [];
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      window.fbq = fbq;
      window._fbq ||= fbq;
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      ready = new Promise((resolve) => {
        script.onload = script.onerror = resolve;
      });
      document.head.appendChild(script);
    } else {
      ready = Promise.resolve();
    }
  }
  return window.fbq;
}

function pixel(id = pixelId) {
  const fbq = ensureScript();
  if (!initialized.has(id)) {
    fbq('init', id);
    initialized.add(id);
  }
  return fbq;
}

function trackSingle(id, event, params) {
  const fbq = pixel(id);
  if (params) fbq('trackSingle', id, event, params);
  else fbq('trackSingle', id, event);
}

function trackOnce(id, event, storageKey, sentFlag, setSent, params) {
  const paymentId = new URLSearchParams(location.search).get('razorpay_payment_id');
  const key = /^pay_[a-zA-Z0-9]+$/.test(paymentId) ? storageKey + ':' + paymentId : storageKey;
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    /* Storage disabled */
  }
  if (sentFlag && key === storageKey) return;
  trackSingle(id, event, params);
  setSent(true);
  try {
    sessionStorage.setItem(key, '1');
    sessionStorage.setItem(storageKey, '1');
  } catch {
    /* Storage disabled */
  }
}

export function trackPage(page) {
  try {
    if (page === 'workshop') {
      trackSingle(workshopPixelId, 'PageView');
      return;
    }
    if (page === 'workshop-thanks') {
      trackOnce(workshopPixelId, 'Lead', workshopLeadKey, workshopLeadSent, (v) => {
        workshopLeadSent = v;
      });
      return;
    }
    trackSingle(pixelId, 'PageView');
    if (page === 'checkout') {
      purchaseSent = false;
      workshopLeadSent = false;
      try {
        sessionStorage.removeItem(purchaseKey);
        sessionStorage.removeItem(workshopLeadKey);
      } catch {
        /* Storage disabled */
      }
      trackSingle(pixelId, 'InitiateCheckout');
    } else if (page === 'thanks') {
      // A return-page conversion is not proof of payment or course entitlement.
      trackOnce(
        pixelId,
        'Purchase',
        purchaseKey,
        purchaseSent,
        (v) => {
          purchaseSent = v;
        },
        { value: 5000, currency: 'INR' },
      );
    }
  } catch {
    /* Analytics must never block enrollment. */
  }
}

export function useMetaPage(page) {
  const lastPage = useRef(null);
  useEffect(() => {
    if (page && lastPage.current !== page) trackPage(page);
    lastPage.current = page;
  }, [page]);
}

export function openCheckout(url, replace = false) {
  trackPage('checkout');
  // Give queued events time to dispatch, even on a cold navigation.
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  Promise.race([Promise.resolve(ready).then(() => wait(250)), wait(1500)]).then(() =>
    replace ? location.replace(url) : location.assign(url),
  );
}

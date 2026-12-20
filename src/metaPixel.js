import { useEffect, useRef } from 'react';

const pixelId = '1114141651676309';
const purchaseKey = '3dmillionaire:meta-purchase';
let ready;
let purchaseSent = false;

function pixel() {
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
      ready = new Promise(resolve => {
        script.onload = script.onerror = resolve;
      });
      document.head.appendChild(script);
    } else {
      ready = Promise.resolve();
    }
    window.fbq('init', pixelId);
  }
  return window.fbq;
}

export function trackPage(page) {
  try {
    const fbq = pixel();
    fbq('track', 'PageView');
    if (page === 'checkout') {
      purchaseSent = false;
      try { sessionStorage.removeItem(purchaseKey); } catch { /* Storage disabled */ }
      fbq('track', 'InitiateCheckout');
    } else if (page === 'thanks') {
      // A return-page conversion is not proof of payment or course entitlement.
      const id = new URLSearchParams(location.search).get('razorpay_payment_id');
      const key = /^pay_[a-zA-Z0-9]+$/.test(id) ? purchaseKey + ':' + id : purchaseKey;
      try { if (sessionStorage.getItem(key)) return; } catch { /* Storage disabled */ }
      if (purchaseSent && key === purchaseKey) return;
      fbq('track', 'Purchase', { value: 5000, currency: 'INR' });
      purchaseSent = true;
      try {
        sessionStorage.setItem(key, '1');
        sessionStorage.setItem(purchaseKey, '1');
      } catch { /* Storage disabled */ }
    }
  } catch { /* Analytics must never block enrollment. */ }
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
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  Promise.race([Promise.resolve(ready).then(() => wait(250)), wait(1500)])
    .then(() => replace ? location.replace(url) : location.assign(url));
}

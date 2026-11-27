/**
 * Client-side Developer Tools deterrence for SodaCraftTamil Attendance Portal.
 * Blocks DevTools keyboard shortcuts, disables inspect context menus outside form inputs,
 * silences debug console output in production, and displays a non-destructive shield
 * if docked DevTools is detected on a top-level browser window.
 */

const SHIELD_ID = 'sct-devtools-shield';
let initialized = false;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function showDevToolsShield(): void {
  if (document.getElementById(SHIELD_ID)) return;
  const overlay = document.createElement('div');
  overlay.id = SHIELD_ID;
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'background:linear-gradient(135deg,#520f18 0%,#7c1826 55%,#3b0910 100%)',
    'color:#ffffff',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'text-align:center',
    'padding:24px',
    'font-family:"Plus Jakarta Sans",system-ui,sans-serif',
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'max-width:440px',
    'width:100%',
    'background:rgba(255,255,255,0.08)',
    'border:1px solid rgba(255,255,255,0.22)',
    'border-radius:24px',
    'padding:32px 28px',
    'box-shadow:0 24px 48px rgba(0,0,0,0.4)',
  ].join(';');

  const title = document.createElement('h2');
  title.textContent = 'Developer Tools Disabled';
  title.style.cssText =
    'margin:0 0 10px 0;font-size:22px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;';

  const body = document.createElement('p');
  body.textContent =
    'Developer Tools are disabled on this portal. Please close Developer Tools to continue using SodaCraftTamil Live Attendance.';
  body.style.cssText =
    'margin:0;font-size:14px;line-height:1.6;color:rgba(255,245,245,0.88);';

  card.appendChild(title);
  card.appendChild(body);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

function hideDevToolsShield(): void {
  const existing = document.getElementById(SHIELD_ID);
  if (existing) {
    existing.remove();
  }
}

export function initDevToolsProtection(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // 1. Block right-click context menu (preserve copy/paste inside text inputs)
  window.addEventListener(
    'contextmenu',
    (event) => {
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
    },
    true
  );

  // 2. Block common DevTools & source-view keyboard shortcuts
  window.addEventListener(
    'keydown',
    (event) => {
      const key = event.key.toLowerCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;

      const isF12 = event.key === 'F12' || event.keyCode === 123;
      const isInspectCombo =
        ctrlOrMeta &&
        event.shiftKey &&
        (key === 'i' || key === 'j' || key === 'c' || key === 'k');
      const isMacAltCombo =
        event.metaKey &&
        event.altKey &&
        (key === 'i' || key === 'j' || key === 'c' || key === 'u');
      const isViewSourceOrSave =
        ctrlOrMeta && !event.shiftKey && (key === 'u' || key === 's');

      if (isF12 || isInspectCombo || isMacAltCombo || isViewSourceOrSave) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true
  );

  // 3. Detect docked DevTools on top-level windows (skipped inside preview iframes to avoid false positives)
  let isTopWindow = false;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }

  if (isTopWindow) {
    const THRESHOLD_PX = 170;
    const checkDockedDevTools = () => {
      const widthDiff = window.outerWidth - window.innerWidth;
      const heightDiff = window.outerHeight - window.innerHeight;
      const zoomRatio = window.devicePixelRatio || 1;
      const likelyDocked =
        zoomRatio > 0 &&
        (widthDiff > THRESHOLD_PX || heightDiff > THRESHOLD_PX) &&
        window.outerWidth > 0 &&
        window.outerHeight > 0;

      if (likelyDocked) {
        showDevToolsShield();
      } else {
        hideDevToolsShield();
      }
    };

    window.addEventListener('resize', checkDockedDevTools);
    window.setInterval(checkDockedDevTools, 1200);
    checkDockedDevTools();
  }

  // 4. Silence non-critical console output in production builds
  if (import.meta.env.PROD) {
    const noop = () => undefined;
    try {
      console.log = noop;
      console.debug = noop;
      console.info = noop;
      console.table = noop;
    } catch {
      // Ignore read-only console environments
    }
  }
}

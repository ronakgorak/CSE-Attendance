// src/components/InstallAppBanner.jsx
import { useEffect, useState } from "react";
import { Download, X, Share } from "lucide-react";

const DISMISS_KEY = "installBannerDismissed";

function isIos() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function isStandalone() {
  // Already installed / running as an app, not a browser tab
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISS_KEY) === "1"
  );

  useEffect(() => {
    if (isStandalone()) return;

    // Android / desktop Chrome, Edge, etc. fire this event when the app
    // is installable. iOS Safari never fires it — there's no API for
    // triggering the install prompt there, so we show manual instructions
    // instead.
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);

    if (isIos()) {
      setShowIosHint(true);
    }

    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const dismiss = () => {
    setDismissed(true);
    sessionStorage.setItem(DISMISS_KEY, "1");
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  if (dismissed || isStandalone()) return null;
  if (!deferredPrompt && !showIosHint) return null;

  return (
    <div style={styles.banner} className="fade-in-up">
      <div style={styles.left}>
        <Download size={18} color="var(--forest)" />
        {deferredPrompt ? (
          <span>Install Roll Call as an app for faster, one-tap access.</span>
        ) : (
          <span>
            Install this app: tap <Share size={13} style={{ verticalAlign: "-2px" }} /> Share, then
            "Add to Home Screen".
          </span>
        )}
      </div>
      <div style={styles.right}>
        {deferredPrompt && (
          <button style={styles.installBtn} className="hover-lift" onClick={handleInstall}>
            Install
          </button>
        )}
        <button style={styles.dismissBtn} onClick={dismiss} aria-label="Dismiss">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

const styles = {
  banner: {
    position: "sticky",
    top: 0,
    zIndex: 50,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "0.8rem",
    background: "var(--forest-tint)",
    borderBottom: "1px solid var(--line)",
    padding: "0.6rem 1rem",
    margin: 0,
    fontSize: "0.85rem",
    color: "var(--ink)",
  },
  left: { display: "flex", alignItems: "center", gap: "0.5rem" },
  right: { display: "flex", alignItems: "center", gap: "0.5rem" },
  installBtn: {
    background: "var(--forest)",
    color: "var(--paper)",
    border: "none",
    padding: "0.4rem 0.8rem",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "0.8rem",
    fontWeight: 600,
  },
  dismissBtn: {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    color: "var(--ink-soft)",
    display: "flex",
    padding: "0.2rem",
  },
};

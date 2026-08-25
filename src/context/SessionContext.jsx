// src/context/SessionContext.jsx
import { createContext, useContext, useEffect, useState } from "react";
import { checkSectionPin } from "../firestoreHelpers";

const SessionContext = createContext(null);
const STORAGE_KEY = "cr_session_section";

export function SessionProvider({ children }) {
  const [sectionId, setSectionId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from sessionStorage on load (so refreshing the page
  // doesn't log you out). Unlike localStorage, sessionStorage is cleared
  // automatically when the tab or browser closes — so a CR doesn't stay
  // logged in forever on a shared or borrowed device. We trust the saved
  // value here — it was already validated with a PIN at login time.
  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      setSectionId(saved);
    }
    setLoading(false);
  }, []);

  // Async because custom (self-registered) sections' PINs live in Firestore,
  // not in the static sectionPins.js file.
  const login = async (sectionId, pin) => {
    const ok = await checkSectionPin(sectionId, pin);
    if (ok) {
      sessionStorage.setItem(STORAGE_KEY, sectionId);
      setSectionId(sectionId);
      return true;
    }
    return false;
  };

  const logout = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setSectionId(null);
  };

  return (
    <SessionContext.Provider value={{ sectionId, loading, login, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}

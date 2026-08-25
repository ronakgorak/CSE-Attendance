// src/pages/Login.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSession } from "../context/SessionContext";
import { SECTION_IDS, SECTIONS } from "../data/sections";
import { getCustomSections, registerCustomSection } from "../firestoreHelpers";
import RollCallIllustration from "../components/RollCallIllustration";
import { Calendar, Building2, Users, Lock, ArrowRight, GraduationCap, CheckCircle2 } from "lucide-react";

export default function Login() {
  const [role, setRole] = useState("cr"); // "cr" | "faculty"
  const [customSections, setCustomSections] = useState([]);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const { login } = useSession();
  const navigate = useNavigate();

  // Registration panel state
  const [showRegister, setShowRegister] = useState(false);
  const [regYear, setRegYear] = useState("");
  const [regDept, setRegDept] = useState("");
  const [regDivision, setRegDivision] = useState("");
  const [regPin, setRegPin] = useState("");
  const [regPinConfirm, setRegPinConfirm] = useState("");
  const [regMsg, setRegMsg] = useState("");
  const [registering, setRegistering] = useState(false);

  const loadCustomSections = () => {
    getCustomSections().then(setCustomSections);
  };

  useEffect(() => {
    loadCustomSections();
  }, []);

  // Combine built-in sections with any self-registered ones.
  const allSections = useMemo(
    () => [
      ...SECTION_IDS.map((id) => ({ id, label: SECTIONS[id].label })),
      ...customSections.map((s) => ({ id: s.id, label: s.label })),
    ],
    [customSections]
  );

  // Build a Year -> Department -> [Divisions] tree from every section ID,
  // assuming the "YEAR-DEPT-DIVISION" naming convention (e.g. III-CSE-A).
  const tree = useMemo(() => {
    const t = {};
    allSections.forEach(({ id }) => {
      const parts = id.split("-");
      if (parts.length !== 3) return;
      const [year, dept, division] = parts;
      t[year] = t[year] || {};
      t[year][dept] = t[year][dept] || [];
      if (!t[year][dept].includes(division)) t[year][dept].push(division);
    });
    return t;
  }, [allSections]);

  const years = Object.keys(tree).sort();
  const [year, setYear] = useState("");
  const depts = year ? Object.keys(tree[year] || {}).sort() : [];
  const [dept, setDept] = useState("");
  const divisions = year && dept ? [...(tree[year]?.[dept] || [])].sort() : [];
  const [division, setDivision] = useState("");

  // Keep selections valid as the tree loads in (years first render empty
  // until custom sections arrive) and whenever a parent selection changes.
  useEffect(() => {
    if (years.length && !years.includes(year)) setYear(years[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years.join(",")]);

  useEffect(() => {
    if (depts.length && !depts.includes(dept)) setDept(depts[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, depts.join(",")]);

  useEffect(() => {
    if (divisions.length && !divisions.includes(division)) setDivision(divisions[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, dept, divisions.join(",")]);

  const sectionId = year && dept && division ? `${year}-${dept}-${division}` : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!sectionId) {
      setError("Please select a year, department and section.");
      return;
    }
    setLoggingIn(true);
    const ok = await login(sectionId, pin);
    setLoggingIn(false);
    if (ok) {
      navigate("/dashboard");
    } else {
      setError("Incorrect PIN for that section. Please try again.");
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegMsg("");

    const y = regYear.trim().toUpperCase();
    const d = regDept.trim().toUpperCase();
    const div = regDivision.trim().toUpperCase();

    if (!y || !d || !div || !regPin) {
      setRegMsg("Fill in year, department, division and a PIN.");
      return;
    }
    if (regPin.length < 4) {
      setRegMsg("PIN should be at least 4 characters.");
      return;
    }
    if (regPin !== regPinConfirm) {
      setRegMsg("PINs don't match.");
      return;
    }

    const newId = `${y}-${d}-${div}`;
    const alreadyExists = allSections.some((s) => s.id === newId);
    if (alreadyExists) {
      setRegMsg(`${newId} already exists. Pick a different division or department.`);
      return;
    }

    setRegistering(true);
    try {
      const label = `${y} ${d} ${div}`;
      await registerCustomSection(newId, label, regPin);
      setRegMsg(`${label} created! You can log in with it now.`);
      setRegYear("");
      setRegDept("");
      setRegDivision("");
      setRegPin("");
      setRegPinConfirm("");
      loadCustomSections();
      setYear(y);
      setDept(d);
      setDivision(div);
    } catch (err) {
      console.error(err);
      setRegMsg("Couldn't register that section. Please try again.");
    } finally {
      setRegistering(false);
    }
  };

  const handleContinueAsFaculty = () => {
    if (!year || !dept) {
      setError("Please select a year and department.");
      return;
    }
    navigate(`/faculty?year=${encodeURIComponent(year)}&dept=${encodeURIComponent(dept)}`);
  };

  const features = ["Fast Attendance", "Analytics Dashboard", "Firebase Cloud Sync", "PDF & Excel Reports"];

  return (
    <div style={styles.wrapper} className="login-wrapper">
      <div className="login-mobile-brand" style={styles.mobileBrand}>
        <GraduationCap size={26} color={styles.forest} />
        <div>
          <div style={styles.mobileBrandTitle}>Roll Call</div>
          <div style={styles.mobileBrandSub}>Smart Attendance Management System</div>
        </div>
      </div>

      <div style={styles.layout}>
        <div className="login-illustration-panel" style={styles.leftPanel}>
          <RollCallIllustration width={280} />

          <div style={styles.brandRow}>
            <GraduationCap size={34} color={styles.forest} />
            <h1 style={styles.brandTitle}>Roll Call</h1>
          </div>
          <p style={styles.brandSubtitle}>Smart Attendance Management System</p>

          <div style={styles.featureList}>
            {features.map((f) => (
              <div key={f} style={styles.featureRow}>
                <CheckCircle2 size={18} color={styles.forest} />
                <span>{f}</span>
              </div>
            ))}
          </div>

          <div style={styles.footer}>
            <p style={{ margin: 0, fontWeight: 700, color: styles.forest }}>Version 1.0</p>
            <p style={{ margin: "0.2rem 0 0" }}>
              Developed by <strong>Ronak Gorak</strong>
            </p>
            <p style={{ margin: "0.15rem 0 0", opacity: 0.7 }}>
              B.Tech CSE &middot; Attendance Management System
            </p>
          </div>
        </div>

        <form style={styles.card} className="fade-in-up" onSubmit={role === "cr" ? handleSubmit : (e) => e.preventDefault()}>
          <div style={styles.roleToggle}>
            <button
              type="button"
              style={{ ...styles.roleBtn, ...(role === "cr" ? styles.roleBtnActive : {}) }}
              onClick={() => { setRole("cr"); setError(""); }}
            >
              Class Representative
            </button>
            <button
              type="button"
              style={{ ...styles.roleBtn, ...(role === "faculty" ? styles.roleBtnActive : {}) }}
              onClick={() => { setRole("faculty"); setError(""); }}
            >
              Faculty
            </button>
          </div>

          {role === "cr" ? (
            <>
              <h2 style={styles.welcome}>Welcome Back</h2>
              <p style={styles.welcomeSub}>Sign In &rarr; as Class Representative</p>

              {error && <div style={styles.error}>{error}</div>}

              <label style={styles.label}>
                <Calendar size={14} /> Year
              </label>
              <select style={styles.input} value={year} onChange={(e) => setYear(e.target.value)}>
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>

              <label style={styles.label}>
                <Building2 size={14} /> Department
              </label>
              <select style={styles.input} value={dept} onChange={(e) => setDept(e.target.value)}>
                {depts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <label style={styles.label}>
                <Users size={14} /> Section
              </label>
              <select style={styles.input} value={division} onChange={(e) => setDivision(e.target.value)}>
                {divisions.map((div) => (
                  <option key={div} value={div}>{div}</option>
                ))}
              </select>

              <label style={styles.label}>
                <Lock size={14} /> PIN
              </label>
              <input
                style={styles.input}
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                required
              />

              <button style={styles.button} className="hover-lift" type="submit" disabled={loggingIn}>
                {loggingIn ? "Signing in..." : "Sign In"} <ArrowRight size={17} />
              </button>

              <button
                type="button"
                className="hover-lift"
                style={styles.registerToggle}
                onClick={() => setShowRegister((s) => !s)}
              >
                {showRegister ? "Cancel" : "+ Register new year / department"}
              </button>

              {showRegister && (
                <div style={styles.registerPanel} className="fade-in-up">
                  <p style={styles.registerHint}>
                    Setting up attendance for a section that doesn't exist yet? Create
                    it here — it'll immediately appear in the dropdowns above.
                  </p>

                  {regMsg && <div style={styles.regMsg}>{regMsg}</div>}

                  <label style={styles.label}>Year (e.g. IV)</label>
                  <input
                    style={styles.input}
                    value={regYear}
                    onChange={(e) => setRegYear(e.target.value)}
                    placeholder="IV"
                  />

                  <label style={styles.label}>Department (e.g. ECE)</label>
                  <input
                    style={styles.input}
                    value={regDept}
                    onChange={(e) => setRegDept(e.target.value)}
                    placeholder="ECE"
                  />

                  <label style={styles.label}>Division (e.g. A)</label>
                  <input
                    style={styles.input}
                    value={regDivision}
                    onChange={(e) => setRegDivision(e.target.value)}
                    placeholder="A"
                  />

                  <label style={styles.label}>Set a PIN</label>
                  <input
                    style={styles.input}
                    type="password"
                    inputMode="numeric"
                    value={regPin}
                    onChange={(e) => setRegPin(e.target.value)}
                    placeholder="••••"
                  />

                  <label style={styles.label}>Confirm PIN</label>
                  <input
                    style={styles.input}
                    type="password"
                    inputMode="numeric"
                    value={regPinConfirm}
                    onChange={(e) => setRegPinConfirm(e.target.value)}
                    placeholder="••••"
                  />

                  <button
                    type="button"
                    className="hover-lift"
                    style={styles.button}
                    onClick={handleRegister}
                    disabled={registering}
                  >
                    {registering ? "Creating..." : "Create Section"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <h2 style={styles.welcome}>Faculty Access</h2>
              <p style={styles.welcomeSub}>View attendance — no account needed</p>

              {error && <div style={styles.error}>{error}</div>}

              <label style={styles.label}>
                <Calendar size={14} /> Year
              </label>
              <select style={styles.input} value={year} onChange={(e) => setYear(e.target.value)}>
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>

              <label style={styles.label}>
                <Building2 size={14} /> Department
              </label>
              <select style={styles.input} value={dept} onChange={(e) => setDept(e.target.value)}>
                {depts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <button style={styles.button} className="hover-lift" type="button" onClick={handleContinueAsFaculty}>
                Continue to Faculty View <ArrowRight size={17} />
              </button>

              <p style={styles.registerHint}>
                You'll be asked for that department's PIN on the next screen (set once,
                then shared with faculty).
              </p>
            </>
          )}
        </form>
      </div>
    </div>
  );
}

// This page intentionally uses its own light "Welcome Back" palette rather
// than the app-wide dark theme variables — it's a deliberately different
// look for the entry point. If you want the rest of the app to match this
// light style too, that's a bigger follow-up change.
const paper = "#F3EFE1";
const cardBg = "#FFFFFF";
const forest = "#2F6E52";
const forestTint = "rgba(47,110,82,0.1)";
const ink = "#2B2A28";
const inkSoft = "#79725F";
const line = "#E2DAC4";
const brick = "#A23E32";

const styles = {
  forest,
  mobileBrand: {
    display: "none",
    alignItems: "center",
    gap: "0.6rem",
    marginBottom: "1.4rem",
    width: "100%",
    maxWidth: "400px",
  },
  mobileBrandTitle: {
    fontFamily: "var(--display)",
    fontSize: "1.4rem",
    color: forest,
    fontWeight: 700,
  },
  mobileBrandSub: {
    fontSize: "0.8rem",
    color: "#79725F",
  },
  wrapper: {
    minHeight: "100vh",
    background: paper,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "2.5rem 1.5rem",
  },
  layout: {
    display: "flex",
    alignItems: "center",
    gap: "4rem",
    maxWidth: "1100px",
    width: "100%",
  },
  leftPanel: {
    flex: 1,
    flexDirection: "column",
    alignItems: "flex-start",
    color: ink,
    fontFamily: "var(--body)",
  },
  brandRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
    marginTop: "1.5rem",
  },
  brandTitle: {
    fontFamily: "var(--display)",
    fontSize: "2.6rem",
    color: forest,
    margin: 0,
  },
  brandSubtitle: {
    color: inkSoft,
    fontSize: "1.05rem",
    margin: "0.3rem 0 1.5rem",
  },
  featureList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.7rem",
    marginBottom: "2rem",
  },
  featureRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
    fontSize: "1.05rem",
    fontWeight: 600,
    color: forest,
  },
  footer: {
    borderTop: `1px solid ${line}`,
    paddingTop: "1rem",
    fontSize: "0.85rem",
    color: inkSoft,
    width: "100%",
    maxWidth: "320px",
  },
  card: {
    position: "relative",
    background: cardBg,
    padding: "2.5rem 2.25rem 2.25rem",
    borderRadius: "20px",
    width: "100%",
    maxWidth: "400px",
    boxShadow: "0 20px 50px rgba(43,42,40,0.14)",
    color: ink,
    fontFamily: "var(--body)",
  },
  roleToggle: {
    display: "flex",
    gap: "0.4rem",
    background: "#F3EFE1",
    padding: "0.3rem",
    borderRadius: "999px",
    marginBottom: "0.4rem",
  },
  roleBtn: {
    flex: 1,
    border: "none",
    background: "transparent",
    color: inkSoft,
    fontSize: "0.78rem",
    fontWeight: 600,
    padding: "0.45rem 0.6rem",
    borderRadius: "999px",
    cursor: "pointer",
    fontFamily: "var(--label)",
  },
  roleBtnActive: {
    background: forest,
    color: "#F2E9D8",
  },
  welcome: {
    fontFamily: "var(--display)",
    color: forest,
    fontSize: "2rem",
    margin: "0.9rem 0 0.15rem",
  },
  welcomeSub: {
    color: inkSoft,
    fontSize: "0.9rem",
    margin: "0 0 1.4rem",
  },
  label: {
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
    color: inkSoft,
    fontSize: "0.82rem",
    fontWeight: 600,
    marginBottom: "0.35rem",
    marginTop: "1rem",
  },
  input: {
    width: "100%",
    padding: "0.65rem 0.8rem",
    borderRadius: "10px",
    border: `1px solid ${line}`,
    background: "#FBF9F3",
    color: ink,
    fontSize: "0.95rem",
    boxSizing: "border-box",
    fontFamily: "var(--body)",
  },
  button: {
    width: "100%",
    marginTop: "1.6rem",
    padding: "0.8rem",
    borderRadius: "10px",
    border: "none",
    background: forest,
    color: "#FBF9F3",
    fontWeight: 700,
    fontSize: "0.95rem",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
    fontFamily: "var(--label)",
    textTransform: "none",
    letterSpacing: 0,
  },
  error: {
    background: "rgba(162,62,50,0.08)",
    color: brick,
    border: "1px solid rgba(162,62,50,0.25)",
    padding: "0.6rem 0.8rem",
    borderRadius: "10px",
    fontSize: "0.85rem",
    marginBottom: "0.5rem",
  },
  registerToggle: {
    width: "100%",
    marginTop: "0.9rem",
    padding: "0.5rem",
    borderRadius: "10px",
    border: `1px dashed ${line}`,
    background: "transparent",
    color: forest,
    fontSize: "0.85rem",
    cursor: "pointer",
    fontFamily: "var(--label)",
    textTransform: "none",
    letterSpacing: 0,
  },
  registerPanel: {
    marginTop: "1rem",
    paddingTop: "1rem",
    borderTop: `1px dashed ${line}`,
  },
  registerHint: {
    color: inkSoft,
    fontSize: "0.8rem",
    margin: "0 0 0.5rem",
  },
  regMsg: {
    background: forestTint,
    color: forest,
    padding: "0.5rem 0.7rem",
    borderRadius: "10px",
    fontSize: "0.8rem",
    marginBottom: "0.5rem",
  },
};

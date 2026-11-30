// src/pages/Login.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSession } from "../context/SessionContext";
import { SECTION_IDS, SECTIONS } from "../data/sections";
import {
  getCustomSections,
  registerCustomSection,
  getDepartmentPin,
  checkDepartmentPin,
  setDepartmentPin,
} from "../firestoreHelpers";
import ThemeToggle from "../components/ThemeToggle";
import {
  Calendar,
  Building2,
  Users,
  Lock,
  ArrowRight,
  GraduationCap,
  Sparkles,
  BarChart3,
  Clock,
  FileSpreadsheet,
  PlusCircle,
  ShieldCheck,
} from "lucide-react";

export default function Login() {
  const [role, setRole] = useState("cr"); // "cr" | "faculty"
  const [customSections, setCustomSections] = useState([]);
  const [pin, setPin] = useState("");
  const [facultyPin, setFacultyPin] = useState("");
  const [facultyBusy, setFacultyBusy] = useState(false);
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

  // Build a Year -> Department -> [Divisions] tree from every section ID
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

  // Keep selections valid as the tree loads in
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
      setRegMsg(`✓ ${label} created! You can sign in with it now.`);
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

  const handleFacultySubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!year || !dept) {
      setError("Please select a year and department.");
      return;
    }
    if (!facultyPin || facultyPin.length < 4) {
      setError("Please enter a valid 4–6 digit department security PIN.");
      return;
    }

    setFacultyBusy(true);
    try {
      const existingPin = await getDepartmentPin(year, dept);
      if (existingPin === null) {
        // No PIN setup yet: initialize department PIN
        await setDepartmentPin(year, dept, facultyPin);
        sessionStorage.setItem(`faculty_unlocked_${year}_${dept}`, "true");
        navigate(`/faculty?year=${encodeURIComponent(year)}&dept=${encodeURIComponent(dept)}`, {
          state: { unlocked: true },
        });
      } else {
        const ok = await checkDepartmentPin(year, dept, facultyPin);
        if (ok) {
          sessionStorage.setItem(`faculty_unlocked_${year}_${dept}`, "true");
          navigate(`/faculty?year=${encodeURIComponent(year)}&dept=${encodeURIComponent(dept)}`, {
            state: { unlocked: true },
          });
        } else {
          setError(`Incorrect PIN for ${year} Year · ${dept} Department. Please check with your HOD or re-enter.`);
        }
      }
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to verify department access PIN.");
    } finally {
      setFacultyBusy(false);
    }
  };

  const features = [
    {
      icon: Clock,
      title: "Class-by-Class Attendance",
      desc: "Timetable-driven period roll call with instant WhatsApp broadcasts",
    },
    {
      icon: FileSpreadsheet,
      title: "Timetable OCR & Excel Sync",
      desc: "Upload photo, camera scan, PDF circular, or Excel template",
    },
    {
      icon: BarChart3,
      title: "Smart Analytics & Alerts",
      desc: "75% attendance threshold monitoring with monthly CSV reports",
    },
    {
      icon: ShieldCheck,
      title: "Faculty & Management View",
      desc: "Audited multi-section period attendance with PIN protection",
    },
  ];

  return (
    <div style={styles.page}>
      {/* ── Top Bar with Theme Toggle ────────────────────────────────────── */}
      <div style={styles.topBar}>
        <div style={styles.topLogo}>
          <div style={styles.logoBadge}>
            <GraduationCap size={20} color="var(--primary)" />
          </div>
          <span style={styles.topLogoText}>Roll Call</span>
          <span style={styles.versionBadge}>v2.0</span>
        </div>
        <ThemeToggle />
      </div>

      {/* ── Main Container ──────────────────────────────────────────────── */}
      <div style={styles.container} className="login-container-mobile">
        {/* Left Hero & Feature Highlights */}
        <div style={styles.heroSection} className="fade-in-up login-hero-mobile">
          <div style={styles.heroBadge}>
            <Sparkles size={14} color="var(--primary)" />
            <span>Smart College Attendance Platform</span>
          </div>

          <h1 style={styles.heroTitle}>
            Modern attendance management for students & faculty.
          </h1>

          <p style={styles.heroSubtitle}>
            Fast, timetable-integrated roll call system for engineering colleges.
            Conduct class roll calls in seconds, track shortages, and export university reports.
          </p>

          <div style={styles.featureGrid} className="login-features-mobile">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} style={styles.featureCard} className="hover-lift">
                  <div style={styles.featureIcon}>
                    <Icon size={18} color="var(--primary)" />
                  </div>
                  <div>
                    <h4 style={styles.featureTitle}>{f.title}</h4>
                    <p style={styles.featureDesc}>{f.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={styles.creditsBox} className="hide-on-mobile">
            <p style={{ margin: 0, fontWeight: 700, color: "var(--text-main)" }}>
              Roll Call · Department Attendance System
            </p>
            <p style={{ margin: "0.2rem 0 0", color: "var(--text-muted)", fontSize: "0.82rem" }}>
              Designed & Developed by <strong style={{ color: "var(--primary)" }}>Ronak Gorak</strong> · B.Tech CSE
            </p>
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div style={styles.formSection} className="fade-in-up fade-in-up-delay-1">
          <div style={styles.card} className="glass-panel login-card-mobile">
            {/* Role Switcher Pill */}
            <div style={styles.roleToggle}>
              <button
                type="button"
                style={{
                  ...styles.roleBtn,
                  ...(role === "cr" ? styles.roleBtnActive : {}),
                }}
                onClick={() => {
                  setRole("cr");
                  setError("");
                }}
              >
                🎓 Class Representative
              </button>
              <button
                type="button"
                style={{
                  ...styles.roleBtn,
                  ...(role === "faculty" ? styles.roleBtnActive : {}),
                }}
                onClick={() => {
                  setRole("faculty");
                  setError("");
                }}
              >
                👨‍🏫 Faculty View
              </button>
            </div>

            {role === "cr" ? (
              <form onSubmit={handleSubmit} style={styles.formBody}>
                <div style={{ marginBottom: "1.2rem" }}>
                  <h2 style={styles.cardHeader}>Section Sign In</h2>
                  <p style={styles.cardSub}>
                    Enter your class credentials to manage roll call
                  </p>
                </div>

                {error && <div style={styles.errorAlert}>{error}</div>}

                <div style={styles.fieldGroup}>
                  <label style={styles.fieldLabel}>
                    <Calendar size={13} /> Academic Year
                  </label>
                  <select
                    style={styles.selectInput}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>{y} Year</option>
                    ))}
                  </select>
                </div>

                <div style={styles.fieldRow}>
                  <div style={{ ...styles.fieldGroup, flex: 1 }}>
                    <label style={styles.fieldLabel}>
                      <Building2 size={13} /> Department
                    </label>
                    <select
                      style={styles.selectInput}
                      value={dept}
                      onChange={(e) => setDept(e.target.value)}
                    >
                      {depts.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div style={{ ...styles.fieldGroup, width: "110px" }}>
                    <label style={styles.fieldLabel}>
                      <Users size={13} /> Section
                    </label>
                    <select
                      style={styles.selectInput}
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                    >
                      {divisions.map((div) => (
                        <option key={div} value={div}>Sec {div}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={styles.fieldGroup}>
                  <label style={styles.fieldLabel}>
                    <Lock size={13} /> Section Security PIN
                  </label>
                  <input
                    style={styles.textInput}
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Enter 4-digit PIN..."
                    required
                  />
                </div>

                <button
                  type="submit"
                  style={styles.submitBtn}
                  className="hover-lift"
                  disabled={loggingIn}
                >
                  {loggingIn ? "Signing In..." : "Sign In to Section"} <ArrowRight size={16} />
                </button>

                <div style={{ textAlign: "center", marginTop: "1rem" }}>
                  <button
                    type="button"
                    style={styles.registerToggle}
                    onClick={() => setShowRegister((s) => !s)}
                  >
                    <PlusCircle size={14} />
                    {showRegister ? "Close Register Form" : "Register New Section or Department"}
                  </button>
                </div>

                {/* Collapsible Register Form */}
                {showRegister && (
                  <div style={styles.registerDrawer} className="fade-in-up">
                    <h4 style={{ margin: "0 0 0.4rem", fontSize: "0.92rem", color: "var(--text-main)" }}>
                      Add a New Section
                    </h4>
                    <p style={styles.registerHint}>
                      Setting up roll call for a new section? Fill details to create it immediately.
                    </p>

                    {regMsg && (
                      <div
                        style={{
                          ...styles.regMsgBox,
                          color: regMsg.startsWith("✓") ? "var(--primary)" : "var(--danger)",
                          background: regMsg.startsWith("✓") ? "var(--primary-light)" : "var(--danger-light)",
                        }}
                      >
                        {regMsg}
                      </div>
                    )}

                    <div style={styles.fieldRow}>
                      <div style={{ ...styles.fieldGroup, flex: 1 }}>
                        <label style={styles.fieldLabel}>Year</label>
                        <input
                          style={styles.textInput}
                          value={regYear}
                          onChange={(e) => setRegYear(e.target.value)}
                          placeholder="e.g. III"
                        />
                      </div>
                      <div style={{ ...styles.fieldGroup, flex: 1 }}>
                        <label style={styles.fieldLabel}>Dept</label>
                        <input
                          style={styles.textInput}
                          value={regDept}
                          onChange={(e) => setRegDept(e.target.value)}
                          placeholder="e.g. CSE"
                        />
                      </div>
                      <div style={{ ...styles.fieldGroup, flex: 1 }}>
                        <label style={styles.fieldLabel}>Sec</label>
                        <input
                          style={styles.textInput}
                          value={regDivision}
                          onChange={(e) => setRegDivision(e.target.value)}
                          placeholder="e.g. B"
                        />
                      </div>
                    </div>

                    <div style={styles.fieldRow}>
                      <div style={{ ...styles.fieldGroup, flex: 1 }}>
                        <label style={styles.fieldLabel}>Create PIN</label>
                        <input
                          style={styles.textInput}
                          type="password"
                          inputMode="numeric"
                          value={regPin}
                          onChange={(e) => setRegPin(e.target.value)}
                          placeholder="••••"
                        />
                      </div>
                      <div style={{ ...styles.fieldGroup, flex: 1 }}>
                        <label style={styles.fieldLabel}>Confirm PIN</label>
                        <input
                          style={styles.textInput}
                          type="password"
                          inputMode="numeric"
                          value={regPinConfirm}
                          onChange={(e) => setRegPinConfirm(e.target.value)}
                          placeholder="••••"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      style={{ ...styles.submitBtn, marginTop: "0.8rem", padding: "0.6rem" }}
                      className="hover-lift"
                      onClick={handleRegister}
                      disabled={registering}
                    >
                      {registering ? "Registering..." : "Create Section"}
                    </button>
                  </div>
                )}
              </form>
            ) : (
              <form onSubmit={handleFacultySubmit} style={styles.formBody}>
                <div style={{ marginBottom: "1.2rem" }}>
                  <h2 style={styles.cardHeader}>Faculty Oversight</h2>
                  <p style={styles.cardSub}>
                    Direct department-level access across all sections
                  </p>
                </div>

                {error && <div style={styles.errorAlert}>{error}</div>}

                <div style={styles.fieldGroup}>
                  <label style={styles.fieldLabel}>
                    <Calendar size={13} /> Academic Year
                  </label>
                  <select
                    style={styles.selectInput}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>{y} Year</option>
                    ))}
                  </select>
                </div>

                <div style={styles.fieldGroup}>
                  <label style={styles.fieldLabel}>
                    <Building2 size={13} /> Department
                  </label>
                  <select
                    style={styles.selectInput}
                    value={dept}
                    onChange={(e) => setDept(e.target.value)}
                  >
                    {depts.map((d) => (
                      <option key={d} value={d}>{d} Department</option>
                    ))}
                  </select>
                </div>

                <div style={styles.fieldGroup}>
                  <label style={styles.fieldLabel}>
                    <Lock size={13} /> Department Access PIN
                  </label>
                  <input
                    style={styles.textInput}
                    type="password"
                    inputMode="numeric"
                    value={facultyPin}
                    onChange={(e) => setFacultyPin(e.target.value)}
                    placeholder="Enter 4–6 digit department PIN..."
                    required
                  />
                </div>

                <button
                  type="submit"
                  style={styles.submitBtn}
                  className="hover-lift"
                  disabled={facultyBusy}
                >
                  {facultyBusy ? "Verifying Department PIN..." : "Access Faculty View"} <ArrowRight size={16} />
                </button>

                <p style={styles.facultyNote}>
                  🛡️ Secured by department security PIN. Enter your HOD or faculty access PIN to proceed.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    padding: "1rem 1.5rem 3rem",
    color: "var(--text-main)",
  },
  topBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    maxWidth: "1160px",
    width: "100%",
    margin: "0 auto 1.5rem",
    padding: "0.5rem 0",
  },
  topLogo: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
  },
  logoBadge: {
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  topLogoText: {
    fontFamily: "var(--display)",
    fontSize: "1.3rem",
    fontWeight: 800,
    letterSpacing: "-0.02em",
    color: "var(--text-main)",
  },
  versionBadge: {
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-muted)",
    fontSize: "0.72rem",
    fontWeight: 700,
    padding: "0.15rem 0.45rem",
    borderRadius: "var(--radius-full)",
    fontFamily: "var(--mono)",
  },
  container: {
    maxWidth: "1160px",
    width: "100%",
    margin: "0 auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3.5rem",
    flexWrap: "wrap",
    flex: 1,
  },
  heroSection: {
    flex: "1 1 480px",
    maxWidth: "580px",
  },
  heroBadge: {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.45rem",
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    color: "var(--primary)",
    padding: "0.3rem 0.8rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.78rem",
    fontWeight: 700,
    marginBottom: "1.2rem",
  },
  heroTitle: {
    fontSize: "2.5rem",
    fontWeight: 800,
    lineHeight: 1.18,
    letterSpacing: "-0.03em",
    margin: "0 0 1rem",
    color: "var(--text-main)",
  },
  heroSubtitle: {
    fontSize: "1.02rem",
    lineHeight: 1.6,
    color: "var(--text-muted)",
    margin: "0 0 2rem",
  },
  featureGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "0.9rem",
    marginBottom: "2rem",
  },
  featureCard: {
    display: "flex",
    alignItems: "flex-start",
    gap: "0.8rem",
    padding: "0.9rem",
    borderRadius: "var(--radius-md)",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    boxShadow: "var(--shadow-xs)",
  },
  featureIcon: {
    width: "32px",
    height: "32px",
    borderRadius: "8px",
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  featureTitle: {
    margin: "0 0 0.2rem",
    fontSize: "0.88rem",
    fontWeight: 700,
    color: "var(--text-main)",
  },
  featureDesc: {
    margin: 0,
    fontSize: "0.78rem",
    color: "var(--text-muted)",
    lineHeight: 1.4,
  },
  creditsBox: {
    paddingTop: "1.2rem",
    borderTop: "1px solid var(--border-subtle)",
  },
  formSection: {
    flex: "1 1 380px",
    maxWidth: "440px",
    width: "100%",
  },
  card: {
    borderRadius: "var(--radius-lg)",
    padding: "2rem",
    boxShadow: "var(--shadow-xl)",
    border: "1px solid var(--border-subtle)",
  },
  roleToggle: {
    display: "flex",
    gap: "0.3rem",
    background: "var(--bg-surface-raised)",
    padding: "4px",
    borderRadius: "var(--radius-full)",
    border: "1px solid var(--border-subtle)",
    marginBottom: "1.5rem",
  },
  roleBtn: {
    flex: 1,
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    fontSize: "0.8rem",
    fontWeight: 600,
    padding: "0.45rem 0.6rem",
    borderRadius: "var(--radius-full)",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  roleBtnActive: {
    background: "var(--bg-surface)",
    color: "var(--primary)",
    fontWeight: 700,
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
  },
  formBody: {
    display: "flex",
    flexDirection: "column",
  },
  cardHeader: {
    margin: "0 0 0.25rem",
    fontSize: "1.45rem",
    fontWeight: 800,
    letterSpacing: "-0.02em",
    color: "var(--text-main)",
  },
  cardSub: {
    margin: 0,
    fontSize: "0.84rem",
    color: "var(--text-muted)",
  },
  errorAlert: {
    background: "var(--danger-light)",
    color: "var(--danger)",
    border: "1px solid var(--danger-border)",
    padding: "0.6rem 0.8rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.82rem",
    fontWeight: 600,
    marginBottom: "1rem",
  },
  fieldGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    marginBottom: "1rem",
  },
  fieldRow: {
    display: "flex",
    gap: "0.8rem",
  },
  fieldLabel: {
    display: "flex",
    alignItems: "center",
    gap: "0.35rem",
    fontSize: "0.8rem",
    fontWeight: 600,
    color: "var(--text-muted)",
  },
  selectInput: {
    width: "100%",
    padding: "0.65rem 0.85rem",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-surface-raised)",
    color: "var(--text-main)",
    fontSize: "0.92rem",
    fontWeight: 600,
    outline: "none",
    transition: "border-color 0.15s ease",
  },
  textInput: {
    width: "100%",
    padding: "0.65rem 0.85rem",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-surface-raised)",
    color: "var(--text-main)",
    fontSize: "0.92rem",
    outline: "none",
    transition: "border-color 0.15s ease",
  },
  submitBtn: {
    marginTop: "0.5rem",
    padding: "0.75rem 1.2rem",
    borderRadius: "var(--radius-sm)",
    border: "none",
    background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    color: "#ffffff",
    fontWeight: 700,
    fontSize: "0.92rem",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
    boxShadow: "0 4px 14px var(--primary-glow)",
    transition: "transform 0.15s ease, box-shadow 0.15s ease",
  },
  registerToggle: {
    background: "transparent",
    border: "none",
    color: "var(--primary)",
    fontSize: "0.82rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "0.35rem",
    padding: "0.3rem",
  },
  registerDrawer: {
    marginTop: "1rem",
    padding: "1rem",
    borderRadius: "var(--radius-md)",
    background: "var(--bg-surface-raised)",
    border: "1px dashed var(--border-subtle)",
  },
  registerHint: {
    fontSize: "0.78rem",
    color: "var(--text-muted)",
    margin: "0 0 0.8rem",
    lineHeight: 1.4,
  },
  regMsgBox: {
    padding: "0.5rem 0.75rem",
    borderRadius: "6px",
    fontSize: "0.8rem",
    fontWeight: 600,
    marginBottom: "0.8rem",
  },
  facultyNote: {
    margin: "1rem 0 0",
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    lineHeight: 1.4,
    textAlign: "center",
  },
};

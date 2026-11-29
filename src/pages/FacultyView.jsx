// src/pages/FacultyView.jsx
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SECTIONS, SECTION_IDS } from "../data/sections";
import {
  getAttendance,
  todayStr,
  defaultSession,
  getEffectiveRoster,
  getCustomSections,
  getDepartmentPin,
  setDepartmentPin,
  checkDepartmentPin,
  changeDepartmentPin,
} from "../firestoreHelpers";

// Records can be old format (plain "present"/"absent" strings) or new format
// { status, updatedAt }. These helpers read either shape safely.
const getStatus = (v) => (typeof v === "string" ? v : v?.status);
const getUpdatedAt = (v) => (typeof v === "string" ? null : v?.updatedAt);
const formatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

// Section IDs are always "YEAR-DEPT-SECTION" (e.g. "III-CSE-A", "II-ECE-B").
// Group them so the Faculty View can show one mini-table per Year+Department.
const YEAR_ORDER = ["I", "II", "III", "IV"];
function parseSectionId(id) {
  const parts = id.split("-");
  return { year: parts[0], dept: parts[1], section: parts.slice(2).join("-") };
}
function groupSectionIds(ids) {
  const groups = {};
  ids.forEach((id) => {
    const { year, dept } = parseSectionId(id);
    const key = `${year}-${dept}`;
    if (!groups[key]) groups[key] = { year, dept, ids: [] };
    groups[key].ids.push(id);
  });
  return Object.values(groups)
    .map((g) => ({ ...g, ids: [...g.ids].sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => {
      const ay = YEAR_ORDER.indexOf(a.year), by = YEAR_ORDER.indexOf(b.year);
      const ry = (ay === -1 ? 99 : ay) - (by === -1 ? 99 : by);
      return ry !== 0 ? ry : a.dept.localeCompare(b.dept);
    });
}

export default function FacultyView() {
  const [date, setDate] = useState(todayStr());
  const [session, setSession] = useState(defaultSession());
  const [summary, setSummary] = useState(null); // { [sectionId]: record|null }
  const [rosters, setRosters] = useState({}); // { [sectionId]: [{rollNumber,name}] }
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [selectedSection, setSelectedSection] = useState(null);
  const [allSectionIds, setAllSectionIds] = useState(SECTION_IDS);
  const [sectionLabels, setSectionLabels] = useState(
    Object.fromEntries(SECTION_IDS.map((id) => [id, SECTIONS[id].label]))
  );

  // Pull in any self-registered sections (from the login page) alongside
  // the built-in ones.
  useEffect(() => {
    getCustomSections().then((custom) => {
      if (custom.length === 0) return;
      setAllSectionIds([...SECTION_IDS, ...custom.map((s) => s.id)]);
      setSectionLabels((prev) => {
        const next = { ...prev };
        custom.forEach((s) => (next[s.id] = s.label));
        return next;
      });
    });
  }, []);

  // Load each section's effective roster once (add/remove-aware).
  useEffect(() => {
    Promise.all(
      allSectionIds.map((id) => getEffectiveRoster(id).then((r) => [id, r]))
    ).then((pairs) => {
      const map = {};
      pairs.forEach(([id, r]) => {
        map[id] = [...r].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
      });
      setRosters(map);
    });
  }, [allSectionIds]);

  // Fetch every section's attendance for the chosen date+session at once.
  useEffect(() => {
    setLoadingSummary(true);
    setSelectedSection(null);
    Promise.all(
      allSectionIds.map((id) => getAttendance(id, date, session).then((rec) => [id, rec]))
    ).then((pairs) => {
      const map = {};
      pairs.forEach(([id, rec]) => (map[id] = rec));
      setSummary(map);
      setLoadingSummary(false);
    });
  }, [date, session, allSectionIds]);

  const summarize = (rec, sectionId) => {
    const totalStudents = (rosters[sectionId] || SECTIONS[sectionId]?.roster || []).length;
    if (!rec) return { posted: false, present: 0, absent: 0, total: totalStudents };
    const present = Object.values(rec.records).filter((v) => getStatus(v) === "present").length;
    const total = Object.keys(rec.records).length;
    return { posted: true, present, absent: total - present, total };
  };

  const selectedRecord = selectedSection ? summary?.[selectedSection] : null;
  const selectedRoster = selectedSection
    ? rosters[selectedSection] || SECTIONS[selectedSection]?.roster || []
    : [];
  const sectionGroups = groupSectionIds(allSectionIds);

  // --- Year / Department selector, gated by a per-department PIN ---
  const [searchParams] = useSearchParams();
  const [pickYear, setPickYear] = useState(searchParams.get("year") || "");
  const [pickDept, setPickDept] = useState(searchParams.get("dept") || "");
  const [pinExists, setPinExists] = useState(null); // null = checking, true/false once known
  const [pinValue, setPinValue] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const [changingDeptPin, setChangingDeptPin] = useState(false);
  const [deptCurrentPin, setDeptCurrentPin] = useState("");
  const [deptNewPin, setDeptNewPin] = useState("");
  const [deptConfirmPin, setDeptConfirmPin] = useState("");
  const [deptPinMsg, setDeptPinMsg] = useState("");
  const [deptPinBusy, setDeptPinBusy] = useState(false);

  const yearOptions = [...new Set(sectionGroups.map((g) => g.year))].sort(
    (a, b) => YEAR_ORDER.indexOf(a) - YEAR_ORDER.indexOf(b)
  );
  const deptOptions = pickYear
    ? [...new Set(sectionGroups.filter((g) => g.year === pickYear).map((g) => g.dept))].sort()
    : [];
  const activeGroup = sectionGroups.find((g) => g.year === pickYear && g.dept === pickDept) || null;

  // Whenever the Year+Department choice changes, re-lock and check whether
  // a PIN has already been set for it.
  useEffect(() => {
    setUnlocked(false);
    setPinValue("");
    setPinError("");
    setPinExists(null);
    setCheckFailed(false);
    setChangingDeptPin(false);
    setDeptCurrentPin("");
    setDeptNewPin("");
    setDeptConfirmPin("");
    setDeptPinMsg("");
    if (!pickYear || !pickDept) return;
    let cancelled = false;
    getDepartmentPin(pickYear, pickDept)
      .then((pin) => {
        if (!cancelled) setPinExists(pin !== null);
      })
      .catch((err) => {
        console.error("Failed to check department PIN:", err);
        if (!cancelled) setCheckFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [pickYear, pickDept, checkAttempt]);

  const handleSetPin = async (e) => {
    e.preventDefault();
    setPinError("");
    if (!/^\d{4,6}$/.test(pinValue)) {
      setPinError("PIN should be 4–6 digits.");
      return;
    }
    setPinBusy(true);
    try {
      await setDepartmentPin(pickYear, pickDept, pinValue);
      setUnlocked(true);
    } catch (err) {
      setPinError(err.message || "Could not set PIN.");
    } finally {
      setPinBusy(false);
    }
  };

  const handleCheckPin = async (e) => {
    e.preventDefault();
    setPinError("");
    setPinBusy(true);
    try {
      const ok = await checkDepartmentPin(pickYear, pickDept, pinValue);
      if (ok) {
        setUnlocked(true);
      } else {
        setPinError("Incorrect PIN.");
      }
    } finally {
      setPinBusy(false);
    }
  };

  const handleChangeDeptPin = async (e) => {
    e.preventDefault();
    setDeptPinMsg("");
    if (deptNewPin !== deptConfirmPin) {
      setDeptPinMsg("New PIN and confirmation don't match.");
      return;
    }
    setDeptPinBusy(true);
    try {
      await changeDepartmentPin(pickYear, pickDept, deptCurrentPin, deptNewPin);
      setDeptPinMsg("PIN updated. Anyone viewing this department will need the new PIN.");
      setDeptCurrentPin("");
      setDeptNewPin("");
      setDeptConfirmPin("");
    } catch (err) {
      setDeptPinMsg(err.message || "Could not change PIN.");
    } finally {
      setDeptPinBusy(false);
    }
  };

  return (
    <div style={styles.page}>
      <h1 style={styles.title} className="fade-in-up">Faculty View</h1>
      <p style={styles.subtitle}>Read-only attendance viewer — no login required</p>

      <div style={styles.controls} className="fade-in-up fade-in-up-delay-1">
        <div>
          <label style={styles.label}>Year</label>
          <select
            style={styles.select}
            value={pickYear}
            onChange={(e) => {
              setPickYear(e.target.value);
              setPickDept("");
            }}
          >
            <option value="">Select year…</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={styles.label}>Department</label>
          <select
            style={styles.select}
            value={pickDept}
            disabled={!pickYear}
            onChange={(e) => setPickDept(e.target.value)}
          >
            <option value="">Select department…</option>
            {deptOptions.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={styles.label}>Date</label>
          <input
            type="date"
            style={styles.select}
            value={date}
            max={todayStr()}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div>
          <label style={styles.label}>Session</label>
          <select
            style={styles.select}
            value={session}
            onChange={(e) => setSession(e.target.value)}
          >
            <option value="morning">☀️ Morning</option>
            <option value="afternoon">🌇 Afternoon</option>
          </select>
        </div>
      </div>

      {pickYear && pickDept && pinExists === null && !checkFailed && (
        <p style={{ color: "var(--ink-soft)" }} className="fade-in-up">Checking access…</p>
      )}

      {pickYear && pickDept && checkFailed && (
        <div style={styles.pinPanel} className="fade-in-up">
          <p style={{ ...styles.pinPrompt, color: "var(--brick)" }}>
            Couldn't check access for {pickYear} · {pickDept}. This usually means the Firestore
            security rules haven't been published yet (the app needs the <code>departmentAccess</code>{" "}
            collection allowed) — check Firebase Console → Firestore → Rules, or your internet connection.
          </p>
          <button
            className="hover-lift"
            style={styles.pinBtn}
            onClick={() => setCheckAttempt((n) => n + 1)}
          >
            Try Again
          </button>
        </div>
      )}

      {pickYear && pickDept && pinExists === false && !unlocked && (
        <form onSubmit={handleSetPin} style={styles.pinPanel} className="fade-in-up">
          <p style={styles.pinPrompt}>
            No PIN has been set yet for <strong>{pickYear} · {pickDept}</strong>. Set one now —
            you'll need it (and so will anyone else viewing this department) from now on.
          </p>
          <div style={styles.pinRow}>
            <input
              type="password"
              inputMode="numeric"
              style={styles.pinInput}
              placeholder="New PIN (4–6 digits)"
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value)}
            />
            <button type="submit" className="hover-lift" style={styles.pinBtn} disabled={pinBusy}>
              {pinBusy ? "Setting…" : "Set PIN & Continue"}
            </button>
          </div>
          {pinError && <p style={styles.pinError}>{pinError}</p>}
        </form>
      )}

      {pickYear && pickDept && pinExists === true && !unlocked && (
        <form onSubmit={handleCheckPin} style={styles.pinPanel} className="fade-in-up">
          <p style={styles.pinPrompt}>
            Enter the PIN for <strong>{pickYear} · {pickDept}</strong> to view its attendance.
          </p>
          <div style={styles.pinRow}>
            <input
              type="password"
              inputMode="numeric"
              style={styles.pinInput}
              placeholder="PIN"
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value)}
              autoFocus
            />
            <button type="submit" className="hover-lift" style={styles.pinBtn} disabled={pinBusy}>
              {pinBusy ? "Checking…" : "Unlock"}
            </button>
          </div>
          {pinError && <p style={styles.pinError}>{pinError}</p>}
        </form>
      )}

      {unlocked && activeGroup && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "1.4rem 0 0.6rem" }}>
            <h3 style={{ margin: 0 }}>
              {activeGroup.year} Year &middot; {activeGroup.dept}
            </h3>
            <button
              style={styles.pinBtn}
              className="hover-lift"
              onClick={() => setChangingDeptPin((v) => !v)}
            >
              {changingDeptPin ? "Done" : "🔑 Change PIN"}
            </button>
          </div>

          {changingDeptPin && (
            <form onSubmit={handleChangeDeptPin} style={styles.pinPanel} className="fade-in-up">
              <p style={styles.pinPrompt}>
                Change the PIN for <strong>{activeGroup.year} · {activeGroup.dept}</strong>. Anyone
                viewing this department afterward will need the new one.
              </p>
              <div style={styles.pinRow}>
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.pinInput}
                  placeholder="Current PIN"
                  value={deptCurrentPin}
                  onChange={(e) => setDeptCurrentPin(e.target.value)}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.pinInput}
                  placeholder="New PIN (4–6 digits)"
                  value={deptNewPin}
                  onChange={(e) => setDeptNewPin(e.target.value)}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.pinInput}
                  placeholder="Confirm new PIN"
                  value={deptConfirmPin}
                  onChange={(e) => setDeptConfirmPin(e.target.value)}
                />
                <button type="submit" className="hover-lift" style={styles.pinBtn} disabled={deptPinBusy}>
                  {deptPinBusy ? "Saving…" : "Update PIN"}
                </button>
              </div>
              {deptPinMsg && (
                <p style={{ fontSize: "0.85rem", margin: "0.6rem 0 0", color: deptPinMsg.startsWith("PIN updated") ? "var(--forest)" : "var(--brick)" }}>
                  {deptPinMsg}
                </p>
              )}
            </form>
          )}

          {loadingSummary && <p style={{ color: "var(--ink-soft)" }} className="fade-in-up">Loading...</p>}

          {!loadingSummary && summary && (
            <div style={styles.table} className="fade-in-up fade-in-up-delay-2">
              <div style={styles.tableHeadRow}>
                <span style={styles.cell}>Section</span>
                <span style={{ ...styles.cell, flex: "0 0 80px", textAlign: "right" }}>Present</span>
                <span style={{ ...styles.cell, flex: "0 0 80px", textAlign: "right" }}>Absent</span>
                <span style={{ ...styles.cell, flex: "0 0 100px", textAlign: "right" }}>Status</span>
              </div>
              {activeGroup.ids.map((id, idx) => {
                const s = summarize(summary[id], id);
                const isSelected = selectedSection === id;
                return (
                  <div
                    key={id}
                    className="row-transition row-stagger hover-lift"
                    onClick={() => setSelectedSection(isSelected ? null : id)}
                    style={{
                      ...styles.summaryRow,
                      "--i": idx,
                      ...(isSelected ? styles.summaryRowSelected : {}),
                    }}
                  >
                    <span style={styles.cell}>{sectionLabels[id]}</span>
                    <span style={{ ...styles.cell, flex: "0 0 80px", textAlign: "right", color: "var(--forest)" }}>
                      {s.posted ? s.present : "—"}
                    </span>
                    <span style={{ ...styles.cell, flex: "0 0 80px", textAlign: "right", color: "var(--brick)" }}>
                      {s.posted ? s.absent : "—"}
                    </span>
                    <span style={{ ...styles.cell, flex: "0 0 100px", textAlign: "right" }}>
                      {s.posted ? (
                        <span style={{ color: "var(--forest)" }}>✅ Posted</span>
                      ) : (
                        <span style={{ color: "var(--ink-soft)" }}>Not posted</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {selectedSection && (
        <div style={{ marginTop: "1.8rem" }} className="fade-in-up">
          <h3 style={{ margin: "0 0 0.6rem" }}>
            {sectionLabels[selectedSection]} · Details
            {selectedRecord?.semester && (
              <span style={{ marginLeft: "0.6rem", fontSize: "0.8rem", fontWeight: 600, padding: "0.2rem 0.5rem", borderRadius: "10px", background: "rgba(0,0,0,0.06)", color: "var(--ink-soft)" }}>
                {selectedRecord.semester}
              </span>
            )}
          </h3>

          {!selectedRecord && (
            <p style={{ color: "var(--brick)" }}>
              No attendance was recorded for this section on {date} ({session}).
            </p>
          )}

          {selectedRecord && (
            <>
              {["present", "absent"].map((group) => {
                const students = selectedRoster.filter(
                  (s) => (getStatus(selectedRecord.records[s.rollNumber]) === "present") === (group === "present")
                );
                return (
                  <div key={group} style={{ marginBottom: "1.2rem" }}>
                    <h4
                      style={{
                        margin: "0 0 0.5rem",
                        color: group === "present" ? "var(--forest)" : "var(--brick)",
                        fontSize: "0.95rem",
                      }}
                    >
                      {group === "present" ? "✅" : "❌"} {group === "present" ? "Present" : "Absent"} ({students.length})
                    </h4>
                    {students.length === 0 ? (
                      <p style={{ color: "var(--ink-soft)", fontSize: "0.85rem" }}>None</p>
                    ) : (
                      <div style={styles.table}>
                        <div style={styles.tableHeadRow}>
                          <span style={{ ...styles.cell, flex: "0 0 140px" }}>Roll No.</span>
                          <span style={styles.cell}>Name</span>
                          <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right" }}>Time</span>
                        </div>
                        {students.map((s, idx) => (
                          <div
                            key={s.rollNumber}
                            className="row-transition row-stagger"
                            style={{
                              ...styles.row,
                              "--i": idx,
                              background:
                                group === "present"
                                  ? "var(--forest-tint)"
                                  : "var(--brick-tint)",
                            }}
                          >
                            <span style={{ ...styles.cell, flex: "0 0 140px", fontFamily: "var(--mono)" }}>
                              {s.rollNumber}
                            </span>
                            <span style={styles.cell}>{s.name}</span>
                            <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right", color: "var(--ink-soft)", fontSize: "0.8rem" }}>
                              {formatTime(getUpdatedAt(selectedRecord.records[s.rollNumber]))}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "1.5rem",
    maxWidth: "700px",
    margin: "0 auto",
  },
  title: { margin: 0, fontSize: "1.7rem" },
  subtitle: { margin: "0.2rem 0 1.5rem", color: "var(--ink-soft)", fontSize: "0.9rem", fontFamily: "var(--mono)" },
  controls: { display: "flex", gap: "1rem", marginBottom: "1.5rem", flexWrap: "wrap" },
  label: { display: "block", fontSize: "0.78rem", color: "var(--ink-soft)", marginBottom: "0.3rem", fontFamily: "var(--mono)", textTransform: "uppercase", letterSpacing: "0.04em" },
  select: {
    padding: "0.5rem 0.7rem",
    borderRadius: "4px",
    border: "1px solid var(--line)",
    background: "var(--paper-raised)",
    color: "var(--ink)",
    fontSize: "0.9rem",
  },
  table: {
    border: "1px solid var(--line)",
    borderRadius: "4px",
    overflow: "hidden",
    background: "var(--paper-raised)",
  },
  tableHeadRow: {
    display: "flex",
    background: "rgba(47,110,82,0.06)",
    padding: "0.6rem 1rem",
    fontWeight: 600,
    fontSize: "0.85rem",
    color: "var(--ink-soft)",
    borderBottom: "1px solid var(--line)",
    fontFamily: "var(--mono)",
  },
  summaryRow: {
    display: "flex",
    padding: "0.65rem 1rem",
    borderBottom: "1px solid var(--line)",
    alignItems: "center",
    fontSize: "0.9rem",
    cursor: "pointer",
  },
  summaryRowSelected: {
    background: "var(--forest-tint)",
  },
  groupHeading: {
    fontSize: "0.95rem",
    fontFamily: "var(--mono)",
    color: "var(--ink-soft)",
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    margin: "0 0 0.5rem",
  },
  pinPanel: {
    border: "1px dashed var(--line)",
    borderRadius: "4px",
    padding: "1rem 1.1rem",
    background: "var(--paper-raised)",
    marginBottom: "1rem",
  },
  pinPrompt: { margin: "0 0 0.7rem", fontSize: "0.9rem", color: "var(--ink)" },
  pinRow: { display: "flex", gap: "0.5rem", flexWrap: "wrap" },
  pinInput: {
    padding: "0.5rem 0.7rem",
    borderRadius: "4px",
    border: "1px solid var(--line)",
    background: "var(--paper-raised)",
    color: "var(--ink)",
    fontSize: "0.9rem",
    minWidth: "160px",
    letterSpacing: "0.15em",
  },
  pinBtn: {
    background: "var(--forest)",
    color: "var(--paper)",
    border: "none",
    padding: "0.5rem 1.1rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "0.85rem",
  },
  pinError: { color: "var(--brick)", fontSize: "0.85rem", margin: "0.6rem 0 0" },
  row: {
    display: "flex",
    padding: "0.55rem 1rem",
    borderBottom: "1px solid var(--line)",
    alignItems: "center",
    fontSize: "0.9rem",
  },
  cell: { flex: 1 },
};

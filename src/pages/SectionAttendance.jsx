// src/pages/SectionAttendance.jsx
import { useEffect, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { useSession } from "../context/SessionContext";
import useCountUp from "../useCountUp";
import Crest from "../components/Crest";
import {
  saveAttendance,
  getAttendance,
  todayStr,
  defaultSession,
  getEffectiveRoster,
  addStudentToRoster,
  removeStudentFromRoster,
  changeSectionPin,
  promoteToNextYear,
  nextYearFor,
  markHoliday,
  removeHoliday,
  isHoliday,
  importRosterBatch,
  getSemestersForSection,
  defaultSemesterForSection,
} from "../firestoreHelpers";

// Records can be in the old format (plain "present"/"absent" strings) from
// before per-student timestamps existed, or the new format
// { status, updatedAt }. These helpers read either shape safely.
const getStatus = (v) => (typeof v === "string" ? v : v?.status);
const getUpdatedAt = (v) => (typeof v === "string" ? null : v?.updatedAt);

const formatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

export default function SectionAttendance() {
  const { sectionId, logout } = useSession();
  const currentYear = sectionId ? sectionId.split("-")[0] : null;
  const upcomingYear = currentYear ? nextYearFor(currentYear) : null;
  const availableSemesters = getSemestersForSection(sectionId);
  const [semester, setSemester] = useState(() => defaultSemesterForSection(sectionId));
  const [roster, setRoster] = useState(null); // null while loading
  const [status, setStatus] = useState({}); // rollNumber -> "present"|"absent"
  const [timestamps, setTimestamps] = useState({}); // rollNumber -> ISO string
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [loadError, setLoadError] = useState("");
  const [date] = useState(todayStr());
  const [session, setSession] = useState(defaultSession());
  const [posted, setPosted] = useState(false);
  const [editing, setEditing] = useState(false);

  const [managing, setManaging] = useState(false);
  const [newRoll, setNewRoll] = useState("");
  const [newName, setNewName] = useState("");
  const [manageMsg, setManageMsg] = useState("");
  const [changingPin, setChangingPin] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [pinChangeMsg, setPinChangeMsg] = useState("");
  const [pinChangeBusy, setPinChangeBusy] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [promoteCurrentPin, setPromoteCurrentPin] = useState("");
  const [promoteNewPin, setPromoteNewPin] = useState("");
  const [promoteConfirmPin, setPromoteConfirmPin] = useState("");
  const [promoteMsg, setPromoteMsg] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promotedTo, setPromotedTo] = useState(null);

  // ── Bulk upload state ────────────────────────────────────────────────────
  const fileInputRef = useRef(null);
  const [uploadPreview, setUploadPreview] = useState(null); // { students, errors }
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");

  // ── Holiday state ────────────────────────────────────────────────────────
  const [todayIsHoliday, setTodayIsHoliday] = useState(false);
  const [holidayReason, setHolidayReason] = useState("");
  const [holidayInput, setHolidayInput] = useState("");
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [holidayMsg, setHolidayMsg] = useState("");
  const [markingHoliday, setMarkingHoliday] = useState(false);

  const loadRoster = () => {
    if (!sectionId) return;
    setLoadError("");
    getEffectiveRoster(sectionId)
      .then((r) => {
        const sorted = [...r].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
        setRoster(sorted);
      })
      .catch((err) => {
        console.error(err);
        setLoadError(
          "Couldn't load the roster. This usually means Firestore rules haven't been updated yet to allow the 'rosterOverrides' collection."
        );
        setRoster([]);
      });
  };

  useEffect(() => {
    loadRoster();
    if (sectionId) {
      setSemester(defaultSemesterForSection(sectionId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  useEffect(() => {
    if (!sectionId || roster === null) return;
    const defaults = {};
    roster.forEach((s) => (defaults[s.rollNumber] = "present"));
    setStatus(defaults);
    setTimestamps({});
    setEditing(false);
    setSavedMsg("");

    getAttendance(sectionId, date, session).then((existing) => {
      if (existing) {
        if (existing.semester) {
          setSemester(existing.semester);
        }
        const st = {};
        const ts = {};
        Object.entries(existing.records).forEach(([roll, v]) => {
          st[roll] = getStatus(v);
          ts[roll] = getUpdatedAt(v);
        });
        setStatus((prev) => ({ ...prev, ...st }));
        setTimestamps(ts);
        setPosted(true);
      } else {
        setPosted(false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, date, session, roster]);

  // Check holiday status for today whenever sectionId changes.
  useEffect(() => {
    if (!sectionId) return;
    isHoliday(sectionId, date).then((holiday) => setTodayIsHoliday(holiday));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  const markTimestamp = (rollNumbers) => {
    const now = new Date().toISOString();
    setTimestamps((prev) => {
      const next = { ...prev };
      rollNumbers.forEach((r) => (next[r] = now));
      return next;
    });
  };

  const toggleStudent = (rollNumber) => {
    setStatus((prev) => ({
      ...prev,
      [rollNumber]: prev[rollNumber] === "present" ? "absent" : "present",
    }));
    markTimestamp([rollNumber]);
    setBouncingRoll(rollNumber);
    setTimeout(() => setBouncingRoll((r) => (r === rollNumber ? null : r)), 320);
  };

  const selectAll = () => {
    const all = {};
    roster.forEach((s) => (all[s.rollNumber] = "present"));
    setStatus(all);
    markTimestamp(roster.map((s) => s.rollNumber));
  };

  const removeAll = () => {
    const none = {};
    roster.forEach((s) => (none[s.rollNumber] = "absent"));
    setStatus(none);
    markTimestamp(roster.map((s) => s.rollNumber));
  };

  const totalCount = roster ? roster.length : 0;
  const presentCount = Object.values(status).filter((s) => s === "present").length;
  const animatedPresent = useCountUp(presentCount);
  const [bouncingRoll, setBouncingRoll] = useState(null);

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg("");
    try {
      const now = new Date().toISOString();
      const records = {};
      roster.forEach((s) => {
        records[s.rollNumber] = {
          status: status[s.rollNumber],
          // Students never explicitly toggled this session still get a
          // timestamp — the moment of this save.
          updatedAt: timestamps[s.rollNumber] || now,
        };
      });
      await saveAttendance(sectionId, date, session, records, sectionId, semester);
      setTimestamps((prev) => {
        const next = { ...prev };
        roster.forEach((s) => {
          if (!next[s.rollNumber]) next[s.rollNumber] = now;
        });
        return next;
      });
      setPosted(true);
      setEditing(false);
      setSavedMsg(
        posted ? "Attendance updated on portal!" : "Attendance posted to portal!"
      );
    } catch (err) {
      console.error(err);
      setSavedMsg("Failed to save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = () => {
    const present = roster.filter((s) => status[s.rollNumber] === "present");
    const absent = roster.filter((s) => status[s.rollNumber] === "absent");
    const pct = totalCount === 0 ? 0 : ((present.length / totalCount) * 100).toFixed(2);
    const [y, m, d] = date.split("-");
    const sessionLabel = session === "morning" ? "Morning" : "Afternoon";
    const text = `${sectionId.replace(/-/g, " ")} Attendance ${d}/${m}/${y} (${sessionLabel} · ${semester})\nPresent (${present.length}/${totalCount}) - ${pct}%:\n${present.map((s) => s.rollNumber.slice(-2)).join(", ")}\n\nAbsent (${absent.length}):\n${absent.map((s) => s.rollNumber.slice(-2)).join(", ")}`;
    navigator.clipboard.writeText(text);
    setSavedMsg("Copied to clipboard!");
  };

  const handleAddStudent = async () => {
    setManageMsg("");
    const roll = newRoll.trim().toUpperCase();
    const name = newName.trim();
    if (!roll || !name) {
      setManageMsg("Enter both roll number and name.");
      return;
    }
    if (roster.some((s) => s.rollNumber === roll)) {
      setManageMsg("A student with that roll number already exists.");
      return;
    }
    await addStudentToRoster(sectionId, { rollNumber: roll, name });
    setNewRoll("");
    setNewName("");
    setManageMsg(`Added ${name}.`);
    loadRoster();
  };

  const handleRemoveStudent = async (rollNumber, name) => {
    if (!window.confirm(`Remove ${name} (${rollNumber}) from this section's roster?`)) {
      return;
    }
    await removeStudentFromRoster(sectionId, rollNumber);
    loadRoster();
  };

  const handleChangePin = async (e) => {
    e.preventDefault();
    setPinChangeMsg("");
    if (newPinInput !== confirmPinInput) {
      setPinChangeMsg("New PIN and confirmation don't match.");
      return;
    }
    setPinChangeBusy(true);
    try {
      await changeSectionPin(sectionId, currentPinInput, newPinInput);
      setPinChangeMsg("PIN updated. Use the new PIN next time you log in.");
      setCurrentPinInput("");
      setNewPinInput("");
      setConfirmPinInput("");
    } catch (err) {
      setPinChangeMsg(err.message || "Could not change PIN.");
    } finally {
      setPinChangeBusy(false);
    }
  };

  const handlePromote = async (e) => {
    e.preventDefault();
    setPromoteMsg("");
    if (promoteNewPin !== promoteConfirmPin) {
      setPromoteMsg("New PIN and confirmation don't match.");
      return;
    }
    setPromoteBusy(true);
    try {
      const newSectionId = await promoteToNextYear(sectionId, promoteCurrentPin, promoteNewPin);
      setPromotedTo(newSectionId);
      setPromoteMsg(
        `${newSectionId} created with your current roster (${roster.length} students) — attendance history starts fresh. Log out and sign back in as ${newSectionId} with the new PIN to start using it.`
      );
      setPromoteCurrentPin("");
      setPromoteNewPin("");
      setPromoteConfirmPin("");
    } catch (err) {
      setPromoteMsg(err.message || "Could not promote this section.");
    } finally {
      setPromoteBusy(false);
    }
  };

  // ── Holiday handlers ───────────────────────────────────────────────────────
  const handleMarkHoliday = async () => {
    setHolidayBusy(true);
    setHolidayMsg("");
    try {
      await markHoliday(sectionId, date, holidayInput);
      setTodayIsHoliday(true);
      setHolidayReason(holidayInput);
      setHolidayInput("");
      setHolidayMsg("Marked as holiday. This date will be excluded from Analytics.");
    } catch (err) {
      console.error(err);
      setHolidayMsg("Couldn't mark holiday. Try again.");
    } finally {
      setHolidayBusy(false);
    }
  };

  const handleRemoveHoliday = async () => {
    setHolidayBusy(true);
    setHolidayMsg("");
    try {
      await removeHoliday(sectionId, date);
      setTodayIsHoliday(false);
      setHolidayReason("");
      setHolidayMsg("Holiday removed — this date counts in Analytics again.");
    } catch (err) {
      console.error(err);
      setHolidayMsg("Couldn't remove holiday. Try again.");
    } finally {
      setHolidayBusy(false);
    }
  };

  // ── Bulk upload handlers ───────────────────────────────────────────────────
  // Accepts CSV or Excel. Expects two columns: Roll Number | Name.
  // The first row is treated as a header if its first cell looks non-numeric.
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadMsg("");
    setUploadPreview(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });

        // Skip header row if first cell looks like a label (non-numeric start).
        const firstCell = String(rows[0]?.[0] ?? "").trim();
        const dataRows = /^[a-z]/i.test(firstCell) ? rows.slice(1) : rows;

        const students = [];
        const errors = [];

        dataRows.forEach((row, i) => {
          const roll = String(row[0] ?? "").trim().toUpperCase();
          const name = String(row[1] ?? "").trim();
          if (!roll && !name) return; // blank row
          if (!roll) { errors.push(`Row ${i + 2}: missing roll number`); return; }
          if (!name) { errors.push(`Row ${i + 2}: missing name for ${roll}`); return; }
          students.push({ rollNumber: roll, name });
        });

        setUploadPreview({ students, errors });
      } catch (err) {
        console.error(err);
        setUploadMsg("Couldn't read the file. Make sure it's a .csv or .xlsx file.");
      }
    };
    reader.readAsBinaryString(file);
    // Reset so the same file can be re-selected after clearing.
    e.target.value = "";
  };

  const handleImportConfirm = async () => {
    if (!uploadPreview?.students?.length) return;
    setUploading(true);
    setUploadMsg("");
    try {
      const { imported, skipped } = await importRosterBatch(sectionId, uploadPreview.students);
      setUploadPreview(null);
      setUploadMsg(
        `Done! ${imported} student${imported !== 1 ? "s" : ""} added${
          skipped ? `, ${skipped} already in roster (skipped)` : ""
        }.`
      );
      loadRoster();
    } catch (err) {
      console.error(err);
      setUploadMsg("Import failed. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  };

  if (roster === null) {
    return <div style={styles.page}><p>Loading roster...</p></div>;
  }

  if (loadError) {
    return (
      <div style={styles.page}>
        <h2>{sectionId}</h2>
        <p style={{ color: "var(--brick)" }}>{loadError}</p>
        <button style={styles.actionBtn} onClick={logout}>Log out</button>
      </div>
    );
  }

  if (roster.length === 0 && !managing) {
    return (
      <div style={styles.page}>
        <h2>{sectionId}</h2>
        <p style={{ color: "var(--ink-soft)" }}>No students in this section's roster yet.</p>
        <button style={styles.actionBtn} onClick={() => setManaging(true)}>
          + Add Students
        </button>
        <button style={{ ...styles.actionBtn, marginLeft: "0.5rem" }} onClick={logout}>
          Log out
        </button>
      </div>
    );
  }

  const showEditableTable = !posted || editing;

  return (
    <div style={styles.page}>
      <header style={styles.header} className="fade-in-up">
        <div>
          <h1 style={styles.title}>{sectionId}</h1>
          <p style={styles.subtitle}>{date} · {animatedPresent}/{totalCount} present</p>
          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginTop: "0.5rem" }}>
            <span style={{ fontSize: "0.8rem", color: "var(--ink-soft)", fontWeight: 600 }}>Semester:</span>
            {availableSemesters.map((s) => (
              <button
                key={s}
                type="button"
                className="hover-lift"
                onClick={() => setSemester(s)}
                style={{
                  border: semester === s ? "1px solid var(--forest)" : "1px solid var(--line)",
                  background: semester === s ? "var(--forest)" : "var(--paper-raised)",
                  color: semester === s ? "var(--paper)" : "var(--ink)",
                  padding: "0.2rem 0.65rem",
                  borderRadius: "14px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <div style={styles.headerRight}>
          <button style={styles.logoutBtn} className="hover-lift" onClick={logout}>Log out</button>
        </div>
      </header>

      <div style={styles.sessionToggle} className="fade-in-up fade-in-up-delay-1">
        <div
          className="glow"
          style={{
            ...styles.sessionThumb,
            transform: session === "afternoon" ? "translateX(100%)" : "translateX(0)",
          }}
        />
        <button
          className="hover-lift"
          style={{
            ...styles.sessionBtn,
            ...(session === "morning" ? styles.sessionBtnActive : {}),
          }}
          onClick={() => setSession("morning")}
        >
          ☀️ Morning
        </button>
        <button
          className="hover-lift"
          style={{
            ...styles.sessionBtn,
            ...(session === "afternoon" ? styles.sessionBtnActive : {}),
          }}
          onClick={() => setSession("afternoon")}
        >
          🌇 Afternoon
        </button>
      </div>

      {posted && !editing && (
        <div style={styles.postedBanner} className="stamp pulse-once">
          <div style={{ display: "flex", alignItems: "center", gap: "0.8rem" }}>
            <Crest size={30} />
            <div>
              <strong>Posted to portal ({session === "morning" ? "Morning" : "Afternoon"} · {semester})</strong>
              <p style={{ margin: "0.2rem 0 0", color: "var(--forest)", opacity: 0.85, fontSize: "0.85rem" }}>
                Faculty can view this on the Faculty page. Late arrival? Edit below.
              </p>
            </div>
          </div>
          <button style={styles.editBtn} className="hover-lift" onClick={() => setEditing(true)}>
            Edit Attendance
          </button>
        </div>
      )}

      {/* ── Holiday banner ──────────────────────────────────────────────── */}
      {todayIsHoliday && (
        <div style={styles.holidayBanner} className="fade-in-up">
          <span>🏖️ <strong>Holiday</strong>{holidayReason ? ` — ${holidayReason}` : ""}</span>
          <button
            style={styles.holidayRemoveBtn}
            className="hover-lift"
            onClick={handleRemoveHoliday}
            disabled={holidayBusy}
          >
            {holidayBusy ? "…" : "Remove"}
          </button>
        </div>
      )}

      <div style={styles.manageRow}>
        <button
          style={styles.manageToggleBtn}
          className="hover-lift"
          onClick={() => setChangingPin((m) => !m)}
        >
          {changingPin ? "Done" : "🔑 Change PIN"}
        </button>
        <button
          style={styles.manageToggleBtn}
          className="hover-lift"
          onClick={() => setManaging((m) => !m)}
        >
          {managing ? "Done managing" : "⚙️ Manage Students"}
        </button>
        {upcomingYear && (
          <button
            style={styles.manageToggleBtn}
            className="hover-lift"
            onClick={() => setPromoting((m) => !m)}
          >
            {promoting ? "Done" : `🎓 Promote to ${upcomingYear} Year`}
          </button>
        )}
        <button
          style={{
            ...styles.manageToggleBtn,
            borderColor: todayIsHoliday ? "rgba(162,62,50,0.6)" : "rgba(162,62,50,0.4)",
            color: "var(--brick)",
            background: todayIsHoliday ? "rgba(162,62,50,0.08)" : undefined,
          }}
          className="hover-lift"
          onClick={() => setMarkingHoliday((m) => !m)}
        >
          {markingHoliday ? "Done" : todayIsHoliday ? "🏖️ Holiday set" : "🏖️ Mark Holiday"}
        </button>
      </div>

      {/* ── Holiday panel ───────────────────────────────────────────────────── */}
      {markingHoliday && (
        <div
          style={{
            ...styles.managePanel,
            borderColor: "rgba(162,62,50,0.3)",
            background: "rgba(162,62,50,0.04)",
          }}
          className="fade-in-up"
        >
          {todayIsHoliday ? (
            <>
              <p style={{ margin: "0 0 0.6rem", fontSize: "0.9rem" }}>
                <strong>🏖️ Today is marked as a holiday</strong>
                {holidayReason ? ` — "${holidayReason}"` : ""}
              </p>
              <p style={{ margin: "0 0 0.8rem", fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                All sessions on {date} are excluded from Analytics percentages.
              </p>
              <button
                style={{ ...styles.addBtn, background: "var(--brick)" }}
                className="hover-lift"
                onClick={handleRemoveHoliday}
                disabled={holidayBusy}
              >
                {holidayBusy ? "Removing…" : "Remove Holiday"}
              </button>
            </>
          ) : (
            <>
              <h4 style={{ margin: "0 0 0.5rem" }}>Mark {date} as a holiday</h4>
              <p style={{ margin: "0 0 0.7rem", fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                Holiday sessions are excluded from student attendance percentages in Analytics and shown on the Calendar.
              </p>
              <div style={styles.addRow}>
                <input
                  style={{ ...styles.addInput, flex: 1 }}
                  placeholder="Reason (optional — e.g. Diwali, sports day)"
                  value={holidayInput}
                  onChange={(e) => setHolidayInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleMarkHoliday()}
                />
                <button
                  style={{ ...styles.addBtn, background: "var(--brick)" }}
                  className="hover-lift"
                  onClick={handleMarkHoliday}
                  disabled={holidayBusy}
                >
                  {holidayBusy ? "Marking…" : "Mark Holiday"}
                </button>
              </div>
            </>
          )}
          {holidayMsg && (
            <p style={{ marginTop: "0.6rem", fontSize: "0.85rem", color: todayIsHoliday ? "var(--brick)" : "var(--forest)" }}>
              {holidayMsg}
            </p>
          )}
        </div>
      )}

      {promoting && (
        <form onSubmit={handlePromote} style={styles.managePanel} className="fade-in-up">
          <h4 style={{ margin: "0 0 0.4rem" }}>
            Promote to {upcomingYear}-{sectionId?.split("-")[1]}-{sectionId?.split("-")[2]}
          </h4>
          <p style={{ margin: "0 0 0.6rem", fontSize: "0.85rem", color: "var(--ink-soft)" }}>
            This creates a new section for next year and copies your current {roster.length}-student
            roster into it. Attendance history stays with {sectionId} and does not carry over — the new
            section starts clean. This section ({sectionId}) is not deleted or changed.
          </p>
          {!promotedTo && (
            <div style={styles.addRow}>
              <input
                type="password"
                inputMode="numeric"
                style={styles.addInput}
                placeholder={`Current PIN (for ${sectionId})`}
                value={promoteCurrentPin}
                onChange={(e) => setPromoteCurrentPin(e.target.value)}
              />
              <input
                type="password"
                inputMode="numeric"
                style={styles.addInput}
                placeholder="New PIN (4–6 digits)"
                value={promoteNewPin}
                onChange={(e) => setPromoteNewPin(e.target.value)}
              />
              <input
                type="password"
                inputMode="numeric"
                style={styles.addInput}
                placeholder="Confirm new PIN"
                value={promoteConfirmPin}
                onChange={(e) => setPromoteConfirmPin(e.target.value)}
              />
              <button type="submit" className="hover-lift" style={styles.addBtn} disabled={promoteBusy}>
                {promoteBusy ? "Creating…" : "Create & Copy Roster"}
              </button>
            </div>
          )}
          {promoteMsg && (
            <p style={{ marginTop: "0.6rem", fontSize: "0.85rem", color: promotedTo ? "var(--forest)" : "var(--brick)" }}>
              {promoteMsg}
            </p>
          )}
        </form>
      )}

      {changingPin && (
        <form onSubmit={handleChangePin} style={styles.managePanel} className="fade-in-up">
          <h4 style={{ margin: "0 0 0.6rem" }}>Change your section's login PIN</h4>
          <div style={styles.addRow}>
            <input
              type="password"
              inputMode="numeric"
              style={styles.addInput}
              placeholder="Current PIN"
              value={currentPinInput}
              onChange={(e) => setCurrentPinInput(e.target.value)}
            />
            <input
              type="password"
              inputMode="numeric"
              style={styles.addInput}
              placeholder="New PIN (4–6 digits)"
              value={newPinInput}
              onChange={(e) => setNewPinInput(e.target.value)}
            />
            <input
              type="password"
              inputMode="numeric"
              style={styles.addInput}
              placeholder="Confirm new PIN"
              value={confirmPinInput}
              onChange={(e) => setConfirmPinInput(e.target.value)}
            />
            <button type="submit" className="hover-lift" style={styles.addBtn} disabled={pinChangeBusy}>
              {pinChangeBusy ? "Saving…" : "Update PIN"}
            </button>
          </div>
          {pinChangeMsg && (
            <p style={{ marginTop: "0.6rem", fontSize: "0.85rem", color: pinChangeMsg.startsWith("PIN updated") ? "var(--forest)" : "var(--brick)" }}>
              {pinChangeMsg}
            </p>
          )}
        </form>
      )}

      {managing && (
        <div style={styles.managePanel} className="fade-in-up">
          <h4 style={{ margin: "0 0 0.6rem" }}>Add a student</h4>
          <div style={styles.addRow}>
            <input
              style={styles.addInput}
              placeholder="Roll number"
              value={newRoll}
              onChange={(e) => setNewRoll(e.target.value)}
            />
            <input
              style={{ ...styles.addInput, flex: 1 }}
              placeholder="Full name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button style={styles.addBtn} className="hover-lift" onClick={handleAddStudent}>Add</button>
          </div>
          {manageMsg && <p style={{ color: "var(--ink-soft)", fontSize: "0.85rem", margin: "0.4rem 0 0" }}>{manageMsg}</p>}

          <hr style={{ border: "none", borderTop: "1px dashed var(--line)", margin: "1.2rem 0" }} />

          <h4 style={{ margin: "0 0 0.4rem" }}>📁 Bulk Roster Upload (CSV / Excel)</h4>
          <p style={{ color: "var(--ink-soft)", fontSize: "0.82rem", margin: "0 0 0.8rem" }}>
            Upload a <code>.csv</code>, <code>.xlsx</code>, or <code>.xls</code> file with columns: <strong>Roll Number</strong> and <strong>Name</strong>.
          </p>

          <input
            type="file"
            ref={fileInputRef}
            accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />

          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              style={styles.actionBtn}
              className="hover-lift"
              onClick={() => fileInputRef.current?.click()}
            >
              Choose File
            </button>
            {uploadPreview && (
              <span style={{ fontSize: "0.85rem", color: "var(--forest)", fontWeight: 600 }}>
                {uploadPreview.students.length} students found
              </span>
            )}
          </div>

          {uploadPreview && (
            <div style={{ marginTop: "1rem", background: "rgba(0,0,0,0.02)", padding: "0.8rem", borderRadius: "4px", border: "1px solid var(--line)" }}>
              {uploadPreview.errors.length > 0 && (
                <div style={{ marginBottom: "0.6rem", color: "var(--brick)", fontSize: "0.8rem" }}>
                  <strong>Warnings:</strong>
                  <ul style={{ margin: "0.2rem 0 0.4rem 1.2rem", padding: 0 }}>
                    {uploadPreview.errors.slice(0, 3).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                    {uploadPreview.errors.length > 3 && (
                      <li>...and {uploadPreview.errors.length - 3} more issue(s)</li>
                    )}
                  </ul>
                </div>
              )}

              <p style={{ margin: "0 0 0.4rem", fontSize: "0.8rem", color: "var(--ink-soft)" }}>
                Preview (first {Math.min(uploadPreview.students.length, 3)} of {uploadPreview.students.length}):
              </p>
              <div style={{ maxHeight: "120px", overflowY: "auto", fontSize: "0.8rem", fontFamily: "var(--mono)", marginBottom: "0.8rem" }}>
                {uploadPreview.students.slice(0, 5).map((s, i) => (
                  <div key={i} style={{ padding: "0.2rem 0", borderBottom: "1px solid rgba(0,0,0,0.05)" }}>
                    <strong>{s.rollNumber}</strong> — {s.name}
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button
                  type="button"
                  style={styles.addBtn}
                  className="hover-lift"
                  onClick={handleImportConfirm}
                  disabled={uploading || uploadPreview.students.length === 0}
                >
                  {uploading ? "Importing…" : `Confirm & Import ${uploadPreview.students.length} Students`}
                </button>
                <button
                  type="button"
                  style={styles.actionBtn}
                  className="hover-lift"
                  onClick={() => setUploadPreview(null)}
                  disabled={uploading}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {uploadMsg && (
            <p
              style={{
                marginTop: "0.6rem",
                fontSize: "0.85rem",
                color: uploadMsg.includes("failed") || uploadMsg.includes("Couldn't") ? "var(--brick)" : "var(--forest)",
                fontWeight: 600,
              }}
            >
              {uploadMsg}
            </p>
          )}

          <p style={{ color: "var(--ink-soft)", fontSize: "0.8rem", marginTop: "1rem" }}>
            Click the ✕ next to a student below to remove them from the roster.
          </p>
        </div>
      )}

      {/* Read-only view once posted (not editing, not managing) — shows the
          time each student's status was last set. */}
      {posted && !editing && !managing && (() => {
        const presentList = roster.filter((s) => status[s.rollNumber] === "present");
        const absentList = roster.filter((s) => status[s.rollNumber] !== "present");
        return (
          <>
            <h4 style={{ ...styles.groupHeading, color: "var(--forest)" }} className="fade-in-up">
              ✅ Present ({presentList.length})
            </h4>
            <div style={styles.table} className="fade-in-up fade-in-up-delay-2">
              <div style={styles.tableHeadRow}>
                <span style={{ ...styles.cell, flex: "0 0 140px" }}>Roll No.</span>
                <span style={styles.cell}>Name</span>
                <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right" }}>Time</span>
              </div>
              {presentList.length === 0 && (
                <p style={{ padding: "0.8rem 1rem", color: "var(--ink-soft)", fontSize: "0.85rem" }}>
                  No students present.
                </p>
              )}
              {presentList.map((s, idx) => (
                <div
                  key={s.rollNumber}
                  className="row-transition row-stagger"
                  style={{ ...styles.row, "--i": idx, background: "var(--forest-tint)" }}
                >
                  <span style={{ ...styles.cell, flex: "0 0 140px", fontFamily: "var(--mono)" }}>
                    {s.rollNumber}
                  </span>
                  <span style={styles.cell}>{s.name}</span>
                  <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right", color: "var(--ink-soft)", fontSize: "0.8rem" }}>
                    {formatTime(timestamps[s.rollNumber])}
                  </span>
                </div>
              ))}
            </div>

            <h4 style={{ ...styles.groupHeading, color: "var(--brick)", marginTop: "1.4rem" }} className="fade-in-up">
              ❌ Absent ({absentList.length})
            </h4>
            <div style={styles.table} className="fade-in-up fade-in-up-delay-2">
              <div style={styles.tableHeadRow}>
                <span style={{ ...styles.cell, flex: "0 0 140px" }}>Roll No.</span>
                <span style={styles.cell}>Name</span>
                <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right" }}>Time</span>
              </div>
              {absentList.length === 0 && (
                <p style={{ padding: "0.8rem 1rem", color: "var(--ink-soft)", fontSize: "0.85rem" }}>
                  No students absent.
                </p>
              )}
              {absentList.map((s, idx) => (
                <div
                  key={s.rollNumber}
                  className="row-transition row-stagger"
                  style={{ ...styles.row, "--i": idx, background: "var(--brick-tint)" }}
                >
                  <span style={{ ...styles.cell, flex: "0 0 140px", fontFamily: "var(--mono)" }}>
                    {s.rollNumber}
                  </span>
                  <span style={styles.cell}>{s.name}</span>
                  <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right", color: "var(--ink-soft)", fontSize: "0.8rem" }}>
                    {formatTime(timestamps[s.rollNumber])}
                  </span>
                </div>
              ))}
            </div>
          </>
        );
      })()}

      {(showEditableTable || managing) && (
        <>
          {!managing && (
            <div style={styles.actionsRow}>
              <button style={styles.actionBtn} className="hover-lift" onClick={selectAll}>Select All</button>
              <button style={styles.actionBtn} className="hover-lift" onClick={removeAll}>Remove All</button>
            </div>
          )}

          <div style={styles.table} className="fade-in-up fade-in-up-delay-2">
            <div style={styles.tableHeadRow}>
              {!managing && <span style={{ ...styles.cell, flex: "0 0 60px" }}>✓</span>}
              <span style={{ ...styles.cell, flex: "0 0 140px" }}>Roll No.</span>
              <span style={styles.cell}>Name</span>
              {!managing && <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right" }}>Time</span>}
              {managing && <span style={{ ...styles.cell, flex: "0 0 50px" }}></span>}
            </div>
            {roster.map((s, idx) => {
              const present = status[s.rollNumber] === "present";
              return (
                <div
                  key={s.rollNumber}
                  className={`row-transition row-stagger${bouncingRoll === s.rollNumber ? " tap-bounce" : ""}`}
                  style={{
                    ...styles.row,
                    "--i": idx,
                    background: managing
                      ? "transparent"
                      : present
                      ? "var(--forest-tint)"
                      : "var(--brick-tint)",
                    cursor: managing ? "default" : "pointer",
                  }}
                  onClick={managing ? undefined : () => toggleStudent(s.rollNumber)}
                >
                  {!managing && (
                    <span style={{ ...styles.cell, flex: "0 0 60px" }}>
                      {present ? "✅" : "❌"}
                    </span>
                  )}
                  <span style={{ ...styles.cell, flex: "0 0 140px", fontFamily: "var(--mono)" }}>
                    {s.rollNumber}
                  </span>
                  <span style={styles.cell}>{s.name}</span>
                  {!managing && (
                    <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right", color: "var(--ink-soft)", fontSize: "0.8rem" }}>
                      {formatTime(timestamps[s.rollNumber])}
                    </span>
                  )}
                  {managing && (
                    <span style={{ ...styles.cell, flex: "0 0 50px", textAlign: "right" }}>
                      <button
                        style={styles.removeBtn}
                        onClick={() => handleRemoveStudent(s.rollNumber, s.name)}
                      >
                        ✕
                      </button>
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {!managing && (
            <div style={styles.footerActions}>
              <button style={styles.saveBtn} className="hover-lift" onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : posted ? "Save Changes" : "Post Attendance"}
              </button>
              <button style={styles.actionBtn} className="hover-lift" onClick={handleCopy}>Copy Attendance</button>
              {posted && (
                <button style={styles.actionBtn} className="hover-lift" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              )}
            </div>
          )}
        </>
      )}

      {savedMsg && <p style={styles.savedMsg} className="fade-in-up">{savedMsg}</p>}

      <p style={{ marginTop: "2rem" }}>
        <a href="/analytics" style={{ color: "var(--forest)", marginRight: "1.5rem" }}>📊 Analytics →</a>
        <a href="/calendar" style={{ color: "var(--forest)", marginRight: "1.5rem" }}>📅 History →</a>
        <a href="/faculty" style={{ color: "var(--forest)" }}>Faculty view (public) →</a>
      </p>
    </div>
  );
}

const styles = {
  groupHeading: {
    fontSize: "0.95rem",
    fontWeight: 700,
    margin: "0 0 0.5rem",
  },
  page: {
    minHeight: "100vh",
    padding: "1.5rem",
    maxWidth: "700px",
    margin: "0 auto",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "1rem",
  },
  title: { margin: 0, fontSize: "1.7rem" },
  subtitle: { margin: 0, color: "var(--ink-soft)", fontSize: "0.9rem", fontFamily: "var(--mono)" },
  headerRight: { textAlign: "right" },
  logoutBtn: {
    background: "var(--paper-raised)",
    color: "var(--ink)",
    border: "1px solid var(--line)",
    padding: "0.35rem 0.8rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "0.8rem",
  },
  sessionToggle: {
    position: "relative",
    display: "flex",
    gap: 0,
    marginBottom: "1rem",
    border: "1px solid var(--line)",
    borderRadius: "6px",
    padding: "3px",
    background: "var(--paper-raised)",
  },
  sessionThumb: {
    position: "absolute",
    top: "3px",
    left: "3px",
    width: "calc(50% - 3px)",
    height: "calc(100% - 6px)",
    borderRadius: "4px",
    background: "var(--forest)",
    transition: "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
  },
  sessionBtn: {
    position: "relative",
    zIndex: 1,
    flex: 1,
    padding: "0.6rem",
    borderRadius: "4px",
    border: "none",
    background: "transparent",
    color: "var(--ink-soft)",
    cursor: "pointer",
    fontSize: "0.9rem",
    fontWeight: 600,
    transition: "color 0.2s ease",
  },
  sessionBtnActive: {
    color: "var(--paper)",
  },
  postedBanner: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "var(--forest-tint)",
    border: "1px solid rgba(47,110,82,0.3)",
    borderRadius: "4px",
    padding: "0.9rem 1.1rem",
    marginBottom: "1rem",
    flexWrap: "wrap",
    gap: "0.6rem",
    color: "var(--forest)",
  },
  editBtn: {
    background: "var(--forest)",
    color: "var(--paper)",
    border: "none",
    padding: "0.45rem 0.9rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "0.85rem",
  },
  manageRow: { display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginBottom: "0.8rem", flexWrap: "wrap" },
  manageToggleBtn: {
    background: "var(--paper-raised)",
    color: "var(--ink)",
    border: "1px dashed var(--line)",
    padding: "0.4rem 0.9rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "0.8rem",
  },
  managePanel: {
    background: "var(--paper-raised)",
    border: "1px dashed var(--line)",
    borderRadius: "4px",
    padding: "1rem 1.1rem",
    marginBottom: "1.2rem",
  },
  addRow: { display: "flex", gap: "0.5rem", flexWrap: "wrap" },
  addInput: {
    padding: "0.5rem 0.7rem",
    borderRadius: "4px",
    border: "1px solid var(--line)",
    background: "var(--paper-raised)",
    color: "var(--ink)",
    fontSize: "0.9rem",
    minWidth: "120px",
  },
  addBtn: {
    background: "var(--forest)",
    color: "var(--paper)",
    border: "none",
    padding: "0.5rem 1rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "0.85rem",
  },
  removeBtn: {
    background: "transparent",
    color: "var(--brick)",
    border: "1px solid rgba(162,62,50,0.35)",
    borderRadius: "4px",
    width: "28px",
    height: "28px",
    cursor: "pointer",
    fontSize: "0.85rem",
  },
  actionsRow: { display: "flex", gap: "0.6rem", marginBottom: "1rem" },
  actionBtn: {
    background: "var(--paper-raised)",
    color: "var(--ink)",
    border: "1px solid var(--line)",
    padding: "0.5rem 1rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontSize: "0.85rem",
  },
  table: {
    border: "1px solid var(--line)",
    borderRadius: "4px",
    overflow: "hidden",
    marginBottom: "1.5rem",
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
  row: {
    display: "flex",
    padding: "0.55rem 1rem",
    borderBottom: "1px solid var(--line)",
    alignItems: "center",
    fontSize: "0.9rem",
  },
  cell: { flex: 1 },
  footerActions: { display: "flex", gap: "0.6rem", flexWrap: "wrap" },
  saveBtn: {
    background: "var(--forest)",
    color: "var(--paper)",
    border: "none",
    padding: "0.6rem 1.2rem",
    borderRadius: "4px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "0.9rem",
  },
  savedMsg: { marginTop: "1rem", color: "var(--forest)", fontSize: "0.9rem" },
  holidayBanner: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "rgba(162, 62, 50, 0.08)",
    border: "1px solid rgba(162, 62, 50, 0.3)",
    borderRadius: "6px",
    padding: "0.75rem 1rem",
    marginBottom: "1rem",
    color: "var(--brick)",
    fontSize: "0.9rem",
  },
  holidayRemoveBtn: {
    background: "transparent",
    color: "var(--brick)",
    border: "1px solid rgba(162, 62, 50, 0.4)",
    borderRadius: "4px",
    padding: "0.3rem 0.6rem",
    fontSize: "0.75rem",
    fontWeight: 600,
    cursor: "pointer",
  },
};

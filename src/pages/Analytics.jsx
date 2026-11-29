// src/pages/Analytics.jsx
import { useEffect, useMemo, useState } from "react";
import { useSession } from "../context/SessionContext";
import useCountUp from "../useCountUp";
import {
  getAllAttendanceForSection,
  getEffectiveRoster,
  getHolidays,
  getSemestersForSection,
  defaultSemesterForSection,
} from "../firestoreHelpers";
import { SECTIONS } from "../data/sections";

const getStatus = (v) => (typeof v === "string" ? v : v?.status);

export default function Analytics() {
  const { sectionId } = useSession();
  const availableSemesters = useMemo(() => getSemestersForSection(sectionId), [sectionId]);
  const [selectedSemester, setSelectedSemester] = useState(() => defaultSemesterForSection(sectionId));

  const [roster, setRoster] = useState([]);
  const [allValidRecords, setAllValidRecords] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [sortBy, setSortBy] = useState("pct-asc"); // lowest attendance first, easiest to spot problems
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  useEffect(() => {
    if (!sectionId) return;
    setSelectedSemester(defaultSemesterForSection(sectionId));
    Promise.all([
      getEffectiveRoster(sectionId),
      getAllAttendanceForSection(sectionId),
      getHolidays(sectionId),
    ]).then(([r, records, holidaysList]) => {
      const sorted = [...r].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
      setRoster(sorted);
      setHolidays(holidaysList || []);

      const holidayDates = new Set((holidaysList || []).map((h) => h.date));
      // Exclude records posted on marked holiday dates from attendance statistics
      const validRecords = records.filter((rec) => !holidayDates.has(rec.date));
      setAllValidRecords(validRecords);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  // Filter attendance records by the selected semester
  const semesterRecords = useMemo(() => {
    if (selectedSemester === "all") return allValidRecords;
    return allValidRecords.filter((rec) => {
      const recSem = rec.semester || defaultSemesterForSection(rec.sectionId || sectionId);
      return recSem === selectedSemester;
    });
  }, [allValidRecords, selectedSemester, sectionId]);

  // Compute student attendance summary for the active semester filter
  const { rows, totalSessions } = useMemo(() => {
    if (!roster.length && !allValidRecords.length) {
      return { rows: null, totalSessions: 0 };
    }

    const attended = {};
    roster.forEach((s) => (attended[s.rollNumber] = 0));

    semesterRecords.forEach((rec) => {
      Object.entries(rec.records || {}).forEach(([roll, v]) => {
        if (getStatus(v) === "present" && roll in attended) {
          attended[roll] += 1;
        }
      });
    });

    const total = semesterRecords.length;
    const computed = roster.map((s) => {
      const present = attended[s.rollNumber] || 0;
      const pct = total === 0 ? 0 : (present / total) * 100;
      return { ...s, present, total, pct };
    });

    return { rows: computed, totalSessions: total };
  }, [roster, semesterRecords, allValidRecords.length]);

  const sortedRows = rows
    ? [...rows].sort((a, b) => {
        if (sortBy === "pct-asc") return a.pct - b.pct;
        if (sortBy === "pct-desc") return b.pct - a.pct;
        return a.rollNumber.localeCompare(b.rollNumber);
      })
    : [];

  // --- Monthly export: a per-date/session register, like a physical
  // attendance sheet, plus a present/total/% summary column. ---
  const monthOptions = [...new Set(semesterRecords.map((r) => r.date.slice(0, 7)))].sort().reverse();
  const monthLabel = (ym) => {
    const [y, m] = ym.split("-");
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  };
  const shortDate = (dateStr) => {
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
  };

  const exportMonthlyCSV = () => {
    const monthRecords = semesterRecords.filter((r) => r.date.startsWith(selectedMonth));
    const sessionCols = [...monthRecords]
      .map((r) => ({ date: r.date, session: r.session }))
      .sort((a, b) => (a.date === b.date ? a.session.localeCompare(b.session) : a.date.localeCompare(b.date)));

    if (sessionCols.length === 0) {
      alert(`No attendance was posted for ${sectionId} in ${monthLabel(selectedMonth)}.`);
      return;
    }

    const header = [
      "Roll No.",
      "Name",
      ...sessionCols.map((c) => `${shortDate(c.date)} ${c.session === "morning" ? "AM" : "PM"}`),
      "Present",
      "Total",
      "%",
    ];

    const dataRows = roster.map((s) => {
      let present = 0;
      const cells = sessionCols.map((c) => {
        const rec = monthRecords.find((r) => r.date === c.date && r.session === c.session);
        const status = rec ? getStatus(rec.records[s.rollNumber]) : undefined;
        if (status === "present") {
          present += 1;
          return "P";
        }
        if (status === "absent") return "A";
        return "—";
      });
      const total = sessionCols.length;
      const pct = total ? ((present / total) * 100).toFixed(1) : "0.0";
      return [s.rollNumber, s.name, ...cells, present, total, `${pct}%`];
    });

    const csv = [header, ...dataRows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sectionId}_${selectedSemester}_${selectedMonth}_attendance.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const animatedSessions = useCountUp(totalSessions);
  const [barsIn, setBarsIn] = useState(false);
  useEffect(() => {
    setBarsIn(false);
    if (!rows) return;
    const t = setTimeout(() => setBarsIn(true), 40);
    return () => clearTimeout(t);
  }, [rows, sortBy]);

  const pctColor = (pct) => {
    if (pct >= 75) return "var(--forest)";
    if (pct >= 50) return "var(--blue)";
    return "var(--brick)";
  };

  return (
    <div style={styles.page}>
      <header style={styles.header} className="fade-in-up">
        <div>
          <h1 style={styles.title}>{sectionId} · Analytics</h1>
          <p style={styles.subtitle}>
            {animatedSessions} session{totalSessions === 1 ? "" : "s"} in {selectedSemester === "all" ? "All Semesters" : selectedSemester}
            {holidays.length > 0 && ` (${holidays.length} holiday${holidays.length === 1 ? "" : "s"} excluded)`}
          </p>
        </div>
        <a href="/dashboard" style={styles.backLink}>← Back to attendance</a>
      </header>

      {/* ── Semester Filter Pills ────────────────────────────────────────── */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", alignItems: "center", flexWrap: "wrap" }} className="fade-in-up">
        <span style={{ fontSize: "0.85rem", color: "var(--ink-soft)", fontWeight: 600 }}>Semester:</span>
        {availableSemesters.map((sem) => (
          <button
            key={sem}
            type="button"
            className="hover-lift"
            onClick={() => setSelectedSemester(sem)}
            style={{
              border: selectedSemester === sem ? "1px solid var(--forest)" : "1px solid var(--line)",
              background: selectedSemester === sem ? "var(--forest)" : "var(--paper-raised)",
              color: selectedSemester === sem ? "var(--paper)" : "var(--ink)",
              padding: "0.35rem 0.9rem",
              borderRadius: "20px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {sem}
          </button>
        ))}
        <button
          type="button"
          className="hover-lift"
          onClick={() => setSelectedSemester("all")}
          style={{
            border: selectedSemester === "all" ? "1px solid var(--forest)" : "1px solid var(--line)",
            background: selectedSemester === "all" ? "var(--forest)" : "var(--paper-raised)",
            color: selectedSemester === "all" ? "var(--paper)" : "var(--ink-soft)",
            padding: "0.35rem 0.9rem",
            borderRadius: "20px",
            fontSize: "0.85rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          All (Cumulative)
        </button>
      </div>

      <div style={styles.sortRow} className="fade-in-up fade-in-up-delay-1">
        <label style={styles.sortLabel}>Sort by</label>
        <select
          style={styles.select}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="pct-asc">Lowest attendance first</option>
          <option value="pct-desc">Highest attendance first</option>
          <option value="roll">Roll number</option>
        </select>

        <label style={{ ...styles.sortLabel, marginLeft: "0.8rem" }}>Month</label>
        <select
          style={styles.select}
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          disabled={monthOptions.length === 0}
        >
          {monthOptions.length === 0 && <option>No data yet</option>}
          {monthOptions.map((ym) => (
            <option key={ym} value={ym}>{monthLabel(ym)}</option>
          ))}
        </select>

        <button
          style={styles.exportBtn}
          className="hover-lift"
          onClick={exportMonthlyCSV}
          disabled={monthOptions.length === 0}
        >
          ⬇ Export Monthly Attendance
        </button>
      </div>

      {rows === null && <p style={{ color: "var(--ink-soft)" }} className="fade-in-up">Loading...</p>}

      {rows !== null && totalSessions === 0 && (
        <p style={{ color: "var(--ink-soft)" }} className="fade-in-up">
          No attendance recorded for {selectedSemester === "all" ? "this section" : selectedSemester} yet.
        </p>
      )}

      {rows !== null && totalSessions > 0 && (
        <div style={styles.table} className="fade-in-up fade-in-up-delay-2">
          <div style={styles.tableHeadRow}>
            <span style={{ ...styles.cell, flex: "0 0 140px" }}>Roll No.</span>
            <span style={styles.cell}>Name</span>
            <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right" }}>
              Present
            </span>
            <span style={{ ...styles.cell, flex: "0 0 120px" }}></span>
            <span style={{ ...styles.cell, flex: "0 0 60px", textAlign: "right" }}>
              %
            </span>
          </div>
          {sortedRows.map((r, idx) => (
            <div key={r.rollNumber} className="row-transition row-stagger" style={{ ...styles.row, "--i": idx }}>
              <span style={{ ...styles.cell, flex: "0 0 140px", fontFamily: "var(--mono)" }}>
                {r.rollNumber}
              </span>
              <span style={styles.cell}>{r.name}</span>
              <span style={{ ...styles.cell, flex: "0 0 90px", textAlign: "right", fontFamily: "var(--mono)" }}>
                {r.present}/{r.total}
              </span>
              <span style={{ ...styles.cell, flex: "0 0 120px" }}>
                <span style={styles.barTrack}>
                  <span
                    style={{
                      ...styles.barFill,
                      width: barsIn ? `${r.pct}%` : "0%",
                      background: pctColor(r.pct),
                    }}
                  />
                </span>
              </span>
              <span
                style={{
                  ...styles.cell,
                  flex: "0 0 60px",
                  textAlign: "right",
                  color: pctColor(r.pct),
                  fontWeight: 600,
                  fontFamily: "var(--mono)",
                }}
              >
                {r.pct.toFixed(0)}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "1.5rem",
    maxWidth: "750px",
    margin: "0 auto",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "1.2rem",
    flexWrap: "wrap",
    gap: "0.5rem",
  },
  title: { margin: 0, fontSize: "1.6rem" },
  subtitle: { margin: 0, color: "var(--ink-soft)", fontSize: "0.9rem", fontFamily: "var(--mono)" },
  backLink: { color: "var(--forest)", fontSize: "0.85rem", textDecoration: "none" },
  sortRow: { display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1.2rem", flexWrap: "wrap" },
  exportBtn: {
    marginLeft: "auto",
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
    background: "var(--forest)",
    color: "var(--paper)",
    border: "none",
    padding: "0.5rem 0.9rem",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "0.82rem",
    fontWeight: 600,
  },
  sortLabel: { color: "var(--ink-soft)", fontSize: "0.85rem" },
  select: {
    padding: "0.4rem 0.6rem",
    borderRadius: "4px",
    border: "1px solid var(--line)",
    background: "var(--paper-raised)",
    color: "var(--ink)",
    fontSize: "0.85rem",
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
  row: {
    display: "flex",
    padding: "0.55rem 1rem",
    borderBottom: "1px solid var(--line)",
    alignItems: "center",
    fontSize: "0.9rem",
  },
  cell: { flex: 1 },
  barTrack: {
    display: "block",
    height: "6px",
    borderRadius: "3px",
    background: "rgba(47,110,82,0.09)",
    overflow: "hidden",
  },
  barFill: {
    display: "block",
    height: "100%",
    borderRadius: "3px",
    transition: "width 0.6s cubic-bezier(0.22, 1, 0.36, 1)",
  },
};

// src/pages/Analytics.jsx
import { useEffect, useMemo, useState } from "react";
import {
  TrendingUp,
  Search,
  Download,
  AlertTriangle,
  CheckCircle2,
  Users,
  BookOpen,
  ArrowLeft,
  Calendar,
  Filter,
} from "lucide-react";
import { useSession } from "../context/SessionContext";
import useCountUp from "../useCountUp";
import ThemeToggle from "../components/ThemeToggle";
import {
  getAllAttendanceForSection,
  getEffectiveRoster,
  getHolidays,
  getSemestersForSection,
  defaultSemesterForSection,
} from "../firestoreHelpers";

const getStatus = (v) => (typeof v === "string" ? v : v?.status);
const getHalfDayLeave = (v) => (typeof v === "object" && v !== null ? !!v.halfDayLeave : false);
const getOnDuty = (v) => (typeof v === "object" && v !== null ? !!v.onDuty : false);

export default function Analytics() {
  const { sectionId } = useSession();
  const availableSemesters = useMemo(() => getSemestersForSection(sectionId), [sectionId]);
  const [selectedSemester, setSelectedSemester] = useState(() => {
    try {
      const saved = localStorage.getItem(`selected_semester_${sectionId}`);
      if (saved && (saved === "all" || getSemestersForSection(sectionId).includes(saved))) return saved;
    } catch (e) {}
    return defaultSemesterForSection(sectionId);
  });
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [shortageOnly, setShortageOnly] = useState(false);

  const [roster, setRoster] = useState([]);
  const [allValidRecords, setAllValidRecords] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [sortBy, setSortBy] = useState("pct-asc"); // lowest attendance first
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  useEffect(() => {
    if (!sectionId) return;
    try {
      const saved = localStorage.getItem(`selected_semester_${sectionId}`);
      if (saved && (saved === "all" || availableSemesters.includes(saved))) {
        setSelectedSemester(saved);
      } else {
        setSelectedSemester(defaultSemesterForSection(sectionId));
      }
    } catch (e) {
      setSelectedSemester(defaultSemesterForSection(sectionId));
    }
    Promise.all([
      getEffectiveRoster(sectionId),
      getAllAttendanceForSection(sectionId),
      getHolidays(sectionId),
    ]).then(([r, records, holidaysList]) => {
      const sorted = [...r].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
      setRoster(sorted);
      setHolidays(holidaysList || []);

      const holidayDates = new Set((holidaysList || []).map((h) => h.date));
      // Exclude records posted on marked holiday dates and Sundays from attendance statistics
      const validRecords = records.filter((rec) => {
        if (holidayDates.has(rec.date)) return false;
        if (rec.date) {
          const d = new Date(rec.date + "T00:00:00");
          if (d.getDay() === 0) return false;
        }
        return true;
      });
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

  // Extract all distinct subjects from the semester's attendance records
  const subjectsMap = useMemo(() => {
    const map = {};
    semesterRecords.forEach((rec) => {
      const details = rec.classDetails;
      if (details?.subject) {
        const sub = details.subject;
        if (!map[sub]) {
          map[sub] = {
            subject: sub,
            subjectFull: details.subjectFull || sub,
            subjectCode: details.subjectCode || "",
            faculty: details.faculty || "",
            type: details.type || "theory",
            classesCount: 0,
            totalHours: 0,
            attendedByStudent: {}, // rollNumber -> count
          };
        }
        map[sub].classesCount += 1;
        const hours = details.hours || 1;
        map[sub].totalHours += hours;
        Object.entries(rec.records || {}).forEach(([roll, v]) => {
          if (getStatus(v) === "present") {
            map[sub].attendedByStudent[roll] = (map[sub].attendedByStudent[roll] || 0) + hours;
          }
        });
      }
    });
    return map;
  }, [semesterRecords]);

  const subjectsList = useMemo(() => Object.values(subjectsMap), [subjectsMap]);

  // Compute student attendance summary for the active semester filter & selected subject
  const { rows, totalSessions } = useMemo(() => {
    if (!roster.length && !allValidRecords.length) {
      return { rows: null, totalSessions: 0 };
    }

    if (selectedSubject !== "all" && subjectsMap[selectedSubject]) {
      const subInfo = subjectsMap[selectedSubject];
      const total = subInfo.totalHours || subInfo.classesCount;
      const computed = roster.map((s) => {
        const present = subInfo.attendedByStudent[s.rollNumber] || 0;
        const pct = total === 0 ? 0 : (present / total) * 100;
        return { ...s, present, total, pct };
      });
      return { rows: computed, totalSessions: total };
    }

    const attended = {};
    const halfDayCounts = {};
    const onDutyCounts = {};
    roster.forEach((s) => {
      attended[s.rollNumber] = 0;
      halfDayCounts[s.rollNumber] = 0;
      onDutyCounts[s.rollNumber] = 0;
    });

    let totalCumulativeHours = 0;
    semesterRecords.forEach((rec) => {
      const weight = (rec.classDetails && rec.classDetails.hours) || 1;
      totalCumulativeHours += weight;
      Object.entries(rec.records || {}).forEach(([roll, v]) => {
        if (getStatus(v) === "present" && roll in attended) {
          attended[roll] += weight;
        }
        if (getHalfDayLeave(v) && roll in halfDayCounts) {
          halfDayCounts[roll] += 1;
        }
        if (getOnDuty(v) && roll in onDutyCounts) {
          onDutyCounts[roll] += 1;
        }
      });
    });

    const total = totalCumulativeHours || semesterRecords.length;
    const computed = roster.map((s) => {
      const present = attended[s.rollNumber] || 0;
      const pct = total === 0 ? 0 : (present / total) * 100;
      return {
        ...s,
        present,
        total,
        pct,
        halfDayLeaves: halfDayCounts[s.rollNumber] || 0,
        onDutyCount: onDutyCounts[s.rollNumber] || 0,
      };
    });

    return { rows: computed, totalSessions: total };
  }, [roster, semesterRecords, allValidRecords.length, selectedSubject, subjectsMap]);

  const sortedRows = useMemo(() => {
    if (!rows) return [];
    return [...rows].sort((a, b) => {
      if (sortBy === "pct-asc") return a.pct - b.pct;
      if (sortBy === "pct-desc") return b.pct - a.pct;
      return a.rollNumber.localeCompare(b.rollNumber);
    });
  }, [rows, sortBy]);

  const filteredRows = useMemo(() => {
    if (!sortedRows) return [];
    let list = sortedRows;
    if (shortageOnly) {
      list = list.filter((r) => r.pct < 75);
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(
      (r) => r.rollNumber.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)
    );
  }, [sortedRows, searchQuery, shortageOnly]);

  const classAvg = useMemo(() => {
    if (!rows || rows.length === 0) return 0;
    return (rows.reduce((acc, r) => acc + r.pct, 0) / rows.length).toFixed(1);
  }, [rows]);

  const shortageCount = useMemo(() => {
    if (!rows) return 0;
    return rows.filter((r) => r.pct < 75).length;
  }, [rows]);

  const benchmarkCount = useMemo(() => {
    if (!rows) return 0;
    return rows.filter((r) => r.pct >= 75).length;
  }, [rows]);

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
      ...sessionCols.map((c) => {
        const rec = monthRecords.find((r) => r.date === c.date && r.session === c.session);
        const sub = rec?.classDetails?.subject;
        const tag = sub ? sub : c.session === "morning" ? "AM" : c.session === "afternoon" ? "PM" : c.session;
        return `${shortDate(c.date)} ${tag}`;
      }),
      "Attended (Hrs)",
      "Total (Hrs)",
      "%",
    ];

    const dataRows = roster.map((s) => {
      let present = 0;
      let totalHours = 0;
      const cells = sessionCols.map((c) => {
        const rec = monthRecords.find((r) => r.date === c.date && r.session === c.session);
        const weight = (rec && rec.classDetails && rec.classDetails.hours) || 1;
        totalHours += weight;
        const status = rec ? getStatus(rec.records[s.rollNumber]) : undefined;
        if (status === "present") {
          present += weight;
          return weight > 1 ? `P(${weight}h)` : "P";
        }
        if (status === "absent") return weight > 1 ? `A(${weight}h)` : "A";
        return "—";
      });
      const pct = totalHours ? ((present / totalHours) * 100).toFixed(1) : "0.0";
      return [s.rollNumber, s.name, ...cells, present, totalHours, `${pct}%`];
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
    if (pct >= 75) return "var(--primary)";
    if (pct >= 65) return "#d97706";
    return "var(--danger)";
  };

  return (
    <div style={styles.page}>
      {/* ── Top Header Navigation ────────────────────────────────────────── */}
      <header style={styles.header} className="glass-panel fade-in-up">
        <div style={styles.headerContent}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.8rem" }}>
            <div style={styles.headerIcon}>
              <TrendingUp size={22} color="var(--primary)" />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <h1 style={styles.title}>{sectionId} Attendance Analytics</h1>
                <span style={styles.sectionBadge}>{selectedSemester}</span>
              </div>
              <p style={styles.subtitle}>
                {animatedSessions} {selectedSubject !== "all" ? "hour" : "session"}{totalSessions === 1 ? "" : "s"} in {selectedSemester === "all" ? "All Semesters" : selectedSemester}
                {selectedSubject !== "all" ? ` · ${selectedSubject}` : ""}
                {holidays.length > 0 && ` (${holidays.length} holiday${holidays.length === 1 ? "" : "s"} excluded)`}
              </p>
            </div>
          </div>

          <div style={styles.headerActions}>
            <ThemeToggle />
            <a href="/dashboard" style={styles.btnNavOutline}>
              <ArrowLeft size={15} style={{ marginRight: "4px" }} />
              Section Roll Call
            </a>
            <a href="/calendar" style={styles.btnNavOutline}>
              <Calendar size={15} style={{ marginRight: "4px" }} />
              History Archive
            </a>
          </div>
        </div>

        {/* ── Semester Filter Pills ────────────────────────────────────────── */}
        <div style={styles.filterRow}>
          <span style={styles.filterLabel}>Semester:</span>
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
            {availableSemesters.map((sem) => (
              <button
                key={sem}
                type="button"
                className="hover-lift"
                onClick={() => {
                  setSelectedSemester(sem);
                  setSelectedSubject("all");
                  try {
                    localStorage.setItem(`selected_semester_${sectionId}`, sem);
                  } catch (e) {}
                }}
                style={{
                  ...styles.filterPill,
                  ...(selectedSemester === sem ? styles.filterPillActive : {}),
                }}
              >
                {sem}
              </button>
            ))}
            <button
              type="button"
              className="hover-lift"
              onClick={() => {
                setSelectedSemester("all");
                setSelectedSubject("all");
              }}
              style={{
                ...styles.filterPill,
                ...(selectedSemester === "all" ? styles.filterPillActive : {}),
              }}
            >
              All Semesters (Cumulative)
            </button>
          </div>
        </div>
      </header>

      {/* ── KPI Summary Cards ────────────────────────────────────────────── */}
      <div style={styles.kpiGrid} className="analytics-kpi-mobile fade-in-up fade-in-up-delay-1">
        <div style={styles.kpiCard} className="glass-panel hover-lift">
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>Total Teaching Hours</span>
            <BookOpen size={16} color="var(--primary)" />
          </div>
          <div style={styles.kpiValue}>{totalSessions} <span style={{ fontSize: "0.9rem", color: "var(--text-muted)", fontWeight: 500 }}>hours</span></div>
          <div style={styles.kpiSub}>{semesterRecords.length} sessions conducted</div>
        </div>

        <div style={styles.kpiCard} className="glass-panel hover-lift">
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>Class Average</span>
            <TrendingUp size={16} color="var(--primary)" />
          </div>
          <div style={{ ...styles.kpiValue, color: Number(classAvg) >= 75 ? "var(--primary)" : "var(--danger)" }}>
            {classAvg}%
          </div>
          <div style={styles.kpiSub}>Based on {roster.length} enrolled students</div>
        </div>

        <div style={styles.kpiCard} className="glass-panel hover-lift">
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>Safe (≥ 75%)</span>
            <CheckCircle2 size={16} color="var(--primary)" />
          </div>
          <div style={{ ...styles.kpiValue, color: "var(--primary)" }}>
            {benchmarkCount} <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: 500 }}>students</span>
          </div>
          <div style={styles.kpiSub}>Eligible for exams without shortage</div>
        </div>

        <div style={styles.kpiCard} className="glass-panel hover-lift">
          <div style={styles.kpiTop}>
            <span style={styles.kpiLabel}>Shortage (&lt; 75%)</span>
            <AlertTriangle size={16} color="var(--danger)" />
          </div>
          <div style={{ ...styles.kpiValue, color: shortageCount > 0 ? "var(--danger)" : "var(--primary)" }}>
            {shortageCount} <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: 500 }}>students</span>
          </div>
          <div style={styles.kpiSub}>Require immediate attendance recovery</div>
        </div>
      </div>

      {/* ── Subject Filter Pills ─────────────────────────────────────────── */}
      {subjectsList.length > 0 && (
        <div style={styles.subjectFilterCard} className="glass-panel fade-in-up fade-in-up-delay-2">
          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.8rem" }}>
            <span style={styles.filterLabel}>Subject Breakdown:</span>
            <button
              type="button"
              className="hover-lift"
              onClick={() => setSelectedSubject("all")}
              style={{
                ...styles.filterPill,
                ...(selectedSubject === "all" ? styles.filterPillActive : {}),
              }}
            >
              All Subjects
            </button>
            {subjectsList.map((sub) => {
              const isSelected = selectedSubject === sub.subject;
              return (
                <button
                  key={sub.subject}
                  type="button"
                  className="hover-lift"
                  onClick={() => setSelectedSubject(sub.subject)}
                  style={{
                    ...styles.filterPill,
                    ...(isSelected ? styles.filterPillActive : {}),
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                >
                  <span>{sub.subject}</span>
                  <span
                    style={{
                      fontSize: "0.7rem",
                      background: isSelected ? "rgba(255,255,255,0.25)" : "var(--primary-light)",
                      color: isSelected ? "#ffffff" : "var(--primary)",
                      padding: "0.1rem 0.4rem",
                      borderRadius: "var(--radius-full)",
                      fontWeight: 700,
                      fontFamily: "var(--mono)",
                    }}
                  >
                    {sub.totalHours}h
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Subject Info Banner */}
          {selectedSubject !== "all" && subjectsMap[selectedSubject] && (() => {
            const activeSub = subjectsMap[selectedSubject];
            const below75 = (rows || []).filter((r) => r.pct < 75).length;
            const avgPct = rows && rows.length > 0
              ? (rows.reduce((acc, r) => acc + r.pct, 0) / rows.length).toFixed(1)
              : "0";

            return (
              <div style={styles.activeSubjectDetail}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontWeight: 800, fontSize: "1.05rem", color: "var(--text-main)" }}>
                      {activeSub.subjectCode ? `${activeSub.subjectCode} · ` : ""}
                      {activeSub.subjectFull || activeSub.subject}
                    </span>
                    {activeSub.type === "lab" && (
                      <span style={styles.labBadge}>
                        🔬 LAB (3 HOURS)
                      </span>
                    )}
                  </div>
                  {activeSub.faculty && (
                    <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                      Staff In-Charge: <strong style={{ color: "var(--text-main)" }}>{activeSub.faculty}</strong>
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: "1.5rem", alignItems: "center", flexWrap: "wrap" }}>
                  <div>
                    <div style={styles.statMiniLabel}>Classes Held</div>
                    <div style={styles.statMiniVal}>
                      {activeSub.classesCount} ({activeSub.totalHours} hrs)
                    </div>
                  </div>
                  <div>
                    <div style={styles.statMiniLabel}>Class Avg</div>
                    <div style={{ ...styles.statMiniVal, color: pctColor(avgPct) }}>
                      {avgPct}%
                    </div>
                  </div>
                  <div>
                    <div style={styles.statMiniLabel}>Shortage (&lt;75%)</div>
                    <div style={{ ...styles.statMiniVal, color: below75 > 0 ? "var(--danger)" : "var(--primary)" }}>
                      {below75} students
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ── Search, Sort & Monthly Export Toolbar ────────────────────────── */}
      <div style={styles.toolbarCard} className="glass-panel fade-in-up fade-in-up-delay-2">
        <div style={styles.searchBox}>
          <Search size={15} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search student by name or roll number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={styles.searchInput}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setShortageOnly((v) => !v)}
            style={{
              padding: "0.45rem 0.85rem",
              borderRadius: "8px",
              fontSize: "0.8rem",
              fontWeight: 700,
              border: shortageOnly ? "1px solid var(--danger)" : "1px solid var(--border)",
              background: shortageOnly ? "rgba(225, 29, 72, 0.14)" : "var(--surface)",
              color: shortageOnly ? "var(--danger)" : "var(--text-muted)",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {shortageOnly ? "Showing <75% Only" : "Shortage (<75%)"}
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <label style={styles.toolbarLabel}>Sort:</label>
            <select
              style={styles.selectInput}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="pct-asc">Lowest attendance first</option>
              <option value="pct-desc">Highest attendance first</option>
              <option value="roll">Roll Number</option>
            </select>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <label style={styles.toolbarLabel}>Month:</label>
            <select
              style={styles.selectInput}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              disabled={monthOptions.length === 0}
            >
              {monthOptions.length === 0 && <option>No data yet</option>}
              {monthOptions.map((ym) => (
                <option key={ym} value={ym}>{monthLabel(ym)}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            style={styles.btnExport}
            className="hover-lift"
            onClick={exportMonthlyCSV}
            disabled={monthOptions.length === 0}
          >
            <Download size={14} style={{ marginRight: "5px" }} />
            Export Monthly CSV
          </button>
        </div>
      </div>

      {/* ── Student Attendance Table ─────────────────────────────────────── */}
      {rows === null && (
        <div style={styles.loadingBox}>
          Loading attendance records...
        </div>
      )}

      {rows !== null && totalSessions === 0 && (
        <div style={styles.emptyBox}>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.95rem" }}>
            No attendance recorded for {selectedSemester === "all" ? "this section" : selectedSemester} yet.
          </p>
        </div>
      )}

      {rows !== null && totalSessions > 0 && (
        <div style={styles.tableCard} className="glass-panel fade-in-up fade-in-up-delay-3">
          <div style={styles.tableHead}>
            <span style={{ ...styles.thCell, flex: "0 0 160px" }}>Roll Number</span>
            <span style={styles.thCell}>Student Name</span>
            <span style={{ ...styles.thCell, flex: "0 0 110px", textAlign: "right" }}>
              {selectedSubject !== "all" ? "Attended (Hrs)" : "Attended / Total"}
            </span>
            <span style={{ ...styles.thCell, flex: "0 0 160px", marginLeft: "1.2rem" }}>
              Attendance Metric
            </span>
            <span style={{ ...styles.thCell, flex: "0 0 95px", textAlign: "right" }}>
              Status
            </span>
          </div>

          {filteredRows.length === 0 ? (
            <div style={{ padding: "2.5rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
              No students match "{searchQuery}"
            </div>
          ) : (
            filteredRows.map((r, idx) => {
              const rollSuffix = r.rollNumber.slice(-2);
              const isShortage = r.pct < 75;

              return (
                <div
                  key={r.rollNumber}
                  className="row-transition row-stagger"
                  style={{ ...styles.tableRow, "--i": idx % 25 }}
                >
                  {/* Roll Number with Avatar circle */}
                  <div style={{ ...styles.tdCell, flex: "0 0 160px", display: "flex", alignItems: "center", gap: "0.6rem" }}>
                    <div style={{
                      ...styles.studentAvatar,
                      background: isShortage ? "rgba(225, 29, 72, 0.12)" : "rgba(16, 185, 129, 0.12)",
                      color: isShortage ? "var(--danger)" : "var(--primary)",
                      border: isShortage ? "1px solid rgba(225, 29, 72, 0.3)" : "1px solid rgba(16, 185, 129, 0.3)",
                    }}>
                      {rollSuffix}
                    </div>
                    <span style={{ fontFamily: "var(--mono)", fontWeight: 700, fontSize: "0.88rem" }}>
                      {r.rollNumber}
                    </span>
                  </div>

                  {/* Student Name */}
                  <span style={{ ...styles.tdCell, fontWeight: 600, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                    <span>{r.name}</span>
                    {r.halfDayLeaves > 0 && (
                      <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 6px", borderRadius: "999px", background: "rgba(245, 158, 11, 0.15)", color: "#d97706", border: "1px solid rgba(245, 158, 11, 0.35)" }}>
                        {r.halfDayLeaves} Half-Day
                      </span>
                    )}
                    {r.onDutyCount > 0 && (
                      <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 6px", borderRadius: "999px", background: "rgba(99, 102, 241, 0.15)", color: "#6366f1", border: "1px solid rgba(99, 102, 241, 0.35)" }}>
                        {r.onDutyCount} OD
                      </span>
                    )}
                  </span>

                  {/* Attended Hours / Count */}
                  <span style={{ ...styles.tdCell, flex: "0 0 110px", textAlign: "right", fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 600 }}>
                    <strong style={{ color: isShortage ? "var(--danger)" : "var(--text-main)" }}>{r.present}</strong> / {r.total}
                  </span>

                  {/* Visual Bar */}
                  <div style={{ ...styles.tdCell, flex: "0 0 160px", marginLeft: "1.2rem" }}>
                    <div style={styles.barTrack}>
                      <div
                        style={{
                          ...styles.barFill,
                          width: barsIn ? `${r.pct}%` : "0%",
                          background: pctColor(r.pct),
                        }}
                      />
                    </div>
                  </div>

                  {/* Percentage & Shortage badge */}
                  <div style={{ ...styles.tdCell, flex: "0 0 95px", textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}>
                    <span
                      style={{
                        color: pctColor(r.pct),
                        fontWeight: 800,
                        fontFamily: "var(--mono)",
                        fontSize: "0.95rem",
                      }}
                    >
                      {r.pct.toFixed(0)}%
                    </span>
                    {isShortage ? (
                      <span style={styles.shortageBadge}>
                        Shortage
                      </span>
                    ) : (
                      <span style={styles.safeBadge}>
                        Safe
                      </span>
                    )}
                  </div>
                </div>
              );
            })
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
    maxWidth: "1140px",
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: "1.2rem",
  },
  header: {
    borderRadius: "var(--radius-lg)",
    padding: "1.4rem 1.6rem",
  },
  headerContent: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "1rem",
  },
  headerIcon: {
    width: "44px",
    height: "44px",
    borderRadius: "var(--radius-md)",
    background: "var(--primary-light)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid var(--primary-border)",
  },
  title: {
    margin: 0,
    fontSize: "1.35rem",
    fontWeight: 800,
    letterSpacing: "-0.02em",
  },
  sectionBadge: {
    background: "rgba(15, 23, 42, 0.06)",
    color: "var(--text-muted)",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.74rem",
    fontWeight: 700,
  },
  subtitle: {
    margin: "0.25rem 0 0",
    color: "var(--text-muted)",
    fontSize: "0.85rem",
  },
  headerActions: {
    display: "flex",
    gap: "0.5rem",
    flexWrap: "wrap",
  },
  btnNavOutline: {
    display: "inline-flex",
    alignItems: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.45rem 0.85rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.82rem",
    fontWeight: 600,
    textDecoration: "none",
    transition: "all 0.15s ease",
  },
  filterRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
    marginTop: "1.2rem",
    paddingTop: "0.9rem",
    borderTop: "1px solid var(--border-subtle)",
    flexWrap: "wrap",
  },
  filterLabel: {
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    fontWeight: 700,
  },
  filterPill: {
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    padding: "0.3rem 0.8rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.8rem",
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  filterPillActive: {
    background: "var(--primary) !important",
    color: "#ffffff !important",
    borderColor: "var(--primary) !important",
    boxShadow: "0 2px 8px var(--primary-glow)",
  },
  kpiGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "1rem",
  },
  kpiCard: {
    borderRadius: "var(--radius-md)",
    padding: "1.1rem 1.3rem",
    background: "var(--bg-surface)",
  },
  kpiTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "0.4rem",
  },
  kpiLabel: {
    fontSize: "0.78rem",
    fontWeight: 700,
    color: "var(--text-muted)",
    textTransform: "uppercase",
    letterSpacing: "0.03em",
  },
  kpiValue: {
    fontSize: "1.7rem",
    fontWeight: 800,
    fontFamily: "var(--mono)",
    letterSpacing: "-0.02em",
  },
  kpiSub: {
    fontSize: "0.78rem",
    color: "var(--text-muted)",
    marginTop: "0.2rem",
  },
  subjectFilterCard: {
    borderRadius: "var(--radius-md)",
    padding: "1.1rem 1.3rem",
  },
  activeSubjectDetail: {
    background: "var(--bg-surface)",
    border: "1px solid var(--primary-border)",
    borderRadius: "var(--radius-md)",
    padding: "0.9rem 1.2rem",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "1rem",
    marginTop: "0.6rem",
  },
  labBadge: {
    background: "rgba(139, 92, 246, 0.12)",
    color: "#7c3aed",
    fontSize: "0.7rem",
    padding: "0.15rem 0.45rem",
    borderRadius: "var(--radius-full)",
    fontWeight: 800,
  },
  statMiniLabel: {
    fontSize: "0.72rem",
    color: "var(--text-muted)",
    textTransform: "uppercase",
    fontWeight: 700,
  },
  statMiniVal: {
    fontWeight: 800,
    fontSize: "1.05rem",
    fontFamily: "var(--mono)",
  },
  toolbarCard: {
    borderRadius: "var(--radius-md)",
    padding: "0.9rem 1.2rem",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.9rem",
  },
  searchBox: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
    padding: "0.4rem 0.8rem",
    minWidth: "280px",
    flex: 1,
  },
  searchInput: {
    border: "none",
    background: "transparent",
    outline: "none",
    fontSize: "0.85rem",
    color: "var(--text-main)",
    width: "100%",
  },
  toolbarLabel: {
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    fontWeight: 600,
  },
  selectInput: {
    padding: "0.45rem 0.75rem",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    fontSize: "0.82rem",
    fontWeight: 600,
    outline: "none",
  },
  btnExport: {
    display: "inline-flex",
    alignItems: "center",
    background: "var(--primary)",
    color: "#ffffff",
    border: "none",
    padding: "0.5rem 1rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.82rem",
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: "0 2px 8px var(--primary-glow)",
  },
  loadingBox: {
    textAlign: "center",
    padding: "3.5rem 1rem",
    color: "var(--text-muted)",
  },
  emptyBox: {
    textAlign: "center",
    padding: "3rem 1rem",
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-md)",
    border: "1px dashed var(--border-subtle)",
  },
  tableCard: {
    borderRadius: "var(--radius-md)",
    overflow: "hidden",
    boxShadow: "var(--shadow-sm)",
  },
  tableHead: {
    display: "flex",
    background: "var(--bg-surface-raised)",
    padding: "0.85rem 1.4rem",
    fontWeight: 700,
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    borderBottom: "1px solid var(--border-subtle)",
    textTransform: "uppercase",
    letterSpacing: "0.03em",
  },
  thCell: {
    flex: 1,
  },
  tableRow: {
    display: "flex",
    padding: "0.85rem 1.4rem",
    borderBottom: "1px solid var(--border-subtle)",
    alignItems: "center",
    fontSize: "0.88rem",
    transition: "background 0.15s ease",
  },
  tdCell: {
    flex: 1,
  },
  studentAvatar: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.75rem",
    fontWeight: 800,
    fontFamily: "var(--mono)",
  },
  barTrack: {
    display: "block",
    height: "6px",
    borderRadius: "var(--radius-full)",
    background: "#e2e8f0",
    overflow: "hidden",
  },
  barFill: {
    display: "block",
    height: "100%",
    borderRadius: "var(--radius-full)",
    transition: "width 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
  },
  shortageBadge: {
    fontSize: "0.68rem",
    fontWeight: 700,
    color: "var(--danger)",
    background: "rgba(225, 29, 72, 0.1)",
    padding: "0.1rem 0.4rem",
    borderRadius: "var(--radius-full)",
  },
  safeBadge: {
    fontSize: "0.68rem",
    fontWeight: 700,
    color: "var(--primary)",
    background: "rgba(16, 185, 129, 0.1)",
    padding: "0.1rem 0.4rem",
    borderRadius: "var(--radius-full)",
  },
};

// src/pages/CalendarView.jsx
import { useEffect, useMemo, useState } from "react";
import { useSession } from "../context/SessionContext";
import { getAllAttendanceForSection, getHolidays, todayStr } from "../firestoreHelpers";
import { SECTIONS } from "../data/sections";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function CalendarView() {
  const { sectionId } = useSession();
  const roster = sectionId ? SECTIONS[sectionId]?.roster || [] : [];
  const [records, setRecords] = useState(null); // raw docs from Firestore
  const [holidays, setHolidays] = useState([]);
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayStr());

  useEffect(() => {
    if (!sectionId) return;
    getAllAttendanceForSection(sectionId).then(setRecords);
    getHolidays(sectionId).then((h) => setHolidays(h || []));
  }, [sectionId]);

  const holidayMap = useMemo(() => {
    const map = {};
    (holidays || []).forEach((h) => {
      map[h.date] = h;
    });
    return map;
  }, [holidays]);

  // Group records by date -> { morning: record|null, afternoon: record|null }
  const byDate = useMemo(() => {
    const map = {};
    (records || []).forEach((rec) => {
      if (!map[rec.date]) map[rec.date] = {};
      map[rec.date][rec.session] = rec;
    });
    return map;
  }, [records]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun

  const goToMonth = (delta) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setViewMonth(m);
    setViewYear(y);
  };

  const dateStr = (day) =>
    `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const selectedDayData = byDate[selectedDate];

  const summarize = (rec) => {
    if (!rec) return null;
    const getStatus = (v) => (typeof v === "string" ? v : v?.status);
    const present = Object.values(rec.records).filter((v) => getStatus(v) === "present").length;
    const total = Object.keys(rec.records).length;
    return { present, total };
  };

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div style={styles.page}>
      <header style={styles.header} className="fade-in-up">
        <div>
          <h1 style={styles.title}>{sectionId} · History</h1>
          <p style={styles.subtitle}>Browse past attendance by date</p>
        </div>
        <a href="/dashboard" style={styles.backLink}>← Back to attendance</a>
      </header>

      <div style={styles.monthNav} className="fade-in-up fade-in-up-delay-1">
        <button style={styles.navBtn} className="hover-lift" onClick={() => goToMonth(-1)}>‹</button>
        <span style={styles.monthLabel}>{MONTH_NAMES[viewMonth]} {viewYear}</span>
        <button style={styles.navBtn} className="hover-lift" onClick={() => goToMonth(1)}>›</button>
      </div>

      <div style={styles.weekRow}>
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <span key={i} style={styles.weekDay}>{d}</span>
        ))}
      </div>

      <div style={styles.grid} className="fade-in-up fade-in-up-delay-2">
        {cells.map((day, idx) => {
          if (day === null) return <div key={idx} style={styles.emptyCell} />;
          const ds = dateStr(day);
          const info = byDate[ds];
          const hasMorning = !!info?.morning;
          const hasAfternoon = !!info?.afternoon;
          const isSelected = ds === selectedDate;
          const isToday = ds === todayStr();
          const isHol = !!holidayMap[ds];

          return (
            <button
              key={`${viewYear}-${viewMonth}-${idx}`}
              className="hover-lift row-stagger"
              onClick={() => setSelectedDate(ds)}
              style={{
                ...styles.dayCell,
                "--i": idx % 7,
                ...(isSelected ? styles.dayCellSelected : {}),
                ...(isToday && !isSelected ? styles.dayCellToday : {}),
                ...(isHol && !isSelected ? { background: "rgba(162, 62, 50, 0.06)", borderColor: "rgba(162, 62, 50, 0.3)" } : {}),
              }}
            >
              <span>{day}</span>
              <span style={styles.dots}>
                {isHol && <span style={{ ...styles.dot, background: "var(--brick)" }} title="Holiday" />}
                {hasMorning && <span style={{ ...styles.dot, background: "var(--forest)" }} />}
                {hasAfternoon && <span style={{ ...styles.dot, background: "#888" }} />}
              </span>
            </button>
          );
        })}
      </div>

      <div style={styles.legend}>
        <span><span style={{ ...styles.dot, background: "var(--forest)" }} /> Morning posted</span>
        <span><span style={{ ...styles.dot, background: "#888" }} /> Afternoon posted</span>
        <span><span style={{ ...styles.dot, background: "var(--brick)" }} /> 🏖️ Holiday</span>
      </div>

      <div style={styles.detailPanel} className="fade-in-up fade-in-up-delay-3">
        <h3 style={{ margin: "0 0 0.8rem" }}>{selectedDate}</h3>

        {holidayMap[selectedDate] && (
          <div
            style={{
              background: "rgba(162, 62, 50, 0.08)",
              padding: "0.6rem 0.8rem",
              borderRadius: "4px",
              marginBottom: "0.8rem",
              border: "1px solid rgba(162, 62, 50, 0.2)",
              color: "var(--brick)",
              fontSize: "0.85rem",
            }}
          >
            🏖️ <strong>Holiday</strong>
            {holidayMap[selectedDate].reason ? ` — ${holidayMap[selectedDate].reason}` : ""}
            <div style={{ fontSize: "0.75rem", opacity: 0.85, marginTop: "0.2rem" }}>
              Marked holiday · Excluded from attendance percentage
            </div>
          </div>
        )}

        {!selectedDayData && !holidayMap[selectedDate] && (
          <p style={{ color: "var(--ink-soft)" }}>No attendance posted on this date.</p>
        )}
        {selectedDayData && (
          <>
            {["morning", "afternoon"].map((session) => {
              const rec = selectedDayData[session];
              const s = summarize(rec);
              return (
                <div key={session} style={styles.sessionSummary} className="fade-in-up">
                  <strong>{session === "morning" ? "☀️ Morning" : "🌇 Afternoon"}</strong>
                  {rec?.semester && (
                    <span style={{ marginLeft: "0.4rem", fontSize: "0.75rem", padding: "0.15rem 0.45rem", borderRadius: "10px", background: "rgba(0,0,0,0.06)", fontWeight: 600, color: "var(--ink-soft)" }}>
                      {rec.semester}
                    </span>
                  )}
                  {s ? (
                    <span style={{ color: "var(--ink-soft)" }}>
                      {" "}— {s.present}/{s.total} present (
                      {s.total === 0 ? 0 : ((s.present / s.total) * 100).toFixed(1)}%)
                    </span>
                  ) : (
                    <span style={{ color: "var(--ink-soft)" }}> — not posted</span>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "1.5rem",
    maxWidth: "500px",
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
  title: { margin: 0, fontSize: "1.45rem" },
  subtitle: { margin: 0, color: "var(--ink-soft)", fontSize: "0.85rem", fontFamily: "var(--mono)" },
  backLink: { color: "var(--forest)", fontSize: "0.85rem", textDecoration: "none" },
  monthNav: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "1.2rem",
    marginBottom: "0.8rem",
  },
  navBtn: {
    background: "var(--paper-raised)",
    color: "var(--ink)",
    border: "1px solid var(--line)",
    borderRadius: "4px",
    width: "32px",
    height: "32px",
    cursor: "pointer",
    fontSize: "1rem",
  },
  monthLabel: { fontWeight: 600, fontSize: "1.05rem", minWidth: "160px", textAlign: "center", fontFamily: "var(--display)" },
  weekRow: { display: "grid", gridTemplateColumns: "repeat(7, 1fr)", marginBottom: "0.3rem" },
  weekDay: { textAlign: "center", color: "var(--ink-soft)", fontSize: "0.75rem", fontWeight: 600 },
  grid: { display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "4px", marginBottom: "0.8rem" },
  emptyCell: { aspectRatio: "1" },
  dayCell: {
    aspectRatio: "1",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--paper-raised)",
    border: "1px solid var(--line)",
    borderRadius: "4px",
    color: "var(--ink)",
    cursor: "pointer",
    fontSize: "0.85rem",
    gap: "2px",
  },
  dayCellSelected: {
    background: "var(--forest)",
    color: "var(--ink)",
    borderColor: "var(--forest)",
  },
  dayCellToday: {
    borderColor: "var(--brick)",
    borderWidth: "2px",
  },
  dots: { display: "flex", gap: "2px", height: "6px" },
  dot: { width: "5px", height: "5px", borderRadius: "50%" },
  legend: {
    display: "flex",
    gap: "1.2rem",
    fontSize: "0.75rem",
    color: "var(--ink-soft)",
    marginBottom: "1.5rem",
    alignItems: "center",
  },
  detailPanel: {
    border: "1px solid var(--line)",
    borderRadius: "4px",
    padding: "1rem 1.2rem",
    background: "var(--paper-raised)",
  },
  sessionSummary: { marginBottom: "0.5rem", fontSize: "0.9rem" },
};

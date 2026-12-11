// src/pages/FacultyView.jsx
import { useEffect, useState, useMemo, useRef } from "react";
import { useSearchParams, useLocation, useNavigate } from "react-router-dom";
import {
  GraduationCap,
  Key,
  Lock,
  LogOut,
  Users,
  CheckCircle2,
  XCircle,
  Calendar,
  Clock,
  ArrowLeft,
  Search,
  Share2,
  BookOpen,
  Layers,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  X,
  Menu,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { SECTIONS, SECTION_IDS } from "../data/sections";
import {
  todayStr,
  getEffectiveRoster,
  getCustomSections,
  getDepartmentPin,
  setDepartmentPin,
  checkDepartmentPin,
  changeDepartmentPin,
  getAttendanceByDate,
  getHolidaysForDate,
  markDepartmentHoliday,
  removeDepartmentHoliday,
  getTimetable,
  getSemestersForSection,
  defaultSemesterForSection,
  facultyResetSectionPin,
} from "../firestoreHelpers";
import TimetableManager from "../components/TimetableManager";

const getStatus = (v) => (typeof v === "string" ? v : v?.status);
const getUpdatedAt = (v) => (typeof v === "string" ? null : v?.updatedAt);
const getHalfDayLeave = (v) => (typeof v === "object" && v !== null ? !!v.halfDayLeave : false);
const getHalfDayReason = (v) => (typeof v === "object" && v !== null ? v.halfDayReason || "" : "");
const getOnDuty = (v) => (typeof v === "object" && v !== null ? !!v.onDuty : false);
const formatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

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

function getDefaultFacultyDate() {
  const d = new Date();
  if (d.getDay() === 0) {
    // If today is Sunday, default to Saturday (the last active college working day)
    d.setDate(d.getDate() - 1);
  }
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${yr}-${mo}-${da}`;
}

export default function FacultyView() {
  const { isDark, toggleTheme } = useTheme();
  const [showFacultyMenu, setShowFacultyMenu] = useState(false);
  const facultyMenuRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (facultyMenuRef.current && !facultyMenuRef.current.contains(e.target)) {
        setShowFacultyMenu(false);
      }
    };
    if (showFacultyMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [showFacultyMenu]);

  const [date, setDate] = useState(getDefaultFacultyDate);
  const [selectedSlotFilter, setSelectedSlotFilter] = useState("all"); // "all" | slot.id | "morning" | "afternoon"
  const [allDateRecords, setAllDateRecords] = useState([]); // all records on chosen date across all sections
  const [rosters, setRosters] = useState({});
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [selectedSection, setSelectedSection] = useState(null);
  const [expandedPeriodIdx, setExpandedPeriodIdx] = useState(null);
  const [allSectionIds, setAllSectionIds] = useState(SECTION_IDS);
  const [sectionLabels, setSectionLabels] = useState(
    Object.fromEntries(SECTION_IDS.map((id) => [id, SECTIONS[id].label]))
  );
  const [studentSearch, setStudentSearch] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  const isSunday = useMemo(() => {
    if (!date) return false;
    return new Date(date + "T00:00:00").getDay() === 0;
  }, [date]);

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

  // Fetch all attendance records posted on this date across all sections
  useEffect(() => {
    setLoadingRecords(true);
    getAttendanceByDate(date)
      .then((recs) => {
        setAllDateRecords(recs || []);
        setLoadingRecords(false);
      })
      .catch((err) => {
        console.error(err);
        setAllDateRecords([]);
        setLoadingRecords(false);
      });
  }, [date]);

  // Timetable Management State for Faculty
  const [managingTimetables, setManagingTimetables] = useState(false);
  const [timetableTargetSection, setTimetableTargetSection] = useState("");
  const [timetableTargetSem, setTimetableTargetSem] = useState("");
  const [timetableAvailableSems, setTimetableAvailableSems] = useState([]);
  const [timetableData, setTimetableData] = useState(null);
  const [timetableLoading, setTimetableLoading] = useState(false);

  const openTimetableForSection = async (secId, sem = null) => {
    const sems = getSemestersForSection(secId);
    const targetSem = sem || (sems.length > 0 ? sems[sems.length - 1] : defaultSemesterForSection(secId));
    setTimetableTargetSection(secId);
    setTimetableAvailableSems(sems);
    setTimetableTargetSem(targetSem);
    setTimetableLoading(true);
    setManagingTimetables(true);
    try {
      const tt = await getTimetable(secId, targetSem);
      setTimetableData(tt);
    } catch (err) {
      console.error("Failed to load timetable:", err);
      setTimetableData(null);
    } finally {
      setTimetableLoading(false);
    }
  };

  const handleTimetableSemesterChange = async (newSem) => {
    if (!timetableTargetSection) return;
    setTimetableTargetSem(newSem);
    setTimetableLoading(true);
    try {
      const tt = await getTimetable(timetableTargetSection, newSem);
      setTimetableData(tt);
    } catch (err) {
      console.error("Failed to load timetable:", err);
      setTimetableData(null);
    } finally {
      setTimetableLoading(false);
    }
  };

  // Holiday Management State
  const [dateHolidays, setDateHolidays] = useState({}); // sectionId -> holiday doc
  const [managingHoliday, setManagingHoliday] = useState(false);
  const [holidayStartDate, setHolidayStartDate] = useState(date);
  const [holidayEndDate, setHolidayEndDate] = useState(date);
  const [holidayReasonInput, setHolidayReasonInput] = useState("");
  const [holidayScope, setHolidayScope] = useState("dept"); // "dept" | "college"
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [holidayMsg, setHolidayMsg] = useState("");

  const loadHolidays = () => {
    if (!date) return;
    getHolidaysForDate(date)
      .then((list) => {
        const map = {};
        (list || []).forEach((h) => {
          if (h.sectionId) map[h.sectionId] = h;
        });
        setDateHolidays(map);
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadHolidays();
    setHolidayStartDate(date);
    setHolidayEndDate(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const holidayDaysCount = useMemo(() => {
    if (!holidayStartDate || !holidayEndDate) return 1;
    const d1 = new Date(holidayStartDate + "T00:00:00");
    const d2 = new Date(holidayEndDate + "T00:00:00");
    const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
    return diff > 0 ? diff : 1;
  }, [holidayStartDate, holidayEndDate]);

  const setHolidayPresetDays = (days) => {
    const start = holidayStartDate || date;
    const d = new Date(start + "T00:00:00");
    d.setDate(d.getDate() + (days - 1));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    setHolidayEndDate(`${y}-${m}-${day}`);
  };

  const sectionGroups = groupSectionIds(allSectionIds);

  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [pickYear, setPickYear] = useState(searchParams.get("year") || "III");
  const [pickDept, setPickDept] = useState(searchParams.get("dept") || "CSE");
  const [pinExists, setPinExists] = useState(null);
  const [pinValue, setPinValue] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [unlocked, setUnlocked] = useState(() => {
    const yr = searchParams.get("year") || "III";
    const dp = searchParams.get("dept") || "CSE";
    return (
      location.state?.unlocked ||
      sessionStorage.getItem(`faculty_unlocked_${yr}_${dp}`) === "true"
    );
  });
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

  const isDeptHoliday = useMemo(() => {
    if (isSunday) return true;
    if (!activeGroup || activeGroup.ids.length === 0) return false;
    return activeGroup.ids.some((id) => !!dateHolidays[id]);
  }, [isSunday, activeGroup, dateHolidays]);

  const activeHolidayDoc = useMemo(() => {
    if (!activeGroup) return null;
    for (const id of activeGroup.ids) {
      if (dateHolidays[id]) return dateHolidays[id];
    }
    return null;
  }, [activeGroup, dateHolidays]);

  const handleMarkDeptHoliday = async (e) => {
    if (e) e.preventDefault();
    if (!holidayStartDate || !holidayEndDate) {
      setHolidayMsg("Please select start and end dates.");
      return;
    }
    if (holidayEndDate < holidayStartDate) {
      setHolidayMsg("End date cannot be earlier than start date.");
      return;
    }
    const targetSectionIds = holidayScope === "college"
      ? allSectionIds
      : (activeGroup?.ids || []);

    if (targetSectionIds.length === 0) {
      setHolidayMsg("No sections found to mark holiday for.");
      return;
    }

    setHolidayBusy(true);
    setHolidayMsg("");
    try {
      const reasonToSet = holidayReasonInput.trim() || "College Holiday";
      const res = await markDepartmentHoliday(targetSectionIds, holidayStartDate, holidayEndDate, reasonToSet);
      await loadHolidays();
      setHolidayMsg(`✓ Successfully marked holiday for all ${res.sectionsCount} sections across ${res.daysCount} day(s) (${holidayStartDate} → ${holidayEndDate})!`);
      setToastMsg(`Holiday marked across all ${res.sectionsCount} sections!`);
      setTimeout(() => setToastMsg(""), 3000);
    } catch (err) {
      console.error(err);
      setHolidayMsg("Failed to mark department holiday: " + (err.message || "Unknown error"));
    } finally {
      setHolidayBusy(false);
    }
  };

  const handleRemoveDeptHoliday = async () => {
    const targetSectionIds = holidayScope === "college"
      ? allSectionIds
      : (activeGroup?.ids || []);

    const start = activeHolidayDoc?.startDate || holidayStartDate || date;
    const end = activeHolidayDoc?.endDate || holidayEndDate || date;

    setHolidayBusy(true);
    setHolidayMsg("");
    try {
      await removeDepartmentHoliday(targetSectionIds, start, end);
      await loadHolidays();
      setHolidayMsg(`✓ Removed holiday for all ${targetSectionIds.length} sections (${start} → ${end}).`);
      setToastMsg(`Holiday removed for ${targetSectionIds.length} sections!`);
      setTimeout(() => setToastMsg(""), 3000);
    } catch (err) {
      console.error(err);
      setHolidayMsg("Failed to remove holiday: " + (err.message || "Unknown error"));
    } finally {
      setHolidayBusy(false);
    }
  };

  useEffect(() => {
    const isSessionUnlocked =
      location.state?.unlocked ||
      sessionStorage.getItem(`faculty_unlocked_${pickYear}_${pickDept}`) === "true";
    setUnlocked(isSessionUnlocked);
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
  }, [pickYear, pickDept, checkAttempt, location.state]);

  const handleSetPin = async (e) => {
    e.preventDefault();
    setPinError("");
    if (!/^\d{4,6}$/.test(pinValue)) {
      setPinError("PIN must be 4–6 digits.");
      return;
    }
    setPinBusy(true);
    try {
      await setDepartmentPin(pickYear, pickDept, pinValue);
      sessionStorage.setItem(`faculty_unlocked_${pickYear}_${pickDept}`, "true");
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
        sessionStorage.setItem(`faculty_unlocked_${pickYear}_${pickDept}`, "true");
        setUnlocked(true);
      } else {
        setPinError("Incorrect PIN. Please re-enter.");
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

  // Section PIN Reset State (allows faculty to reset any section's forgotten CR login PIN)
  const [managingSectionPins, setManagingSectionPins] = useState(false);
  const [resetTargetSection, setResetTargetSection] = useState("");
  const [resetNewPin, setResetNewPin] = useState("");
  const [resetConfirmPin, setResetConfirmPin] = useState("");
  const [resetPinBusy, setResetPinBusy] = useState(false);
  const [resetPinMsg, setResetPinMsg] = useState("");
  const [resetPinIsError, setResetPinIsError] = useState(false);

  const handleResetSectionPin = async (e) => {
    e.preventDefault();
    setResetPinMsg("");
    setResetPinIsError(false);
    const targetSec = resetTargetSection || activeGroup?.ids?.[0] || allSectionIds[0];
    if (!targetSec) {
      setResetPinMsg("Please select a section.");
      setResetPinIsError(true);
      return;
    }
    if (!/^\d{4,6}$/.test(resetNewPin)) {
      setResetPinMsg("New PIN must be 4–6 digits.");
      setResetPinIsError(true);
      return;
    }
    if (resetNewPin !== resetConfirmPin) {
      setResetPinMsg("New PIN and confirmation don't match.");
      setResetPinIsError(true);
      return;
    }
    setResetPinBusy(true);
    try {
      await facultyResetSectionPin(targetSec, resetNewPin);
      const secName = sectionLabels[targetSec] || targetSec;
      setResetPinMsg(`✓ Login PIN for ${secName} has been updated!`);
      setResetPinIsError(false);
      setResetNewPin("");
      setResetConfirmPin("");
      setToastMsg(`Section PIN reset for ${secName}!`);
      setTimeout(() => setToastMsg(""), 3000);
    } catch (err) {
      setResetPinMsg(err.message || "Could not reset section PIN.");
      setResetPinIsError(true);
    } finally {
      setResetPinBusy(false);
    }
  };

  // Group all date records by sectionId
  const recordsBySection = useMemo(() => {
    const map = {};
    allDateRecords.forEach((rec) => {
      if (!map[rec.sectionId]) map[rec.sectionId] = [];
      map[rec.sectionId].push(rec);
    });
    return map;
  }, [allDateRecords]);

  // Extract distinct class/period slots conducted on this date across the active department sections
  const availableSlotsOnDate = useMemo(() => {
    if (!activeGroup) return [];
    const activeSectionSet = new Set(activeGroup.ids);
    const slotsMap = {};

    allDateRecords.forEach((rec) => {
      if (activeSectionSet.has(rec.sectionId)) {
        const details = rec.classDetails;
        const key = details?.subject
          ? `${details.subject}_${details.time || rec.session}`
          : rec.session;

        if (!slotsMap[key]) {
          slotsMap[key] = {
            key,
            session: rec.session,
            subject: details?.subject || (rec.session === "morning" ? "Morning Session" : "Afternoon Session"),
            subjectFull: details?.subjectFull || "",
            time: details?.time || "",
            faculty: details?.faculty || "",
            type: details?.type || "theory",
            count: 0,
          };
        }
        slotsMap[key].count += 1;
      }
    });

    return Object.values(slotsMap);
  }, [allDateRecords, activeGroup]);

  // Summary per section for current date & slot filter
  const sectionSummaries = useMemo(() => {
    if (!activeGroup) return {};
    const map = {};

    activeGroup.ids.forEach((secId) => {
      const secRecords = recordsBySection[secId] || [];
      const totalStudents = (rosters[secId] || SECTIONS[secId]?.roster || []).length;

      if (secRecords.length === 0) {
        map[secId] = {
          posted: false,
          classesCount: 0,
          present: 0,
          absent: 0,
          total: totalStudents,
          pct: "0.0",
          classes: [],
        };
        return;
      }

      // If a specific slot filter is active:
      let matchingRecords = secRecords;
      if (selectedSlotFilter !== "all") {
        matchingRecords = secRecords.filter((r) => {
          const details = r.classDetails;
          const k = details?.subject
            ? `${details.subject}_${details.time || r.session}`
            : r.session;
          return k === selectedSlotFilter || r.session === selectedSlotFilter;
        });
      }

      if (matchingRecords.length === 0) {
        map[secId] = {
          posted: false,
          classesCount: secRecords.length,
          present: 0,
          absent: 0,
          total: totalStudents,
          pct: "0.0",
          classes: secRecords,
        };
        return;
      }

      // Compute present/absent across matching records
      let sumPresent = 0;
      let sumTotal = 0;
      matchingRecords.forEach((rec) => {
        const recs = rec.records || {};
        const p = Object.values(recs).filter((v) => getStatus(v) === "present").length;
        const t = Object.keys(recs).length || totalStudents;
        sumPresent += p;
        sumTotal += t;
      });

      const avgPct = sumTotal === 0 ? "0.0" : ((sumPresent / sumTotal) * 100).toFixed(1);
      const firstRec = matchingRecords[0];
      const singlePresent = Object.values(firstRec.records || {}).filter((v) => getStatus(v) === "present").length;
      const singleTotal = Object.keys(firstRec.records || {}).length || totalStudents;

      map[secId] = {
        posted: true,
        classesCount: secRecords.length,
        present: matchingRecords.length === 1 ? singlePresent : Math.round(sumPresent / matchingRecords.length),
        absent: matchingRecords.length === 1 ? singleTotal - singlePresent : Math.round((sumTotal - sumPresent) / matchingRecords.length),
        total: totalStudents,
        pct: avgPct,
        classes: secRecords,
      };
    });

    return map;
  }, [activeGroup, recordsBySection, rosters, selectedSlotFilter]);

  const activeSectionRecords = selectedSection ? recordsBySection[selectedSection] || [] : [];
  const selectedRoster = selectedSection
    ? rosters[selectedSection] || SECTIONS[selectedSection]?.roster || []
    : [];

  const handleCopyClassSummary = (rec) => {
    const details = rec.classDetails;
    const recs = rec.records || {};
    const presentRolls = [];
    const absentRolls = [];
    Object.entries(recs).forEach(([roll, v]) => {
      if (getStatus(v) === "present") presentRolls.push(roll.slice(-2));
      else absentRolls.push(roll.slice(-2));
    });
    const total = presentRolls.length + absentRolls.length;
    const pct = total === 0 ? "0" : ((presentRolls.length / total) * 100).toFixed(1);
    const label = details ? `${details.subject} (${details.time || ""})` : rec.session;
    const text = `${selectedSection} Attendance ${date} · ${label}\nPresent (${presentRolls.length}/${total}) - ${pct}%:\n${presentRolls.join(", ")}\n\nAbsent (${absentRolls.length}):\n${absentRolls.join(", ")}`;
    navigator.clipboard.writeText(text);
    setToastMsg(`Copied ${details?.subject || "class"} summary to clipboard!`);
    setTimeout(() => setToastMsg(""), 2500);
  };

  return (
    <div style={styles.page}>
      {/* ── Top Header Navigation ────────────────────────────────────────── */}
      <header style={{ ...styles.header, position: "relative", zIndex: 50 }} className="glass-panel fade-in-up">
        <div style={styles.headerContent}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "0.8rem", width: "100%" }}>
            {/* Top-left 3-line Hamburger Menu */}
            <div style={{ position: "relative", flexShrink: 0, marginTop: "2px" }} ref={facultyMenuRef}>
              <button
                type="button"
                style={{
                  ...styles.menuBtn,
                  ...(showFacultyMenu ? styles.menuBtnActive : {}),
                }}
                onClick={() => setShowFacultyMenu((v) => !v)}
                title="Open Faculty Menu"
                aria-label="Open Faculty Menu"
              >
                {showFacultyMenu ? <X size={20} /> : <Menu size={20} />}
              </button>

              {showFacultyMenu && (
                <div style={styles.menuDropdown} className="glass-panel scale-in">
                  {unlocked && activeGroup && (
                    <>
                      <button
                        type="button"
                        className="more-menu-item"
                        style={styles.menuItem}
                        onClick={() => {
                          setShowFacultyMenu(false);
                          openTimetableForSection(activeGroup.ids[0]);
                        }}
                      >
                        <Calendar size={15} color="var(--primary)" />
                        <span>Manage Timetables</span>
                      </button>

                      <button
                        type="button"
                        className="more-menu-item"
                        style={{
                          ...styles.menuItem,
                          ...(isDeptHoliday ? { color: "var(--danger)" } : {}),
                        }}
                        onClick={() => {
                          setManagingHoliday((v) => !v);
                          setChangingDeptPin(false);
                          setManagingSectionPins(false);
                          setShowFacultyMenu(false);
                        }}
                      >
                        <span style={{ fontSize: "0.95rem", width: "15px", textAlign: "center" }}>🏖️</span>
                        <span>{isDeptHoliday ? "Holiday Active (Manage)" : "Mark Dept Holiday"}</span>
                      </button>

                      <button
                        type="button"
                        className="more-menu-item"
                        style={styles.menuItem}
                        onClick={() => {
                          setManagingSectionPins((v) => !v);
                          if (!resetTargetSection && activeGroup?.ids?.length > 0) {
                            setResetTargetSection(activeGroup.ids[0]);
                          }
                          setResetPinMsg("");
                          setManagingHoliday(false);
                          setChangingDeptPin(false);
                          setShowFacultyMenu(false);
                        }}
                      >
                        <Key size={15} color="var(--primary)" />
                        <span>{managingSectionPins ? "Close Section PINs" : "Reset Section PIN"}</span>
                      </button>

                      <button
                        type="button"
                        className="more-menu-item"
                        style={styles.menuItem}
                        onClick={() => {
                          setChangingDeptPin((v) => !v);
                          setManagingHoliday(false);
                          setManagingSectionPins(false);
                          setShowFacultyMenu(false);
                        }}
                      >
                        <Lock size={15} color="var(--accent-amber, #f59e0b)" />
                        <span>{changingDeptPin ? "Close Dept PIN Settings" : "Change Dept PIN"}</span>
                      </button>

                      <div style={{ borderTop: "1px solid var(--border-subtle)", margin: "0.2rem 0" }} />
                    </>
                  )}

                  <button
                    type="button"
                    className="more-menu-item"
                    style={styles.menuItem}
                    onClick={() => toggleTheme()}
                  >
                    {isDark ? <Sun size={15} color="#f59e0b" /> : <Moon size={15} color="#6366f1" />}
                    <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
                  </button>

                  <button
                    type="button"
                    className="more-menu-item"
                    style={{
                      ...styles.menuItem,
                      color: "var(--danger)",
                    }}
                    onClick={() => {
                      setShowFacultyMenu(false);
                      sessionStorage.removeItem(`faculty_unlocked_${pickYear}_${pickDept}`);
                      setUnlocked(false);
                      navigate("/login");
                    }}
                  >
                    <LogOut size={15} color="var(--danger)" />
                    <span>Lock & Sign Out</span>
                  </button>
                </div>
              )}
            </div>

            <div style={{ ...styles.headerIcon, flexShrink: 0 }}>
              <GraduationCap size={22} color="var(--primary)" />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.4rem 0.6rem" }}>
                <h1 style={styles.title}>Faculty & Management View</h1>
                <span style={{ ...styles.sectionBadge, whiteSpace: "nowrap" }}>Class-by-Class Tracker</span>
              </div>
              <p style={styles.subtitle}>
                Period-by-period class attendance and multi-section roll calls across departments
              </p>
            </div>
          </div>
        </div>

        {/* ── Year, Department, Date, Session Controls ─────────────────────── */}
        <div style={styles.controlsRow} className="faculty-controls-mobile">
          <div style={styles.controlGroup} className="faculty-control-group-mobile">
            <label style={styles.controlLabel}>Academic Year</label>
            <select
              style={styles.selectInput}
              value={pickYear}
              onChange={(e) => {
                setPickYear(e.target.value);
                setPickDept("");
                setSelectedSlotFilter("all");
              }}
            >
              <option value="">Select Year...</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y} Year</option>
              ))}
            </select>
          </div>

          <div style={styles.controlGroup} className="faculty-control-group-mobile">
            <label style={styles.controlLabel}>Department</label>
            <select
              style={styles.selectInput}
              value={pickDept}
              disabled={!pickYear}
              onChange={(e) => {
                setPickDept(e.target.value);
                setSelectedSlotFilter("all");
              }}
            >
              <option value="">Select Dept...</option>
              {deptOptions.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div style={styles.controlGroup} className="faculty-control-group-mobile">
            <label style={styles.controlLabel}>Attendance Date</label>
            <input
              type="date"
              style={styles.selectInput}
              value={date}
              max={todayStr()}
              onChange={(e) => {
                setDate(e.target.value);
                setSelectedSlotFilter("all");
              }}
            />
          </div>

          {/* Dynamic Class/Period Selector */}
          <div style={{ ...styles.controlGroup, flex: 1, minWidth: "220px" }} className="faculty-control-group-mobile">
            <label style={styles.controlLabel}>
              Class / Period Slot ({availableSlotsOnDate.length > 0 ? `${availableSlotsOnDate.length} Today` : "AM/PM"})
            </label>
            <select
              style={{ ...styles.selectInput, width: "100%" }}
              value={selectedSlotFilter}
              onChange={(e) => setSelectedSlotFilter(e.target.value)}
            >
              <option value="all">📚 All Classes (Full Day Overview)</option>
              {availableSlotsOnDate.map((slot) => (
                <option key={slot.key} value={slot.key}>
                  {slot.time ? `${slot.time} · ` : ""}{slot.subject} {slot.faculty ? `(${slot.faculty})` : ""}
                </option>
              ))}
              <option value="morning">☀️ Morning General Session</option>
              <option value="afternoon">🌇 Afternoon General Session</option>
            </select>
          </div>
        </div>
      </header>

      {/* ── Status Messages & PIN Gates ──────────────────────────────────── */}
      {pickYear && pickDept && pinExists === null && !checkFailed && (
        <div style={styles.infoCard} className="glass-panel fade-in-up">
          <Clock size={16} color="var(--primary)" />
          <span>Verifying department security access...</span>
        </div>
      )}

      {pickYear && pickDept && checkFailed && (
        <div style={styles.errorCard} className="glass-panel fade-in-up">
          <ShieldAlert size={20} color="var(--danger)" />
          <div>
            <strong>Access Verification Failed</strong>
            <p style={{ margin: "0.2rem 0 0.6rem", fontSize: "0.85rem" }}>
              Could not check access for {pickYear} · {pickDept}. Please verify your network connection or Firestore permissions.
            </p>
            <button
              type="button"
              style={styles.btnPrimarySm}
              onClick={() => setCheckAttempt((n) => n + 1)}
            >
              Retry Connection
            </button>
          </div>
        </div>
      )}

      {/* Set Initial PIN form */}
      {pickYear && pickDept && pinExists === false && !unlocked && (
        <div style={styles.authCard} className="glass-panel fade-in-up">
          <div style={styles.authIconCircle}>
            <Key size={24} color="var(--primary)" />
          </div>
          <h3 style={styles.authTitle}>Setup Department Access PIN</h3>
          <p style={styles.authSubtitle}>
            No PIN has been configured for <strong>{pickYear} Year · {pickDept}</strong>. Please create a 4–6 digit security PIN to protect faculty access.
          </p>

          <form onSubmit={handleSetPin} style={{ width: "100%", maxWidth: "340px" }}>
            <input
              type="password"
              inputMode="numeric"
              style={styles.authPinInput}
              placeholder="••••"
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value)}
              autoFocus
            />
            {pinError && <p style={styles.authError}>{pinError}</p>}
            <button
              type="submit"
              style={styles.btnPrimaryFull}
              disabled={pinBusy}
            >
              {pinBusy ? "Saving PIN..." : "Set PIN & Access"}
            </button>
          </form>
        </div>
      )}

      {/* Unlock PIN form */}
      {pickYear && pickDept && pinExists === true && !unlocked && (
        <div style={styles.authCard} className="glass-panel fade-in-up">
          <div style={styles.authIconCircle}>
            <Lock size={24} color="var(--primary)" />
          </div>
          <h3 style={styles.authTitle}>Department Security Access</h3>
          <p style={styles.authSubtitle}>
            Enter the access PIN for <strong>{pickYear} Year · {pickDept}</strong> to view attendance rolls.
          </p>

          <form onSubmit={handleCheckPin} style={{ width: "100%", maxWidth: "340px" }}>
            <input
              type="password"
              inputMode="numeric"
              style={styles.authPinInput}
              placeholder="••••"
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value)}
              autoFocus
            />
            {pinError && <p style={styles.authError}>{pinError}</p>}
            <button
              type="submit"
              style={styles.btnPrimaryFull}
              disabled={pinBusy}
            >
              {pinBusy ? "Verifying..." : "Unlock Department View"}
            </button>
          </form>
        </div>
      )}

      {/* ── Unlocked Department View ─────────────────────────────────────── */}
      {unlocked && activeGroup && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
          {/* Department Header & Active Class Filter Pill */}
          <div style={styles.deptHeaderRow}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <h2 style={styles.deptTitle}>
                  {activeGroup.year} Year &middot; {activeGroup.dept} Department
                </h2>
                {selectedSlotFilter !== "all" && (
                  <span style={styles.slotActivePill}>
                    Filtered by: {availableSlotsOnDate.find((s) => s.key === selectedSlotFilter)?.subject || selectedSlotFilter}
                  </span>
                )}
              </div>
              <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                {activeGroup.ids.length} sections enrolled · Attendance on {date}
              </span>
            </div>
          </div>

          {toastMsg && (
            <div style={styles.toastMsg} className="fade-in-up">
              <CheckCircle2 size={16} color="var(--primary)" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* Department Holiday Drawer */}
          {managingHoliday && (
            <div style={styles.changePinBox} className="glass-panel fade-in-up">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span style={{ fontSize: "1.2rem" }}>🏖️</span>
                  <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
                    Faculty Holiday Manager · {activeGroup.year} Year · {activeGroup.dept}
                  </h4>
                </div>
                <button
                  type="button"
                  style={styles.btnSmallOutline}
                  onClick={() => setManagingHoliday(false)}
                >
                  <X size={15} style={{ marginRight: "4px" }} /> Close
                </button>
              </div>

              <p style={{ margin: "0 0 1rem", fontSize: "0.84rem", color: "var(--text-muted)" }}>
                Marking a holiday here automatically cascades across all {activeGroup.ids.length} sections ({activeGroup.ids.map(id => id.split('-')[2]).join(', ')}). All section roll calls are disabled and excluded from student analytics.
              </p>

              {isDeptHoliday && activeHolidayDoc && !isSunday && (
                <div style={{
                  background: "var(--danger-light)",
                  border: "1px solid var(--danger-border)",
                  borderRadius: "var(--radius-sm)",
                  padding: "0.8rem 1rem",
                  marginBottom: "1rem",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "0.6rem",
                }}>
                  <div>
                    <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "var(--danger)" }}>
                      🏖️ Active Holiday: {activeHolidayDoc.reason || "College Holiday"}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "2px" }}>
                      Duration: {activeHolidayDoc.startDate || date} → {activeHolidayDoc.endDate || date} · Applied to all sections
                    </div>
                  </div>
                  <button
                    type="button"
                    style={{ ...styles.btnNavOutline, color: "var(--danger)", borderColor: "var(--danger-border)", background: "var(--bg-surface)" }}
                    onClick={handleRemoveDeptHoliday}
                    disabled={holidayBusy}
                  >
                    {holidayBusy ? "Removing…" : "Remove Holiday for Department"}
                  </button>
                </div>
              )}

              {/* Scope Selection */}
              <div style={{ marginBottom: "0.9rem" }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  HOLIDAY SCOPE:
                </span>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    style={{
                      ...styles.btnSmallOutline,
                      ...(holidayScope === "dept" ? { background: "var(--primary-light)", color: "var(--primary)", borderColor: "var(--primary-border)", fontWeight: 700 } : {}),
                    }}
                    onClick={() => setHolidayScope("dept")}
                  >
                    This Department ({activeGroup.ids.length} Sections: {activeGroup.year}-{activeGroup.dept})
                  </button>
                  <button
                    type="button"
                    style={{
                      ...styles.btnSmallOutline,
                      ...(holidayScope === "college" ? { background: "var(--primary-light)", color: "var(--primary)", borderColor: "var(--primary-border)", fontWeight: 700 } : {}),
                    }}
                    onClick={() => setHolidayScope("college")}
                  >
                    All Departments (Entire College: {allSectionIds.length} Sections)
                  </button>
                </div>
              </div>

              {/* Duration Presets */}
              <div style={{ marginBottom: "0.9rem" }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  DURATION PRESETS:
                </span>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  {[
                    { label: "1 Day (Selected Date)", days: 1 },
                    { label: "2 Days", days: 2 },
                    { label: "3 Days", days: 3 },
                    { label: "5 Days", days: 5 },
                    { label: "1 Week (7 Days)", days: 7 },
                    { label: "10 Days", days: 10 },
                  ].map((p) => {
                    const isActive = holidayDaysCount === p.days;
                    return (
                      <button
                        key={p.days}
                        type="button"
                        style={{
                          ...styles.btnSmallOutline,
                          ...(isActive ? { background: "var(--primary-light)", color: "var(--primary)", borderColor: "var(--primary-border)", fontWeight: 700 } : {}),
                        }}
                        onClick={() => setHolidayPresetDays(p.days)}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Inputs & Submit */}
              <form onSubmit={handleMarkDeptHoliday} style={{ display: "flex", gap: "0.8rem", flexWrap: "wrap", alignItems: "flex-end" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", flex: "1 1 150px" }}>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted)" }}>
                    FROM (START DATE)
                  </label>
                  <input
                    type="date"
                    style={{ ...styles.selectInput, width: "100%" }}
                    value={holidayStartDate}
                    onChange={(e) => setHolidayStartDate(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", flex: "1 1 150px" }}>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted)" }}>
                    TO (END DATE)
                  </label>
                  <input
                    type="date"
                    style={{ ...styles.selectInput, width: "100%" }}
                    min={holidayStartDate}
                    value={holidayEndDate}
                    onChange={(e) => setHolidayEndDate(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", flex: "2 1 220px" }}>
                  <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted)" }}>
                    REASON / OCCASION
                  </label>
                  <input
                    type="text"
                    style={{ ...styles.selectInput, width: "100%" }}
                    placeholder="e.g. Sem exams, Mid-term break, Sports Meet, Bandh"
                    value={holidayReasonInput}
                    onChange={(e) => setHolidayReasonInput(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  style={{ ...styles.btnPrimarySm, height: "38px", padding: "0 1.2rem", fontWeight: 700 }}
                  disabled={holidayBusy}
                >
                  {holidayBusy ? "Marking..." : `Mark Holiday for All ${holidayScope === "college" ? allSectionIds.length : activeGroup.ids.length} Sections (${holidayDaysCount} Days)`}
                </button>
              </form>

              {holidayMsg && (
                <p style={{ margin: "0.8rem 0 0", fontSize: "0.85rem", color: holidayMsg.startsWith("✓") ? "var(--primary)" : "var(--danger)", fontWeight: 600 }}>
                  {holidayMsg}
                </p>
              )}
            </div>
          )}

          {/* Department Holiday Notice Banner */}
          {!loadingRecords && isDeptHoliday && !isSunday && (
            <div
              className="fade-in-up"
              style={{
                background: "rgba(244, 63, 94, 0.09)",
                border: "1px solid rgba(244, 63, 94, 0.3)",
                borderRadius: "12px",
                padding: "0.85rem 1.2rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "0.8rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "var(--radius-full)",
                  background: "rgba(244, 63, 94, 0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.2rem",
                  flexShrink: 0,
                }}>
                  🏖️
                </div>
                <div>
                  <strong style={{ fontSize: "0.95rem", color: "var(--danger)" }}>
                    Holiday Active: {activeHolidayDoc?.reason || "College Holiday"}
                  </strong>
                  <p style={{ margin: "0.15rem 0 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                    Marked for {activeGroup.year} Year · {activeGroup.dept}. Attendance is suspended across sections and excluded from analytics.
                    {activeHolidayDoc?.startDate && activeHolidayDoc?.endDate && ` (${activeHolidayDoc.startDate} → ${activeHolidayDoc.endDate})`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                style={{ ...styles.btnNavOutline, color: "var(--danger)", borderColor: "var(--danger-border)" }}
                onClick={() => setManagingHoliday(true)}
              >
                Manage / Extend Holiday
              </button>
            </div>
          )}

          {/* Change PIN Drawer */}
          {changingDeptPin && (
            <form onSubmit={handleChangeDeptPin} style={styles.changePinBox} className="glass-panel fade-in-up">
              <h4 style={{ margin: "0 0 0.3rem", fontSize: "0.95rem" }}>Update Department PIN</h4>
              <p style={{ margin: "0 0 0.8rem", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Change the access PIN for {activeGroup.year} Year · {activeGroup.dept}.
              </p>
              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.selectInput}
                  placeholder="Current PIN"
                  value={deptCurrentPin}
                  onChange={(e) => setDeptCurrentPin(e.target.value)}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.selectInput}
                  placeholder="New PIN (4–6 digits)"
                  value={deptNewPin}
                  onChange={(e) => setDeptNewPin(e.target.value)}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.selectInput}
                  placeholder="Confirm New PIN"
                  value={deptConfirmPin}
                  onChange={(e) => setDeptConfirmPin(e.target.value)}
                />
                <button type="submit" style={styles.btnPrimarySm} disabled={deptPinBusy}>
                  {deptPinBusy ? "Updating..." : "Save PIN"}
                </button>
              </div>
              {deptPinMsg && (
                <p style={{ margin: "0.6rem 0 0", fontSize: "0.82rem", color: deptPinMsg.startsWith("PIN updated") ? "var(--primary)" : "var(--danger)", fontWeight: 600 }}>
                  {deptPinMsg}
                </p>
              )}
            </form>
          )}

          {/* Reset Section PIN Drawer */}
          {managingSectionPins && (
            <form onSubmit={handleResetSectionPin} style={styles.changePinBox} className="glass-panel fade-in-up">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Key size={18} color="var(--primary)" />
                  <h4 style={{ margin: 0, fontSize: "0.98rem", fontWeight: 700 }}>
                    Reset Section Login PIN
                  </h4>
                </div>
                <button
                  type="button"
                  style={styles.btnSmallOutline}
                  onClick={() => setManagingSectionPins(false)}
                >
                  <X size={15} style={{ marginRight: "4px" }} /> Close
                </button>
              </div>
              <p style={{ margin: "0 0 0.85rem", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                If a section CR forgot their login PIN, select the section below and set a new 4–6 digit PIN directly (no old PIN required).
              </p>
              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
                <select
                  style={styles.selectInput}
                  value={resetTargetSection || activeGroup?.ids?.[0] || ""}
                  onChange={(e) => {
                    setResetTargetSection(e.target.value);
                    setResetPinMsg("");
                  }}
                >
                  {allSectionIds.map((secId) => (
                    <option key={secId} value={secId}>
                      {sectionLabels[secId] || secId}
                    </option>
                  ))}
                </select>
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.selectInput}
                  placeholder="New PIN (4–6 digits)"
                  value={resetNewPin}
                  onChange={(e) => setResetNewPin(e.target.value)}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  style={styles.selectInput}
                  placeholder="Confirm New PIN"
                  value={resetConfirmPin}
                  onChange={(e) => setResetConfirmPin(e.target.value)}
                />
                <button type="submit" style={styles.btnPrimarySm} disabled={resetPinBusy}>
                  {resetPinBusy ? "Saving..." : "Set Section PIN"}
                </button>
              </div>
              {resetPinMsg && (
                <p style={{ margin: "0.65rem 0 0", fontSize: "0.82rem", color: resetPinIsError ? "var(--danger)" : "var(--primary)", fontWeight: 600 }}>
                  {resetPinMsg}
                </p>
              )}
            </form>
          )}

          {loadingRecords && (
            <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
              Loading attendance records for {date}...
            </div>
          )}

          {/* Sunday Holiday Notice Banner */}
          {isSunday && !loadingRecords && (
            <div
              className="fade-in-up"
              style={{
                background: "rgba(245, 158, 11, 0.08)",
                border: "1px solid rgba(245, 158, 11, 0.3)",
                borderRadius: "12px",
                padding: "0.85rem 1.2rem",
                marginBottom: "1.2rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "0.8rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
                <span style={{ fontSize: "1.4rem" }}>🏖️</span>
                <div>
                  <strong style={{ fontSize: "0.92rem", color: "#b45309" }}>
                    Sunday — Weekly Off / College Holiday
                  </strong>
                  <p style={{ margin: "0.15rem 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    College is closed on Sundays. No regular classes or attendance roll calls are scheduled for this date.
                  </p>
                </div>
              </div>
              <button
                type="button"
                style={styles.btnPrimarySm}
                onClick={() => {
                  const d = new Date(date + "T00:00:00");
                  d.setDate(d.getDate() - 1);
                  const yr = d.getFullYear();
                  const mo = String(d.getMonth() + 1).padStart(2, "0");
                  const da = String(d.getDate()).padStart(2, "0");
                  setDate(`${yr}-${mo}-${da}`);
                }}
              >
                📅 View Saturday (Last Working Day) →
              </button>
            </div>
          )}

          {/* Section Summary Cards Grid */}
          {!loadingRecords && (
            <div style={styles.sectionCardsGrid} className="faculty-cards-grid-mobile fade-in-up fade-in-up-delay-1">
              {activeGroup.ids.map((id) => {
                const s = sectionSummaries[id] || { posted: false, classesCount: 0, pct: "0.0", present: 0, absent: 0, classes: [] };
                const isSelected = selectedSection === id;
                const isGood = Number(s.pct) >= 75;
                const secHoliday = dateHolidays[id];

                return (
                  <div
                    key={id}
                    className="glass-panel hover-lift"
                    onClick={() => {
                      setSelectedSection(isSelected ? null : id);
                      setExpandedPeriodIdx(null);
                    }}
                    style={{
                      ...styles.secCard,
                      ...(isSelected ? styles.secCardSelected : {}),
                    }}
                  >
                    <div style={styles.secCardTop}>
                      <div>
                        <h4 style={styles.secCardName}>{sectionLabels[id] || id}</h4>
                        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          {s.total} enrolled · {s.classesCount > 0 ? `${s.classesCount} Class${s.classesCount === 1 ? "" : "es"} Held` : isSunday ? "College Closed (Day Off)" : secHoliday ? `Holiday: ${secHoliday.reason || "College Holiday"}` : "No classes posted"}
                        </span>
                      </div>
                      {s.posted ? (
                        <span style={styles.postedTag}>
                          ✓ {s.classesCount} Done
                        </span>
                      ) : isSunday ? (
                        <span style={{
                          fontSize: "0.74rem",
                          fontWeight: 700,
                          padding: "0.22rem 0.6rem",
                          borderRadius: "6px",
                          background: "rgba(100, 116, 139, 0.12)",
                          color: "#64748b",
                        }}>
                          🏖️ Sunday Off
                        </span>
                      ) : secHoliday ? (
                        <span style={{
                          fontSize: "0.74rem",
                          fontWeight: 700,
                          padding: "0.22rem 0.65rem",
                          borderRadius: "6px",
                          background: "rgba(244, 63, 94, 0.14)",
                          color: "var(--danger)",
                          border: "1px solid rgba(244, 63, 94, 0.3)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}>
                          🏖️ Holiday
                        </span>
                      ) : (
                        <span style={styles.pendingTag}>
                          Pending
                        </span>
                      )}
                    </div>

                    <div style={styles.secCardStats}>
                      <div>
                        <span style={{ fontSize: "1.45rem", fontWeight: 800, color: s.posted ? (isGood ? "var(--primary)" : "var(--danger)") : "var(--text-muted)", fontFamily: "var(--mono)" }}>
                          {s.posted ? `${s.pct}%` : secHoliday ? "🏖️" : "—"}
                        </span>
                        <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                          {secHoliday ? "Holiday Off" : selectedSlotFilter === "all" ? "Day Avg %" : "Period %"}
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "0.88rem", fontWeight: 700, color: s.posted ? "var(--primary)" : secHoliday ? "var(--danger)" : isSunday ? "var(--text-muted)" : "var(--primary)" }}>
                          {s.posted ? `${s.present} Present` : secHoliday ? "Classes Suspended" : isSunday ? "No Classes" : "0 Present"}
                        </div>
                        <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                          {s.posted ? `${s.absent} Absent` : secHoliday ? (secHoliday.reason || "Holiday") : isSunday ? "Weekly Off" : "0 Absent"}
                        </div>
                      </div>
                    </div>

                    {s.posted && (
                      <div style={styles.progressBarTrack}>
                        <div
                          style={{
                            ...styles.progressBarFill,
                            width: `${s.pct}%`,
                            background: isGood
                              ? "linear-gradient(90deg, #10b981, #059669)"
                              : "linear-gradient(90deg, #f43f5e, #e11d48)",
                          }}
                        />
                      </div>
                    )}

                    {/* Class-by-Class mini chips preview */}
                    {s.classes && s.classes.length > 0 && (
                      <div style={styles.miniClassesRow}>
                        {s.classes.map((c, cIdx) => {
                          const p = Object.values(c.records || {}).filter((v) => getStatus(v) === "present").length;
                          const t = Object.keys(c.records || {}).length || s.total;
                          const cPct = t === 0 ? 0 : ((p / t) * 100).toFixed(0);
                          const sub = c.classDetails?.subject || (c.session === "morning" ? "AM" : "PM");

                          return (
                            <span key={cIdx} style={styles.miniClassChip}>
                              <strong>{sub}</strong>: {cPct}%
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div style={styles.secCardFooter}>
                      <span style={{ fontSize: "0.78rem", color: isSelected ? "var(--primary)" : "var(--text-muted)", fontWeight: 700 }}>
                        {isSelected ? "▲ Hide Class-by-Class Breakdown" : "▼ View Class-by-Class Roster"}
                      </span>
                      <button
                        type="button"
                        style={{
                          background: "var(--bg-surface-raised)",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: "var(--radius-sm)",
                          padding: "0.22rem 0.55rem",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          color: "var(--primary)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.3rem",
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openTimetableForSection(id);
                        }}
                        title={`Manage Timetable for ${sectionLabels[id] || id}`}
                      >
                        <Calendar size={12} />
                        <span>Timetable</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Detailed Class-by-Class Breakdown of Selected Section */}
          {selectedSection && (
            <div style={styles.detailCard} className="glass-panel fade-in-up">
              <div style={styles.detailCardHeader}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                    <h3 style={styles.detailCardTitle}>
                      {sectionLabels[selectedSection]} · Class-by-Class Attendance
                    </h3>
                    <span style={styles.sectionBadge}>
                      {activeSectionRecords.length} Period{activeSectionRecords.length === 1 ? "" : "s"} Conducted
                    </span>
                  </div>
                  <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                    Date: {date} · Total Enrolled: {selectedRoster.length} students
                  </span>
                </div>

                <div style={styles.searchBoxSmall}>
                  <Search size={14} color="var(--text-muted)" />
                  <input
                    type="text"
                    placeholder="Search student roll/name..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    style={styles.searchInputSmall}
                  />
                </div>
              </div>

              {activeSectionRecords.length === 0 ? (
                <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <div style={{ fontSize: "2.5rem", marginBottom: "0.6rem" }}>
                    {isSunday ? "🏖️" : "⏰"}
                  </div>
                  <p style={{ margin: "0 0 0.3rem", fontSize: "1rem", fontWeight: 600, color: "var(--text-main)" }}>
                    {isSunday ? "Sunday — College Day Off" : `No Class Attendance Posted`}
                  </p>
                  <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-muted)" }}>
                    {isSunday
                      ? `College is closed on Sundays. No classes were scheduled or taken for ${sectionLabels[selectedSection]} on ${date}.`
                      : `No class attendance records have been posted for ${sectionLabels[selectedSection]} on ${date}.`}
                  </p>
                </div>
              ) : (
                <div style={styles.classesListContainer}>
                  {activeSectionRecords.map((rec, pIdx) => {
                    const details = rec.classDetails;
                    const recs = rec.records || {};
                    const presentCount = Object.values(recs).filter((v) => getStatus(v) === "present").length;
                    const totalCount = Object.keys(recs).length || selectedRoster.length;
                    const pct = totalCount === 0 ? 0 : ((presentCount / totalCount) * 100).toFixed(1);
                    const isGood = Number(pct) >= 75;
                    const isExpanded = expandedPeriodIdx === pIdx;

                    const studentEntries = selectedRoster.map((s) => {
                      const st = getStatus(recs[s.rollNumber]);
                      const updatedAt = getUpdatedAt(recs[s.rollNumber]);
                      const halfDayLeave = getHalfDayLeave(recs[s.rollNumber]);
                      const halfDayReason = getHalfDayReason(recs[s.rollNumber]);
                      const onDuty = getOnDuty(recs[s.rollNumber]);
                      return {
                        ...s,
                        status: st || "absent",
                        updatedAt,
                        halfDayLeave,
                        halfDayReason,
                        onDuty,
                      };
                    });

                    const filteredStudents = studentEntries.filter((s) => {
                      const q = studentSearch.toLowerCase().trim();
                      return s.rollNumber.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
                    });

                    return (
                      <div key={pIdx} style={styles.periodCardBox}>
                        {/* Period Header Card */}
                        <div style={styles.periodCardHeader}>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
                              <span style={styles.periodTypeBadge(details?.type)}>
                                {details?.type === "lab" ? "🔬 LAB (3 HOURS)" : "CLASS (1 HOUR)"}
                              </span>
                              {details?.time && (
                                <span style={styles.periodTimePill}>
                                  <Clock size={12} style={{ marginRight: "3px" }} />
                                  {details.time}
                                </span>
                              )}
                              {details?.subjectCode && (
                                <span style={styles.subCodePill}>{details.subjectCode}</span>
                              )}
                            </div>

                            <h4 style={styles.periodSubjectName}>
                              {details?.subject || (rec.session === "morning" ? "Morning Session" : "Afternoon Session")}
                              {details?.subjectFull && (
                                <span style={styles.periodSubjectFull}> — {details.subjectFull}</span>
                              )}
                            </h4>

                            {details?.faculty && (
                              <div style={styles.periodFacultyRow}>
                                <Users size={13} color="var(--text-muted)" style={{ marginRight: "4px" }} />
                                <span>Faculty In-Charge: <strong style={{ color: "var(--text-main)" }}>{details.faculty}</strong></span>
                              </div>
                            )}
                          </div>

                          <div style={{ textAlign: "right" }}>
                            <div style={{ fontSize: "1.3rem", fontWeight: 800, color: isGood ? "var(--primary)" : "var(--danger)", fontFamily: "var(--mono)" }}>
                              {pct}%
                            </div>
                            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                              <strong style={{ color: "var(--primary)" }}>{presentCount}</strong> / {totalCount} Present
                            </div>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div style={styles.progressBarTrack}>
                          <div
                            style={{
                              ...styles.progressBarFill,
                              width: `${pct}%`,
                              background: isGood
                                ? "linear-gradient(90deg, #10b981, #059669)"
                                : "linear-gradient(90deg, #f43f5e, #e11d48)",
                            }}
                          />
                        </div>

                        {/* Actions Toolbar for this Period */}
                        <div style={styles.periodActionsBar}>
                          <button
                            type="button"
                            style={styles.btnSmallAction}
                            onClick={() => setExpandedPeriodIdx(isExpanded ? null : pIdx)}
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp size={14} style={{ marginRight: "4px" }} />
                                Hide Roll Call
                              </>
                            ) : (
                              <>
                                <ChevronDown size={14} style={{ marginRight: "4px" }} />
                                View Student Roll Call ({presentCount}P / {totalCount - presentCount}A)
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            style={styles.btnSmallAction}
                            onClick={() => handleCopyClassSummary(rec)}
                          >
                            <Share2 size={13} style={{ marginRight: "4px" }} />
                            Copy Class WhatsApp Summary
                          </button>
                        </div>

                        {/* Expanded Student Roll Call Table */}
                        {isExpanded && (
                          <div style={styles.rollCallDrawer} className="fade-in-up">
                            <div style={styles.rollCallHead}>
                              <span style={{ flex: "0 0 160px" }}>Roll Number</span>
                              <span style={{ flex: 1 }}>Student Name</span>
                              <span style={{ flex: "0 0 110px", textAlign: "center" }}>Status</span>
                              <span style={{ flex: "0 0 100px", textAlign: "right" }}>Logged Time</span>
                            </div>

                            <div style={{ maxHeight: "380px", overflowY: "auto" }}>
                              {filteredStudents.map((s) => {
                                const isPresent = s.status === "present";
                                const rollSuffix = s.rollNumber.slice(-2);

                                return (
                                  <div
                                    key={s.rollNumber}
                                    style={{
                                      ...styles.rollCallRow,
                                      background: isPresent ? "rgba(16, 185, 129, 0.04)" : "rgba(225, 29, 72, 0.04)",
                                    }}
                                  >
                                    <div style={{ flex: "0 0 160px", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                      <div style={{
                                        ...styles.rollAvatar,
                                        background: isPresent ? "var(--primary)" : "var(--danger)",
                                      }}>
                                        {rollSuffix}
                                      </div>
                                      <span style={{ fontFamily: "var(--mono)", fontWeight: 700, fontSize: "0.85rem" }}>
                                        {s.rollNumber}
                                      </span>
                                    </div>

                                    <span style={{ flex: 1, fontWeight: 600, color: "var(--text-main)" }}>
                                      {s.name}
                                    </span>

                                    <div style={{ flex: "0 0 190px", textAlign: "center", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", flexWrap: "wrap" }}>
                                      {!isPresent && s.halfDayLeave && (
                                        <span
                                          title={s.halfDayReason || "Half-Day Leave"}
                                          style={{
                                            ...styles.statusChip,
                                            background: "rgba(245, 158, 11, 0.15)",
                                            color: "#d97706",
                                            border: "1px solid rgba(245, 158, 11, 0.35)",
                                          }}
                                        >
                                          {s.halfDayReason ? `Half-Day (${s.halfDayReason})` : "Half-Day Leave"}
                                        </span>
                                      )}
                                      {!isPresent && s.onDuty && (
                                        <span
                                          style={{
                                            ...styles.statusChip,
                                            background: "rgba(99, 102, 241, 0.15)",
                                            color: "#6366f1",
                                            border: "1px solid rgba(99, 102, 241, 0.35)",
                                          }}
                                        >
                                          OD
                                        </span>
                                      )}
                                      <span style={{
                                        ...styles.statusChip,
                                        background: isPresent ? "rgba(16, 185, 129, 0.12)" : "rgba(225, 29, 72, 0.12)",
                                        color: isPresent ? "var(--primary)" : "var(--danger)",
                                        border: isPresent ? "1px solid rgba(16, 185, 129, 0.25)" : "1px solid rgba(225, 29, 72, 0.25)",
                                      }}>
                                        {isPresent ? "✓ Present" : "✕ Absent"}
                                      </span>
                                    </div>

                                    <span style={{ flex: "0 0 100px", textAlign: "right", color: "var(--text-muted)", fontSize: "0.78rem", fontFamily: "var(--mono)" }}>
                                      {s.updatedAt ? formatTime(s.updatedAt) : "—"}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Timetable Manager Modal for Faculty ── */}
      {managingTimetables && (
        <TimetableManager
          key={`${timetableTargetSection}_${timetableTargetSem}`}
          sectionId={timetableTargetSection}
          semester={timetableTargetSem}
          currentTimetable={timetableData}
          readOnly={false}
          onSave={(updated) => {
            setTimetableData(updated);
            setToastMsg(`Timetable successfully saved for ${sectionLabels[timetableTargetSection] || timetableTargetSection} (${timetableTargetSem})!`);
            setTimeout(() => setToastMsg(""), 3000);
          }}
          onClose={() => setManagingTimetables(false)}
          extraHeader={
            <div style={{
              background: "var(--bg-surface-raised)",
              padding: "0.8rem 1rem",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: "0.6rem",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text-muted)" }}>
                  ADMINISTERING SECTION:
                </span>
                {timetableAvailableSems.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>Semester:</span>
                    <select
                      value={timetableTargetSem}
                      onChange={(e) => handleTimetableSemesterChange(e.target.value)}
                      style={{
                        padding: "0.25rem 0.6rem",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--border-subtle)",
                        background: "var(--bg-surface)",
                        color: "var(--text-main)",
                        fontSize: "0.8rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {timetableAvailableSems.map((sem) => (
                        <option key={sem} value={sem}>{sem}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                {activeGroup?.ids.map((id) => {
                  const isCur = timetableTargetSection === id;
                  const secName = sectionLabels[id] || id;
                  return (
                    <button
                      key={id}
                      type="button"
                      style={{
                        padding: "0.35rem 0.75rem",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "0.8rem",
                        fontWeight: isCur ? 700 : 500,
                        border: isCur ? "2px solid var(--primary)" : "1px solid var(--border-subtle)",
                        background: isCur ? "var(--primary-light)" : "var(--bg-surface)",
                        color: isCur ? "var(--primary)" : "var(--text-main)",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                      onClick={() => openTimetableForSection(id, timetableTargetSem)}
                    >
                      {secName}
                    </button>
                  );
                })}
              </div>
            </div>
          }
        />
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
  menuBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    width: "38px",
    height: "38px",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  menuBtnActive: {
    background: "var(--primary-light)",
    color: "var(--primary)",
    borderColor: "var(--primary-border)",
  },
  menuDropdown: {
    position: "absolute",
    top: "calc(100% + 10px)",
    left: 0,
    width: "260px",
    maxWidth: "calc(100vw - 2rem)",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    boxShadow: "var(--shadow-xl)",
    padding: "0.45rem",
    zIndex: 1000,
    display: "flex",
    flexDirection: "column",
    gap: "0.2rem",
  },
  menuItem: {
    display: "flex",
    alignItems: "center",
    gap: "0.65rem",
    width: "100%",
    padding: "0.65rem 0.85rem",
    border: "none",
    background: "transparent",
    color: "var(--text-main)",
    fontSize: "0.85rem",
    fontWeight: 600,
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    textAlign: "left",
    transition: "background 0.12s ease",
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
  slotActivePill: {
    background: "var(--primary-light)",
    color: "var(--primary)",
    border: "1px solid var(--primary-border)",
    padding: "0.15rem 0.55rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.75rem",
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
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  btnSmallOutline: {
    display: "inline-flex",
    alignItems: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.35rem 0.75rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.78rem",
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  controlsRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.9rem",
    marginTop: "1.2rem",
    paddingTop: "1rem",
    borderTop: "1px solid var(--border-subtle)",
    flexWrap: "wrap",
  },
  controlGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "0.3rem",
    minWidth: "140px",
  },
  controlLabel: {
    fontSize: "0.74rem",
    fontWeight: 700,
    color: "var(--text-muted)",
    textTransform: "uppercase",
    letterSpacing: "0.03em",
  },
  selectInput: {
    padding: "0.45rem 0.75rem",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    fontSize: "0.84rem",
    fontWeight: 600,
    outline: "none",
  },
  infoCard: {
    padding: "1rem 1.3rem",
    borderRadius: "var(--radius-md)",
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
    color: "var(--primary)",
    fontSize: "0.88rem",
    fontWeight: 600,
  },
  errorCard: {
    padding: "1.2rem 1.4rem",
    borderRadius: "var(--radius-md)",
    display: "flex",
    alignItems: "flex-start",
    gap: "0.8rem",
    border: "1px solid rgba(225, 29, 72, 0.3)",
    background: "rgba(225, 29, 72, 0.05)",
  },
  toastMsg: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    padding: "0.65rem 1rem",
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    borderRadius: "var(--radius-sm)",
    color: "var(--primary)",
    fontWeight: 600,
    fontSize: "0.85rem",
  },
  btnPrimarySm: {
    background: "var(--primary)",
    color: "#ffffff",
    border: "none",
    padding: "0.45rem 0.95rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.82rem",
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: "0 2px 6px var(--primary-glow)",
  },
  authCard: {
    padding: "2.5rem 1.5rem",
    borderRadius: "var(--radius-lg)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
  },
  authIconCircle: {
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: "1rem",
  },
  authTitle: {
    margin: "0 0 0.4rem",
    fontSize: "1.3rem",
    fontWeight: 800,
    letterSpacing: "-0.01em",
  },
  authSubtitle: {
    margin: "0 0 1.5rem",
    color: "var(--text-muted)",
    fontSize: "0.88rem",
    maxWidth: "420px",
  },
  authPinInput: {
    width: "100%",
    textAlign: "center",
    letterSpacing: "0.35em",
    fontSize: "1.4rem",
    fontWeight: 800,
    padding: "0.65rem 1rem",
    borderRadius: "var(--radius-sm)",
    border: "1.5px solid var(--border-subtle)",
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    outline: "none",
    marginBottom: "1rem",
    boxSizing: "border-box",
  },
  authError: {
    color: "var(--danger)",
    fontSize: "0.82rem",
    margin: "-0.5rem 0 1rem",
    fontWeight: 600,
  },
  btnPrimaryFull: {
    width: "100%",
    background: "var(--primary)",
    color: "#ffffff",
    border: "none",
    padding: "0.65rem 1rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.9rem",
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: "0 4px 12px var(--primary-glow)",
  },
  deptHeaderRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.8rem",
  },
  deptTitle: {
    margin: 0,
    fontSize: "1.35rem",
    fontWeight: 800,
    letterSpacing: "-0.01em",
  },
  changePinBox: {
    padding: "1.1rem 1.3rem",
    borderRadius: "var(--radius-md)",
  },
  sectionCardsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
    gap: "1rem",
  },
  secCard: {
    borderRadius: "var(--radius-md)",
    padding: "1.2rem",
    cursor: "pointer",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    transition: "all 0.15s ease",
  },
  secCardSelected: {
    borderColor: "var(--primary)",
    boxShadow: "0 0 0 2px var(--primary-border)",
  },
  secCardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "0.9rem",
  },
  secCardName: {
    margin: "0 0 0.15rem",
    fontSize: "1.1rem",
    fontWeight: 800,
  },
  postedTag: {
    background: "rgba(16, 185, 129, 0.12)",
    color: "var(--primary)",
    fontSize: "0.72rem",
    fontWeight: 800,
    padding: "0.15rem 0.5rem",
    borderRadius: "var(--radius-full)",
  },
  pendingTag: {
    background: "rgba(245, 158, 11, 0.12)",
    color: "#b45309",
    fontSize: "0.72rem",
    fontWeight: 800,
    padding: "0.15rem 0.5rem",
    borderRadius: "var(--radius-full)",
  },
  secCardStats: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: "0.6rem",
  },
  progressBarTrack: {
    height: "5px",
    borderRadius: "var(--radius-full)",
    background: "#e2e8f0",
    overflow: "hidden",
    marginBottom: "0.8rem",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: "var(--radius-full)",
  },
  miniClassesRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.3rem",
    marginBottom: "0.8rem",
  },
  miniClassChip: {
    fontSize: "0.7rem",
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-muted)",
    padding: "0.15rem 0.45rem",
    borderRadius: "var(--radius-sm)",
    fontFamily: "var(--mono)",
  },
  secCardFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: "0.6rem",
    borderTop: "1px solid var(--border-subtle)",
  },
  detailCard: {
    borderRadius: "var(--radius-lg)",
    padding: "1.4rem",
  },
  detailCardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.8rem",
    marginBottom: "1.2rem",
    paddingBottom: "0.8rem",
    borderBottom: "1px solid var(--border-subtle)",
  },
  detailCardTitle: {
    margin: 0,
    fontSize: "1.2rem",
    fontWeight: 800,
  },
  searchBoxSmall: {
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
    padding: "0.35rem 0.75rem",
  },
  searchInputSmall: {
    border: "none",
    background: "transparent",
    outline: "none",
    fontSize: "0.82rem",
    color: "var(--text-main)",
  },
  classesListContainer: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  periodCardBox: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1rem 1.2rem",
    boxShadow: "var(--shadow-xs)",
  },
  periodCardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "1rem",
    marginBottom: "0.6rem",
  },
  periodTypeBadge: (type) => ({
    background: type === "lab" ? "rgba(139, 92, 246, 0.12)" : "rgba(16, 185, 129, 0.12)",
    color: type === "lab" ? "#7c3aed" : "var(--primary)",
    fontSize: "0.68rem",
    fontWeight: 800,
    padding: "0.15rem 0.45rem",
    borderRadius: "var(--radius-full)",
    letterSpacing: "0.04em",
  }),
  periodTimePill: {
    display: "inline-flex",
    alignItems: "center",
    fontSize: "0.72rem",
    color: "var(--text-muted)",
    fontWeight: 600,
  },
  subCodePill: {
    background: "rgba(15, 23, 42, 0.06)",
    color: "var(--text-muted)",
    padding: "0.1rem 0.4rem",
    borderRadius: "4px",
    fontSize: "0.7rem",
    fontFamily: "var(--mono)",
    fontWeight: 700,
  },
  periodSubjectName: {
    margin: "0 0 0.3rem",
    fontSize: "1.05rem",
    fontWeight: 700,
  },
  periodSubjectFull: {
    fontWeight: 400,
    color: "var(--text-muted)",
    fontSize: "0.88rem",
  },
  periodFacultyRow: {
    display: "flex",
    alignItems: "center",
    fontSize: "0.8rem",
    color: "var(--text-muted)",
  },
  periodActionsBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.5rem",
    marginTop: "0.4rem",
  },
  btnSmallAction: {
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.35rem 0.75rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.78rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
  },
  rollCallDrawer: {
    marginTop: "0.9rem",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    overflow: "hidden",
  },
  rollCallHead: {
    display: "flex",
    background: "var(--bg-surface-raised)",
    padding: "0.65rem 1rem",
    fontWeight: 700,
    fontSize: "0.75rem",
    color: "var(--text-muted)",
    textTransform: "uppercase",
    letterSpacing: "0.03em",
    borderBottom: "1px solid var(--border-subtle)",
  },
  rollCallRow: {
    display: "flex",
    alignItems: "center",
    padding: "0.6rem 1rem",
    borderBottom: "1px solid var(--border-subtle)",
    fontSize: "0.85rem",
  },
  rollAvatar: {
    width: "22px",
    height: "22px",
    borderRadius: "50%",
    color: "#ffffff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.68rem",
    fontWeight: 800,
  },
  statusChip: {
    display: "inline-block",
    padding: "0.15rem 0.5rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.74rem",
    fontWeight: 700,
  },
};

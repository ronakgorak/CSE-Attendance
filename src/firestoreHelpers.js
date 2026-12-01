// src/firestoreHelpers.js
import { doc, setDoc, getDoc, deleteDoc, serverTimestamp, collection, query, where, getDocs, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { SECTIONS } from "./data/sections";
import { SECTION_PINS } from "./data/sectionPins";

// One attendance record per section + date + session (morning/afternoon).
// This lets a CR post attendance twice a day without overwriting.
export function attendanceDocId(sectionId, dateStr, session) {
  return `${sectionId}_${dateStr}_${session}`;
}

// ─── Semester Mapping ────────────────────────────────────────────────────────
// Standard B.Tech / BE numbering:
//  • Year I   -> Sem 1, Sem 2
//  • Year II  -> Sem 3, Sem 4
//  • Year III -> Sem 5, Sem 6
//  • Year IV  -> Sem 7, Sem 8
export const YEAR_TO_SEMESTERS = {
  I: ["Sem 1", "Sem 2"],
  II: ["Sem 3", "Sem 4"],
  III: ["Sem 5", "Sem 6"],
  IV: ["Sem 7", "Sem 8"],
};

export function getSemestersForSection(sectionId) {
  if (!sectionId) return ["Sem 1", "Sem 2"];
  const year = sectionId.split("-")[0];
  return YEAR_TO_SEMESTERS[year] || ["Sem 1", "Sem 2"];
}

export function defaultSemesterForSection(sectionId) {
  const list = getSemestersForSection(sectionId);
  return list[0]; // defaults to the odd/first semester of that year, e.g. Sem 5 for III Year
}

export async function saveAttendance(sectionId, dateStr, session, records, teacherUid, semester, classDetails = null) {
  const id = attendanceDocId(sectionId, dateStr, session);
  const data = {
    sectionId,
    date: dateStr,
    session,
    records, // { rollNumber: "present" | "absent", ... }
    teacherUid,
    semester: semester || defaultSemesterForSection(sectionId),
    updatedAt: serverTimestamp(),
  };
  if (classDetails) {
    data.classDetails = classDetails; // { subject, subjectFull, subjectCode, faculty, type, hours }
  }
  await setDoc(doc(db, "attendance", id), data);
}

export async function getAttendance(sectionId, dateStr, session) {
  const id = attendanceDocId(sectionId, dateStr, session);
  const snap = await getDoc(doc(db, "attendance", id));
  return snap.exists() ? snap.data() : null;
}

// Fetch all attendance records posted across all sections on a specific date (supports class-by-class timetable slots)
export async function getAttendanceByDate(dateStr) {
  const q = query(collection(db, "attendance"), where("date", "==", dateStr));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

// Fetch all attendance records posted for a section on a specific date (all periods/sessions)
export async function getAttendanceForSectionOnDate(sectionId, dateStr) {
  const q = query(
    collection(db, "attendance"),
    where("sectionId", "==", sectionId),
    where("date", "==", dateStr)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

// Default to Morning before noon, Afternoon after — CR can still switch manually.
export function defaultSession() {
  return new Date().getHours() < 12 ? "morning" : "afternoon";
}

// Fetch every attendance record ever posted for a section (all dates, both sessions).
// Used for computing per-student attendance percentages.
export async function getAllAttendanceForSection(sectionId) {
  const q = query(collection(db, "attendance"), where("sectionId", "==", sectionId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

// --- Custom sections: lets CRs register a brand new section (year/dept/division) ---
// straight from the login page, without any code changes or redeploy.

export async function getCustomSections() {
  const snap = await getDocs(collection(db, "customSections"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function registerCustomSection(sectionId, label, pin) {
  const ref = doc(db, "customSections", sectionId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error("A section with that ID already exists.");
  }
  await setDoc(ref, { label, pin });
}

// Checks a PIN against a manually-changed override first (if any), then
// falls back to the built-in static PIN or the registered custom section.
export async function checkSectionPin(sectionId, pin) {
  const overrideSnap = await getDoc(doc(db, "sectionPinOverrides", sectionId));
  if (overrideSnap.exists()) {
    return overrideSnap.data().pin === pin;
  }
  if (SECTION_PINS[sectionId]) {
    return SECTION_PINS[sectionId] === pin;
  }
  const snap = await getDoc(doc(db, "customSections", sectionId));
  if (!snap.exists()) return false;
  return snap.data().pin === pin;
}

// Lets a CR change their own section's login PIN (built-in or custom),
// as long as they can prove they know the current one. The new PIN is
// stored as an override, which checkSectionPin always checks first —
// this works uniformly whether the section was hardcoded in code or
// self-registered later.
export async function changeSectionPin(sectionId, currentPin, newPin) {
  const ok = await checkSectionPin(sectionId, currentPin);
  if (!ok) {
    throw new Error("Current PIN is incorrect.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN should be 4–6 digits.");
  }
  await setDoc(doc(db, "sectionPinOverrides", sectionId), { pin: newPin });
}

// Lets an authenticated faculty member reset any section's login PIN directly
// without needing the old/forgotten PIN.
export async function facultyResetSectionPin(sectionId, newPin) {
  if (!sectionId) {
    throw new Error("Please select a section.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN must be 4–6 digits.");
  }
  await setDoc(doc(db, "sectionPinOverrides", sectionId), { pin: newPin });
}
// Stored separately from the base roster JSON files so we never lose the
// original data; this doc just tracks what's been added or removed on top.
export async function getRosterOverrides(sectionId) {
  const snap = await getDoc(doc(db, "rosterOverrides", sectionId));
  return snap.exists() ? snap.data() : { added: [], removedRollNumbers: [] };
}

export async function addStudentToRoster(sectionId, student) {
  const current = await getRosterOverrides(sectionId);
  const added = [
    ...current.added.filter((s) => s.rollNumber !== student.rollNumber),
    student,
  ];
  const removedRollNumbers = current.removedRollNumbers.filter(
    (r) => r !== student.rollNumber
  );
  await setDoc(doc(db, "rosterOverrides", sectionId), { added, removedRollNumbers });
}

export async function removeStudentFromRoster(sectionId, rollNumber) {
  const current = await getRosterOverrides(sectionId);
  const added = current.added.filter((s) => s.rollNumber !== rollNumber);
  const removedRollNumbers = current.removedRollNumbers.includes(rollNumber)
    ? current.removedRollNumbers
    : [...current.removedRollNumbers, rollNumber];
  await setDoc(doc(db, "rosterOverrides", sectionId), { added, removedRollNumbers });
}

// Combines the base roster (from the JSON files) with whatever has been
// added/removed since, giving the real current class list for a section.
// Always returned sorted by roll number so new additions land in the
// right place everywhere (CR page, Faculty view, Analytics), not just
// tacked on at the end.
export async function getEffectiveRoster(sectionId) {
  const base = SECTIONS[sectionId]?.roster || [];
  const overrides = await getRosterOverrides(sectionId);
  const removedSet = new Set(overrides.removedRollNumbers);
  const filteredBase = base.filter((s) => !removedSet.has(s.rollNumber));
  const combined = [...filteredBase, ...overrides.added];
  return combined.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
}

export function todayStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// --- Promoting a section to the next academic year ---
// "Year" is baked into the sectionId (YEAR-DEPT-SECTION), so moving from
// III to IV year means creating a brand-new section rather than editing
// the old one. This copies the CURRENT roster across so nobody has to
// retype 60+ names — but deliberately does NOT copy attendance history,
// since a new academic year should start with a clean slate.

const YEAR_SEQUENCE = ["I", "II", "III", "IV"];

export function nextYearFor(year) {
  const idx = YEAR_SEQUENCE.indexOf(year);
  if (idx === -1 || idx === YEAR_SEQUENCE.length - 1) return null;
  return YEAR_SEQUENCE[idx + 1];
}

export async function sectionExists(sectionId) {
  if (SECTIONS[sectionId]) return true;
  const snap = await getDoc(doc(db, "customSections", sectionId));
  return snap.exists();
}

export async function promoteToNextYear(sectionId, currentPin, newPin) {
  const ok = await checkSectionPin(sectionId, currentPin);
  if (!ok) {
    throw new Error("Current PIN is incorrect.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN should be 4–6 digits.");
  }

  const [year, dept, section] = sectionId.split("-");
  const nextYear = nextYearFor(year);
  if (!nextYear) {
    throw new Error(`"${year}" has no next year to promote to.`);
  }

  const newSectionId = `${nextYear}-${dept}-${section}`;
  if (await sectionExists(newSectionId)) {
    throw new Error(`${newSectionId} already exists — nothing to do.`);
  }

  const roster = await getEffectiveRoster(sectionId);
  const label = `${nextYear} ${dept} ${section}`;

  await registerCustomSection(newSectionId, label, newPin);
  await setDoc(doc(db, "rosterOverrides", newSectionId), {
    added: roster,
    removedRollNumbers: [],
  });

  return newSectionId;
}

// --- Department-level access control for Faculty View ---
// One PIN per Year+Department (e.g. "III-CSE"), independent of any CR's
// section PIN. First person to pick a Year+Dept with no PIN yet sets one;
// after that, everyone must enter it to view that department's data.

function departmentKey(year, dept) {
  return `${year}-${dept}`;
}

export async function getDepartmentPin(year, dept) {
  const snap = await getDoc(doc(db, "departmentAccess", departmentKey(year, dept)));
  return snap.exists() ? snap.data().pin : null;
}

export async function setDepartmentPin(year, dept, pin) {
  const ref = doc(db, "departmentAccess", departmentKey(year, dept));
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error("A PIN has already been set for this department.");
  }
  await setDoc(ref, { pin });
}

export async function checkDepartmentPin(year, dept, pin) {
  const stored = await getDepartmentPin(year, dept);
  return stored !== null && stored === pin;
}

// Lets anyone who knows the current department PIN change it to a new one.
export async function changeDepartmentPin(year, dept, currentPin, newPin) {
  const ok = await checkDepartmentPin(year, dept, currentPin);
  if (!ok) {
    throw new Error("Current PIN is incorrect.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN should be 4–6 digits.");
  }
  await setDoc(doc(db, "departmentAccess", departmentKey(year, dept)), { pin: newPin });
}

// ─── Holiday Marking ──────────────────────────────────────────────────────────
// Holidays are per-section and per-date. When a date is marked as a holiday,
// Analytics excludes all sessions on that date from the total count so absent
// sessions don't unfairly hurt student percentages.

export function holidayDocId(sectionId, date) {
  return `${sectionId}_${date}`;
}

export function getDatesInRange(startDate, endDate) {
  const dates = [];
  if (!startDate) return [];
  if (!endDate || endDate < startDate) return [startDate];
  let curr = new Date(startDate + "T00:00:00");
  const end = new Date(endDate + "T00:00:00");
  while (curr <= end) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, "0");
    const d = String(curr.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
}

export async function markHoliday(sectionId, date, reason = "") {
  return markHolidayRange(sectionId, date, date, reason);
}

export async function markHolidayRange(sectionId, startDate, endDate, reason = "") {
  const dates = getDatesInRange(startDate, endDate || startDate);
  const batch = writeBatch(db);
  for (const d of dates) {
    const id = holidayDocId(sectionId, d);
    batch.set(doc(db, "holidays", id), {
      sectionId,
      date: d,
      startDate,
      endDate: endDate || startDate,
      reason: reason.trim(),
      markedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return dates.length;
}

export async function removeHoliday(sectionId, date) {
  const id = holidayDocId(sectionId, date);
  await deleteDoc(doc(db, "holidays", id));
}

export async function removeHolidayRange(sectionId, startDate, endDate) {
  const dates = getDatesInRange(startDate, endDate || startDate);
  const batch = writeBatch(db);
  for (const d of dates) {
    const id = holidayDocId(sectionId, d);
    batch.delete(doc(db, "holidays", id));
  }
  await batch.commit();
  return dates.length;
}

export async function getHolidayDoc(sectionId, date) {
  const id = holidayDocId(sectionId, date);
  const snap = await getDoc(doc(db, "holidays", id));
  return snap.exists() ? snap.data() : null;
}

export async function getHolidaysForDate(date) {
  if (!date) return [];
  const q = query(collection(db, "holidays"), where("date", "==", date));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

export async function markDepartmentHoliday(sectionIds, startDate, endDate, reason = "") {
  const dates = getDatesInRange(startDate, endDate || startDate);
  let batch = writeBatch(db);
  let count = 0;
  for (const secId of sectionIds) {
    for (const d of dates) {
      const id = holidayDocId(secId, d);
      batch.set(doc(db, "holidays", id), {
        sectionId: secId,
        date: d,
        startDate,
        endDate: endDate || startDate,
        reason: reason.trim(),
        markedBy: "faculty",
        markedAt: serverTimestamp(),
      });
      count++;
      if (count % 400 === 0) {
        await batch.commit();
        batch = writeBatch(db);
      }
    }
  }
  if (count % 400 !== 0) {
    await batch.commit();
  }
  return { sectionsCount: sectionIds.length, daysCount: dates.length };
}

export async function removeDepartmentHoliday(sectionIds, startDate, endDate) {
  const dates = getDatesInRange(startDate, endDate || startDate);
  let batch = writeBatch(db);
  let count = 0;
  for (const secId of sectionIds) {
    for (const d of dates) {
      const id = holidayDocId(secId, d);
      batch.delete(doc(db, "holidays", id));
      count++;
      if (count % 400 === 0) {
        await batch.commit();
        batch = writeBatch(db);
      }
    }
  }
  if (count % 400 !== 0) {
    await batch.commit();
  }
  return { sectionsCount: sectionIds.length, daysCount: dates.length };
}

export async function getHolidays(sectionId) {
  const q = query(collection(db, "holidays"), where("sectionId", "==", sectionId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data()); // [{ sectionId, date, reason, markedAt }]
}

export async function isHoliday(sectionId, date) {
  if (date) {
    const d = new Date(date + "T00:00:00");
    if (d.getDay() === 0) return true; // Sunday is always a weekly off / holiday
  }
  const id = holidayDocId(sectionId, date);
  const snap = await getDoc(doc(db, "holidays", id));
  return snap.exists();
}

// ─── Bulk Roster Import ───────────────────────────────────────────────────────
// Accepts an array of { rollNumber, name } objects parsed from a CSV/Excel file
// and merges them into the section's rosterOverrides in a single Firestore write.
//
// Rules:
//  • Students already in the base JSON roster (and not removed) are skipped —
//    they're already there.
//  • Students in the base roster who were previously removed are un-removed.
//  • Students not in the base roster at all are added to the `added` array.
//  • Existing `added` entries are updated (by rollNumber) if the import includes
//    a newer version of the same student.
//
// Returns { imported, skipped } counts.
export async function importRosterBatch(sectionId, newStudents) {
  const baseRoster = SECTIONS[sectionId]?.roster || [];
  const baseByRoll = new Map(baseRoster.map((s) => [s.rollNumber, s]));

  const current = await getRosterOverrides(sectionId);
  const addedByRoll = new Map(current.added.map((s) => [s.rollNumber, s]));
  const removedSet = new Set(current.removedRollNumbers);

  let imported = 0;
  let skipped = 0;

  for (const student of newStudents) {
    const roll = student.rollNumber;
    if (baseByRoll.has(roll) && !removedSet.has(roll)) {
      // Already in effective roster — nothing to do.
      skipped++;
    } else if (removedSet.has(roll)) {
      // Previously removed — restore by removing from the removed set and
      // updating the name if the import has a different one.
      removedSet.delete(roll);
      if (!baseByRoll.has(roll)) {
        // Was a custom-added student that got removed; re-add it.
        addedByRoll.set(roll, student);
      }
      imported++;
    } else {
      // Brand-new student (not in base roster, not previously added).
      addedByRoll.set(roll, student);
      imported++;
    }
  }

  await setDoc(doc(db, "rosterOverrides", sectionId), {
    added: [...addedByRoll.values()],
    removedRollNumbers: [...removedSet],
  });

  return { imported, skipped };
}

// ─── Timetable Management ────────────────────────────────────────────────────
// Each section and semester has one timetable document in `timetables`.
// Document ID: `${sectionId}_${semester}` (e.g., "III-CSE-B_Sem 5")

export function timetableDocId(sectionId, semester) {
  return `${sectionId}_${semester}`;
}

export async function saveTimetable(sectionId, semester, schedule, metadata = {}) {
  const id = timetableDocId(sectionId, semester);
  await setDoc(doc(db, "timetables", id), {
    sectionId,
    semester,
    schedule, // { MON: [...slots], TUE: [...slots], ... }
    metadata, // { classIncharge, room, ... }
    updatedAt: serverTimestamp(),
  });
}

export async function getTimetable(sectionId, semester) {
  const id = timetableDocId(sectionId, semester);
  const snap = await getDoc(doc(db, "timetables", id));
  return snap.exists() ? snap.data() : null;
}

export async function deleteTimetable(sectionId, semester) {
  const id = timetableDocId(sectionId, semester);
  await deleteDoc(doc(db, "timetables", id));
}

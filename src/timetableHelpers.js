// src/timetableHelpers.js
import * as XLSX from "xlsx";

export const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];

export const DAY_FULL_NAMES = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
};

// Normalize day input to 3-letter uppercase (MON, TUE, etc.)
export function normalizeDay(val) {
  if (!val) return null;
  const s = String(val).trim().toUpperCase();
  if (WEEKDAYS.includes(s)) return s;
  if (s.startsWith("MON")) return "MON";
  if (s.startsWith("TUE")) return "TUE";
  if (s.startsWith("WED")) return "WED";
  if (s.startsWith("THU")) return "THU";
  if (s.startsWith("FRI")) return "FRI";
  if (s.startsWith("SAT")) return "SAT";
  return null;
}

// Get today's 3-letter weekday code (e.g. MON)
// Returns null on Sunday (0) as Sunday is a college weekend / holiday
export function getTodayWeekdayCode() {
  const dayIndex = new Date().getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  if (dayIndex === 0) return null;
  const map = [null, "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  return map[dayIndex] || null;
}

// Compresses an image file (JPG/PNG/WebP) on an HTML5 canvas to keep Firestore documents lightweight (<250KB)
export function compressImageFile(file, maxWidth = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      return reject(new Error("Selected file is not an image."));
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxWidth) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64 = dataUrl.split(",")[1];
        resolve({
          dataUrl,
          base64,
          mimeType: "image/jpeg",
          name: file.name,
          type: "image",
          width,
          height,
          size: Math.round((dataUrl.length * 3) / 4),
        });
      };
      img.onerror = () => reject(new Error("Failed to load image for processing."));
      img.src = e.target.result;
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

// Reads a PDF file as base64 data URL
export function readPdfFile(file) {
  return new Promise((resolve, reject) => {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      return reject(new Error("Selected file is not a PDF."));
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const base64 = dataUrl.split(",")[1];
      resolve({
        dataUrl,
        base64,
        mimeType: "application/pdf",
        name: file.name,
        type: "pdf",
        size: file.size,
      });
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

// Built-in MRCE College Timetable template matching the real college schedule
export function getMRCESampleTimetable() {
  const meta = {
    classIncharge: "Mr. Madhu Kumar",
    roomNo: "LH: 202",
    college: "Malla Reddy College of Engineering",
    academicYear: "2026-2027",
  };

  const schedule = {
    MON: [
      { id: "MON_P1_CG", day: "MON", period: "1", periodLabel: "Period I", time: "09:30 AM - 10:30 AM", subject: "CG", subjectFull: "Computer Graphics", subjectCode: "CS521PE", faculty: "Mr. S. Madhu Kumar", type: "theory", hours: 1 },
      { id: "MON_P2_DAA", day: "MON", period: "2", periodLabel: "Period II", time: "10:30 AM - 11:30 AM", subject: "DAA", subjectFull: "Design & Analysis of Algorithms", subjectCode: "CS501PC", faculty: "Dr. B. Laxmi kantha", type: "theory", hours: 1 },
      { id: "MON_P3_CN", day: "MON", period: "3", periodLabel: "Period III", time: "11:40 AM - 12:40 PM", subject: "CN", subjectFull: "Computer Networks", subjectCode: "CS502PC", faculty: "Mr. S. Venkatesh", type: "theory", hours: 1 },
      { id: "MON_P4_DEVOPS", day: "MON", period: "4", periodLabel: "Period IV", time: "01:30 PM - 02:20 PM", subject: "DEVOPS", subjectFull: "DevOps", subjectCode: "CS503PC", faculty: "Mr. B. Shivakarthik", type: "theory", hours: 1 },
      { id: "MON_P5_PPL", day: "MON", period: "5", periodLabel: "Period V", time: "02:20 PM - 03:10 PM", subject: "PPL", subjectFull: "Principles of Programming Languages", subjectCode: "CS515PE", faculty: "Mr. Kamlakar", type: "theory", hours: 1 },
      { id: "MON_P6_CN", day: "MON", period: "6", periodLabel: "Period VI", time: "03:10 PM - 04:00 PM", subject: "CN", subjectFull: "Computer Networks", subjectCode: "CS502PC", faculty: "Mr. S. Venkatesh", type: "theory", hours: 1 },
    ],
    TUE: [
      { id: "TUE_P1_DAA", day: "TUE", period: "1", periodLabel: "Period I", time: "09:30 AM - 10:30 AM", subject: "DAA", subjectFull: "Design & Analysis of Algorithms", subjectCode: "CS501PC", faculty: "Dr. B. Laxmi kantha", type: "theory", hours: 1 },
      { id: "TUE_P2_CN", day: "TUE", period: "2", periodLabel: "Period II", time: "10:30 AM - 11:30 AM", subject: "CN", subjectFull: "Computer Networks", subjectCode: "CS502PC", faculty: "Mr. S. Venkatesh", type: "theory", hours: 1 },
      { id: "TUE_P3_PPL", day: "TUE", period: "3", periodLabel: "Period III", time: "11:40 AM - 12:40 PM", subject: "PPL", subjectFull: "Principles of Programming Languages", subjectCode: "CS515PE", faculty: "Mr. Kamlakar", type: "theory", hours: 1 },
      { id: "TUE_P4-6_FLUTTERLAB", day: "TUE", period: "4-6", periodLabel: "Lab (Periods IV-VI)", time: "01:30 PM - 04:00 PM", subject: "FLUTTER LAB", subjectFull: "UI Design - Flutter Lab", subjectCode: "CS506PC", faculty: "Dr. B. Laxmi kantha / Mr. Kamalaker", type: "lab", hours: 3 },
    ],
    WED: [
      { id: "WED_P1-3_AECSLAB", day: "WED", period: "1-3", periodLabel: "Lab (Periods I-III)", time: "09:30 AM - 12:40 PM", subject: "AECS LAB", subjectFull: "Adv. Eng. Comm. Skills Lab", subjectCode: "EN508HS", faculty: "Miss. Blessy sharon", type: "lab", hours: 3 },
      { id: "WED_P4_DEVOPS", day: "WED", period: "4", periodLabel: "Period IV", time: "01:30 PM - 02:20 PM", subject: "DEVOPS", subjectFull: "DevOps", subjectCode: "CS503PC", faculty: "Mr. B. Shivakarthik", type: "theory", hours: 1 },
      { id: "WED_P5_DAA", day: "WED", period: "5", periodLabel: "Period V", time: "02:20 PM - 03:10 PM", subject: "DAA", subjectFull: "Design & Analysis of Algorithms", subjectCode: "CS501PC", faculty: "Dr. B. Laxmi kantha", type: "theory", hours: 1 },
      { id: "WED_P6_CG", day: "WED", period: "6", periodLabel: "Period VI", time: "03:10 PM - 04:00 PM", subject: "CG", subjectFull: "Computer Graphics", subjectCode: "CS521PE", faculty: "Mr. S. Madhu Kumar", type: "theory", hours: 1 },
    ],
    THU: [
      { id: "THU_P1-3_CNLAB", day: "THU", period: "1-3", periodLabel: "Lab (Periods I-III)", time: "09:30 AM - 12:40 PM", subject: "CN LAB", subjectFull: "Computer Networks Lab", subjectCode: "CS504PC", faculty: "Mr. S. Venkatesh / Mr. Madhu Kumar", type: "lab", hours: 3 },
      { id: "THU_P4_CN", day: "THU", period: "4", periodLabel: "Period IV", time: "01:30 PM - 02:20 PM", subject: "CN", subjectFull: "Computer Networks", subjectCode: "CS502PC", faculty: "Mr. S. Venkatesh", type: "theory", hours: 1 },
      { id: "THU_P5_PPL", day: "THU", period: "5", periodLabel: "Period V", time: "02:20 PM - 03:10 PM", subject: "PPL", subjectFull: "Principles of Programming Languages", subjectCode: "CS515PE", faculty: "Mr. Kamlakar", type: "theory", hours: 1 },
      { id: "THU_P6_DEVOPS", day: "THU", period: "6", periodLabel: "Period VI", time: "03:10 PM - 04:00 PM", subject: "DEVOPS", subjectFull: "DevOps", subjectCode: "CS503PC", faculty: "Mr. B. Shivakarthik", type: "theory", hours: 1 },
    ],
    FRI: [
      { id: "FRI_P1_PPL", day: "FRI", period: "1", periodLabel: "Period I", time: "09:30 AM - 10:30 AM", subject: "PPL", subjectFull: "Principles of Programming Languages", subjectCode: "CS515PE", faculty: "Mr. Kamlakar", type: "theory", hours: 1 },
      { id: "FRI_P2_DEVOPS", day: "FRI", period: "2", periodLabel: "Period II", time: "10:30 AM - 11:30 AM", subject: "DEVOPS", subjectFull: "DevOps", subjectCode: "CS503PC", faculty: "Mr. B. Shivakarthik", type: "theory", hours: 1 },
      { id: "FRI_P3_DAA", day: "FRI", period: "3", periodLabel: "Period III", time: "11:40 AM - 12:40 PM", subject: "DAA", subjectFull: "Design & Analysis of Algorithms", subjectCode: "CS501PC", faculty: "Dr. B. Laxmi kantha", type: "theory", hours: 1 },
      { id: "FRI_P4-6_DEVOPSLAB", day: "FRI", period: "4-6", periodLabel: "Lab (Periods IV-VI)", time: "01:30 PM - 04:00 PM", subject: "DEVOPS LAB", subjectFull: "DevOps Lab", subjectCode: "CS505PC", faculty: "Mr. B. Shivakarthik / Mr. Kamlakar", type: "lab", hours: 3 },
    ],
    SAT: [
      { id: "SAT_P1_CN", day: "SAT", period: "1", periodLabel: "Period I", time: "09:30 AM - 10:30 AM", subject: "CN", subjectFull: "Computer Networks", subjectCode: "CS502PC", faculty: "Mr. S. Venkatesh", type: "theory", hours: 1 },
      { id: "SAT_P2_PPL", day: "SAT", period: "2", periodLabel: "Period II", time: "10:30 AM - 11:30 AM", subject: "PPL", subjectFull: "Principles of Programming Languages", subjectCode: "CS515PE", faculty: "Mr. Kamlakar", type: "theory", hours: 1 },
      { id: "SAT_P3_CG", day: "SAT", period: "3", periodLabel: "Period III", time: "11:40 AM - 12:40 PM", subject: "CG", subjectFull: "Computer Graphics", subjectCode: "CS521PE", faculty: "Mr. S. Madhu Kumar", type: "theory", hours: 1 },
      { id: "SAT_P4_DAA", day: "SAT", period: "4", periodLabel: "Period IV", time: "01:30 PM - 02:20 PM", subject: "DAA", subjectFull: "Design & Analysis of Algorithms", subjectCode: "CS501PC", faculty: "Dr. B. Laxmi kantha", type: "theory", hours: 1 },
      { id: "SAT_P5_DEVOPS", day: "SAT", period: "5", periodLabel: "Period V", time: "02:20 PM - 03:10 PM", subject: "DEVOPS", subjectFull: "DevOps", subjectCode: "CS503PC", faculty: "Mr. B. Shivakarthik", type: "theory", hours: 1 },
      { id: "SAT_P6_CG", day: "SAT", period: "6", periodLabel: "Period VI", time: "03:10 PM - 04:00 PM", subject: "CG", subjectFull: "Computer Graphics", subjectCode: "CS521PE", faculty: "Mr. S. Madhu Kumar", type: "theory", hours: 1 },
    ],
  };

  return { schedule, metadata: meta };
}

// Uses Gemini Vision API to parse an uploaded image or PDF into structured timetable JSON
export async function extractTimetableWithGemini({ base64, mimeType, apiKey }) {
  const prompt = `You are an expert college timetable reader.
Analyze this timetable image or PDF document carefully.
Extract the complete weekly schedule and faculty details.

Return ONLY a valid JSON object strictly matching this schema:
{
  "classIncharge": "string (name of class incharge if mentioned)",
  "roomNo": "string (e.g. LH: 202)",
  "schedule": {
    "MON": [
      {
        "period": "1",
        "periodLabel": "Period I",
        "time": "09:30 AM - 10:30 AM",
        "subject": "CG",
        "subjectFull": "Computer Graphics",
        "subjectCode": "CS521PE",
        "faculty": "Mr. S. Madhu Kumar",
        "type": "theory",
        "hours": 1
      }
    ],
    "TUE": [],
    "WED": [],
    "THU": [],
    "FRI": [],
    "SAT": []
  }
}

IMPORTANT RULES:
1. Multi-hour labs (e.g. 3-hour lab spanning Periods 1-3 or 4-6 like Flutter Lab, AECS Lab, CN Lab, DevOps Lab) MUST be collapsed into a SINGLE entry with:
   - "type": "lab"
   - "hours": 3
   - "period": "1-3" or "4-6"
   - "periodLabel": "Lab (Periods 1-3)" or "Lab (Periods 4-6)"
   - "time": full duration e.g. "01:30 PM - 04:00 PM"
2. Match faculty names from the faculty list table at the bottom to each subject short code.
3. Every day MON through SAT must have its list of slots.
4. If a slot is empty or sports/library, you may omit or include with subject "Library/Sports".`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "image/jpeg",
                data: base64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("No response text from Gemini Vision.");
  }

  const parsed = JSON.parse(text);
  if (!parsed.schedule) {
    throw new Error("Invalid format returned by AI: missing schedule object.");
  }

  // Ensure all weekdays exist and slots have IDs
  const schedule = {
    MON: [],
    TUE: [],
    WED: [],
    THU: [],
    FRI: [],
    SAT: [],
  };

  const subjectSet = new Map();

  WEEKDAYS.forEach((day) => {
    const rawSlots = parsed.schedule[day] || [];
    schedule[day] = rawSlots.map((slot, idx) => {
      const p = slot.period || String(idx + 1);
      const isLab = slot.type === "lab" || slot.hours > 1 || (slot.subject || "").toLowerCase().includes("lab");
      const id = `${day}_P${p}_${(slot.subject || "SUB").replace(/[^a-zA-Z0-9]/g, "")}`;
      const slotObj = {
        id,
        day,
        period: p,
        periodLabel: slot.periodLabel || (isLab ? `Lab (Periods ${p})` : `Period ${p}`),
        time: slot.time || "",
        subject: slot.subject || "Subject",
        subjectFull: slot.subjectFull || slot.subject || "Subject",
        subjectCode: slot.subjectCode || "",
        faculty: slot.faculty || "Faculty",
        type: isLab ? "lab" : "theory",
        hours: isLab ? slot.hours || 3 : 1,
      };
      if (!subjectSet.has(slotObj.subject)) {
        subjectSet.set(slotObj.subject, {
          subject: slotObj.subject,
          subjectFull: slotObj.subjectFull,
          subjectCode: slotObj.subjectCode,
          faculty: slotObj.faculty,
          type: slotObj.type,
        });
      }
      return slotObj;
    });
  });

  return {
    schedule,
    classIncharge: parsed.classIncharge || "",
    roomNo: parsed.roomNo || "",
    subjects: Array.from(subjectSet.values()),
    totalSlots: Object.values(schedule).reduce((acc, l) => acc + l.length, 0),
  };
}

// Generates and downloads a pre-formatted Excel template for CRs to fill out
export function downloadTimetableTemplate(sectionId = "SECTION", semester = "Sem 5") {
  const sampleData = [
    {
      Day: "MON",
      Period: "1",
      Time: "09:30 AM - 10:30 AM",
      "Subject Code": "CS521PE",
      "Subject Short": "CG",
      "Subject Full Name": "Computer Graphics",
      "Faculty Name": "Mr. S. Madhu Kumar",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "MON",
      Period: "2",
      Time: "10:30 AM - 11:30 AM",
      "Subject Code": "CS501PC",
      "Subject Short": "DAA",
      "Subject Full Name": "Design & Analysis of Algorithms",
      "Faculty Name": "Dr. B. Laxmi kantha",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "MON",
      Period: "3",
      Time: "11:40 AM - 12:40 PM",
      "Subject Code": "CS502PC",
      "Subject Short": "CN",
      "Subject Full Name": "Computer Networks",
      "Faculty Name": "Mr. S. Venkatesh",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "MON",
      Period: "4",
      Time: "01:30 PM - 02:20 PM",
      "Subject Code": "CS503PC",
      "Subject Short": "DEVOPS",
      "Subject Full Name": "DevOps",
      "Faculty Name": "Mr. B. Shivakarthik",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "MON",
      Period: "5",
      Time: "02:20 PM - 03:10 PM",
      "Subject Code": "CS515PE",
      "Subject Short": "PPL",
      "Subject Full Name": "Principles of Programming Languages",
      "Faculty Name": "Mr. Kamlakar",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "MON",
      Period: "6",
      Time: "03:10 PM - 04:00 PM",
      "Subject Code": "CS502PC",
      "Subject Short": "CN",
      "Subject Full Name": "Computer Networks",
      "Faculty Name": "Mr. S. Venkatesh",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "TUE",
      Period: "1",
      Time: "09:30 AM - 10:30 AM",
      "Subject Code": "CS501PC",
      "Subject Short": "DAA",
      "Subject Full Name": "Design & Analysis of Algorithms",
      "Faculty Name": "Dr. B. Laxmi kantha",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "TUE",
      Period: "2",
      Time: "10:30 AM - 11:30 AM",
      "Subject Code": "CS502PC",
      "Subject Short": "CN",
      "Subject Full Name": "Computer Networks",
      "Faculty Name": "Mr. S. Venkatesh",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "TUE",
      Period: "3",
      Time: "11:40 AM - 12:40 PM",
      "Subject Code": "CS515PE",
      "Subject Short": "PPL",
      "Subject Full Name": "Principles of Programming Languages",
      "Faculty Name": "Mr. Kamlakar",
      Type: "Class",
      Hours: 1,
    },
    {
      Day: "TUE",
      Period: "4-6",
      Time: "01:30 PM - 04:00 PM",
      "Subject Code": "CS506PC",
      "Subject Short": "FLUTTER LAB",
      "Subject Full Name": "UI Design - Flutter Lab",
      "Faculty Name": "Dr. B. Laxmi kantha / Mr. Kamlakar",
      Type: "Lab",
      Hours: 3,
    },
    {
      Day: "WED",
      Period: "1-3",
      Time: "09:30 AM - 12:40 PM",
      "Subject Code": "EN508HS",
      "Subject Short": "AECS LAB",
      "Subject Full Name": "Adv. Eng. Comm. Skills Lab",
      "Faculty Name": "Miss. Blessy sharon",
      Type: "Lab",
      Hours: 3,
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleData);
  // Auto-set column widths for clean readability
  ws["!cols"] = [
    { wch: 8 },
    { wch: 10 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
    { wch: 34 },
    { wch: 32 },
    { wch: 10 },
    { wch: 8 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Timetable");

  const fileName = `${sectionId}_${semester}_Timetable_Template.xlsx`;
  XLSX.writeFile(wb, fileName);
}

// Parses an uploaded Excel or CSV timetable file
export function parseTimetableFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(ws, { defval: "" });

        if (!rawRows || rawRows.length === 0) {
          throw new Error("The uploaded file contains no data rows.");
        }

        const schedule = {
          MON: [],
          TUE: [],
          WED: [],
          THU: [],
          FRI: [],
          SAT: [],
        };

        const subjectSet = new Map();
        const errors = [];

        rawRows.forEach((row, index) => {
          // Flexible key lookup matching common column header spellings
          const findVal = (keys) => {
            for (const k of Object.keys(row)) {
              const cleaned = k.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
              for (const target of keys) {
                if (cleaned.includes(target)) return String(row[k]).trim();
              }
            }
            return "";
          };

          const dayRaw = findVal(["day", "weekday"]);
          const day = normalizeDay(dayRaw);

          if (!day) {
            // Ignore empty rows
            if (Object.values(row).some((v) => String(v).trim())) {
              errors.push(`Row ${index + 2}: unrecognized or missing Day "${dayRaw}"`);
            }
            return;
          }

          const period = findVal(["period", "slot", "hour", "session"]) || String(schedule[day].length + 1);
          const time = findVal(["time", "timing", "hours"]) || "";
          const subject = findVal(["subjectshort", "subject", "sub", "course"]);
          const subjectFull = findVal(["subjectfull", "fullname", "subjectname", "title"]) || subject;
          const subjectCode = findVal(["subjectcode", "code", "subcode"]) || "";
          const faculty = findVal(["faculty", "staff", "teacher", "incharge", "prof"]) || "Faculty In-Charge";
          const typeRaw = findVal(["type", "category", "lab"]).toLowerCase();
          const hoursRaw = findVal(["hours", "credits", "count"]);

          if (!subject) {
            errors.push(`Row ${index + 2} (${day}): Missing Subject Name`);
            return;
          }

          // Determine whether it's a lab or theory lecture
          const isLab =
            typeRaw.includes("lab") ||
            typeRaw.includes("practical") ||
            subject.toLowerCase().includes("lab") ||
            subjectFull.toLowerCase().includes("lab") ||
            period.includes("-");

          const hours = hoursRaw ? parseInt(hoursRaw, 10) : isLab ? 3 : 1;

          // Unique slot identifier for taking attendance
          const slotId = `${day}_P${period}_${subject.replace(/[^a-zA-Z0-9]/g, "")}`;

          const slotObj = {
            id: slotId,
            day,
            period,
            periodLabel: isLab ? `Lab (Periods ${period})` : `Period ${period}`,
            time,
            subjectCode,
            subject,
            subjectFull,
            faculty,
            type: isLab ? "lab" : "theory",
            hours: isNaN(hours) ? (isLab ? 3 : 1) : hours,
          };

          schedule[day].push(slotObj);

          // Register in subjects list
          if (!subjectSet.has(subject)) {
            subjectSet.set(subject, {
              subject,
              subjectFull,
              subjectCode,
              faculty,
              type: isLab ? "lab" : "theory",
            });
          }
        });

        const totalSlots = Object.values(schedule).reduce((acc, list) => acc + list.length, 0);

        if (totalSlots === 0) {
          throw new Error("Could not find valid class schedule rows in the uploaded file.");
        }

        resolve({
          schedule,
          subjects: Array.from(subjectSet.values()),
          totalSlots,
          errors,
        });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = (err) => reject(err);
    reader.readAsBinaryString(file);
  });
}

// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import { SessionProvider } from "./context/SessionContext";
import ProtectedRoute from "./components/ProtectedRoute";
import InstallAppBanner from "./components/InstallAppBanner";
import Login from "./pages/Login";
import SectionAttendance from "./pages/SectionAttendance";
import FacultyView from "./pages/FacultyView";
import Analytics from "./pages/Analytics";
import CalendarView from "./pages/CalendarView";

function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <BrowserRouter>
          <InstallAppBanner />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/faculty" element={<FacultyView />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <SectionAttendance />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <Analytics />
                </ProtectedRoute>
              }
            />
            <Route
              path="/calendar"
              element={
                <ProtectedRoute>
                  <CalendarView />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </SessionProvider>
    </ThemeProvider>
  );
}

export default App;

// src/pages/Dashboard.jsx
import { useAuth } from "../context/AuthContext";

export default function Dashboard() {
  const { user, logout } = useAuth();

  return (
    <div style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>Dashboard</h1>
      <p>Logged in as: {user?.email}</p>
      <button onClick={logout} style={{ padding: "0.5rem 1rem", cursor: "pointer" }}>
        Log out
      </button>
      <p style={{ marginTop: "2rem", color: "#666" }}>
        We'll build the real section/subject picker here in Step 3.
      </p>
    </div>
  );
}

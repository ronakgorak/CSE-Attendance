// src/components/ProtectedRoute.jsx
import { Navigate } from "react-router-dom";
import { useSession } from "../context/SessionContext";

export default function ProtectedRoute({ children }) {
  const { sectionId, loading } = useSession();

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}>
        Loading...
      </div>
    );
  }

  if (!sectionId) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

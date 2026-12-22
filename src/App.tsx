import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Dashboard from "./pages/DashBoard";
import Chat from "./pages/Chat";
import Agents from "./pages/Agents";
import Tools from "./pages/Tools";
import Voice from "./pages/Voice";
import CodeAssistant from "./pages/CodeAssistant";
import ComingSoon from "./pages/ComingSoon";
import Games from "./pages/Games";
import Help from "./pages/Help";
import Subscription from "./pages/Subscription";
import Notes from "./pages/Notes";
import Welcome from "./pages/Welcome";
import Login from "./pages/login";
import Register from "./pages/Register";

import ProtectedRoute from "./components/ProtectedRoute";
import PublicRoute from "./components/PublicRoute";

import { AuthProvider } from "./context/AuthContext";

import "./App.css";
import "./FeaturePolish.css";
import "./UtilityPolish.css";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public pages */}
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>

          {/* Protected pages */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/agents" element={<Agents />} />
            <Route path="/tools" element={<Tools />} />
            <Route path="/voice" element={<Voice />} />
            <Route path="/code" element={<CodeAssistant />} />
            <Route path="/image" element={<ComingSoon />} />
            <Route path="/video" element={<ComingSoon />} />
            <Route path="/games" element={<Games />} />
            <Route path="/help" element={<Help />} />
            <Route path="/subscription" element={<Subscription />} />
            <Route path="/notes" element={<Notes />} />
          </Route>

          {/* Unknown routes */}
          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;

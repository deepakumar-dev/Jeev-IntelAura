import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Search,
  Bell,
  Menu,
  LogOut,
  ChevronDown,
  UserRound,
  Sparkles,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

export default function Topbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const initials = user?.name
    ? user.name
        .trim()
        .split(/\s+/)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "U";

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  function submitSearch() {
    const query = searchValue.trim();
    if (query) navigate(`/chat?query=${encodeURIComponent(query)}`);
  }

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      setLoggingOut(false);
      setProfileOpen(false);
    }
  }

  return (
    <header className="topbar">

      {/* Mobile Menu */}
      <button
        className="mobile-menu"
        type="button"
        aria-label="Open navigation menu"
        onClick={() => window.dispatchEvent(new CustomEvent("inteloura:toggle-sidebar"))}
      >
        <Menu size={23} />
      </button>

      {/* Search */}
      <div className="search-box">
        <Search size={21} />

        <input
          ref={searchRef}
          type="text"
          placeholder="Search or ask anything..."
          value={searchValue}
          onChange={(event) => setSearchValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submitSearch();
          }}
        />

        <kbd>Ctrl + K</kbd>
      </div>

      {/* Top Actions */}
      <div className="top-actions">

        {location.pathname === "/" && (
          <button className="topbar-new-project" type="button" onClick={() => navigate("/code")}>
            <Sparkles size={15} /> New Project
          </button>
        )}

        {/* Notifications */}
        <div className="notification-container">
          <button
            className="notification"
            type="button"
            title="Notifications"
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen((open) => !open)}
          >
            <Bell size={23} />
            <span></span>
          </button>
          {notificationsOpen && (
            <div className="notification-dropdown" role="status">
              <strong>You're all caught up</strong>
              <span>No new notifications.</span>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="profile-container">

          <button
            className="profile-trigger"
            type="button"
            onClick={() => setProfileOpen(!profileOpen)}
            aria-expanded={profileOpen}
            aria-label="Open user profile"
          >
            <div className="profile">
              {initials}
            </div>

            <ChevronDown
              size={16}
              className={`profile-chevron ${
                profileOpen ? "rotated" : ""
              }`}
            />
          </button>

          {/* Profile Dropdown */}
          {profileOpen && (
            <div className="profile-dropdown">

              <div className="profile-dropdown-user">

                <div className="profile-dropdown-avatar">
                  {initials}
                </div>

                <div className="profile-dropdown-details">
                  <strong>{user?.name || "User"}</strong>

                  <span>{user?.email || "Account"}</span>
                </div>

              </div>

              <div className="profile-dropdown-divider"></div>

              <button
                type="button"
                className="profile-menu-item"
                onClick={() => {
                  setProfileOpen(false);
                  navigate("/subscription");
                }}
              >
                <UserRound size={17} />
                <span>My Account</span>
              </button>

              <button
                type="button"
                className="profile-menu-item logout-item"
                onClick={handleLogout}
                disabled={loggingOut}
              >
                <LogOut size={17} />

                <span>
                  {loggingOut ? "Signing out..." : "Logout"}
                </span>
              </button>

            </div>
          )}

        </div>

      </div>

    </header>
  );
}

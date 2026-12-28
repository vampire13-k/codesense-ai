import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../store/authSlice";

export const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);

  const handleLogout = () => {
    dispatch(logout());
    localStorage.removeItem("refreshToken");
    navigate("/login");
  };

  const navItems = [
    { label: "Dashboard", path: "/dashboard" },
    { label: "Growth", path: "/stats" },
    { label: "Organization", path: "/organization" },
    { label: "Live Room", path: `/room/${user?.id || user?._id || "general"}` },
    { label: "Billing", path: "/billing" },
  ];

  return (
    <nav className="relative z-20 border-b border-white/10 bg-slate-900/60 backdrop-blur-xl px-6 py-3.5 flex items-center justify-between shadow-2xl">
      <div className="flex items-center gap-8">
        <div
          onClick={() => navigate("/dashboard")}
          className="flex items-center gap-3 cursor-pointer group"
        >
          <div className="w-9 h-9 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-violet-500/20 border border-white/10 transition-transform group-hover:scale-105">
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
              />
            </svg>
          </div>
          <span className="text-white font-bold tracking-tight text-lg drop-shadow-sm">
            CodeSense <span className="text-violet-400">AI</span>
          </span>
        </div>

        <div className="hidden md:flex items-center gap-1 bg-slate-800/40 border border-white/5 p-1 rounded-xl">
          {navItems.map((item) => {
            const isActive = location.pathname.startsWith(item.path.split("/")[1] ? `/${item.path.split("/")[1]}` : item.path);
            return (
              <button
                key={item.label}
                onClick={() => navigate(item.path)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-violet-600 text-white shadow-md shadow-violet-600/30"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3 bg-slate-800/60 rounded-full pl-2 pr-4 py-1 border border-white/10">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt=""
              className="w-7 h-7 rounded-full border border-white/20"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 border border-white/20 flex items-center justify-center">
              <span className="text-xs text-white font-bold uppercase">
                {user?.name?.charAt(0) || user?.email?.charAt(0) || "U"}
              </span>
            </div>
          )}
          <div className="flex flex-col">
            <span className="text-slate-200 text-xs font-semibold leading-tight">
              {user?.name || user?.email}
            </span>
            <span className="text-[10px] text-violet-400 font-medium uppercase tracking-wider">
              {user?.plan || "free"} Plan
            </span>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="text-slate-400 hover:text-white text-xs font-semibold px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 transition-all"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
};

export default Navbar;

import { useState, useEffect, useCallback } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export const Organization = () => {
  const [orgs, setOrgs] = useState([]);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [orgStats, setOrgStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Form states
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState(null);
  const [creating, setCreating] = useState(false);
  const [inviting, setInviting] = useState(false);

  const selectOrg = useCallback(async (org) => {
    setSelectedOrg(org);
    try {
      const { data } = await api.get(`/org/${org._id}/stats`);
      setOrgStats(data.memberStats || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load organization stats");
    }
  }, []);

  const fetchOrgs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get("/org/my-orgs");
      setOrgs(data.orgs || []);
      if (data.orgs?.length > 0) {
        selectOrg(data.orgs[0]);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load organizations");
    } finally {
      setLoading(false);
    }
  }, [selectOrg]);

  useEffect(() => {
    let active = true;
    api
      .get("/org/my-orgs")
      .then(({ data }) => {
        if (!active) return;
        const list = data.orgs || [];
        setOrgs(list);
        if (list.length > 0) {
          setSelectedOrg(list[0]);
          return api.get(`/org/${list[0]._id}/stats`).then((res) => {
            if (active) setOrgStats(res.data.memberStats || []);
          });
        }
        return null;
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || "Failed to load organizations");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      setError(null);
      await api.post("/org/create", { name, slug });
      setName("");
      setSlug("");
      await fetchOrgs();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create organization");
    } finally {
      setCreating(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!selectedOrg) return;
    try {
      setInviting(true);
      setInviteSuccess(null);
      setError(null);
      await api.post(`/${selectedOrg._id}/invite`, { email: inviteEmail });
      setInviteSuccess(`Invite link sent to ${inviteEmail}!`);
      setInviteEmail("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send invitation");
    } finally {
      setInviting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans">
      <Navbar />

      <div className="max-w-6xl mx-auto w-full px-6 py-8 flex-1 space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Organization Hub</h1>
          <p className="text-slate-400 text-sm mt-1">Manage team members, roles, and developer code quality scores</p>
        </div>

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs px-4 py-3 rounded-xl">
            {error}
          </div>
        )}

        {inviteSuccess && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs px-4 py-3 rounded-xl">
            {inviteSuccess}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: My Organizations & Create */}
          <div className="space-y-6">
            {/* Create Org Card */}
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
              <h2 className="text-white font-semibold text-base mb-3">Create Organization</h2>
              <form onSubmit={handleCreateOrg} className="space-y-3">
                <div>
                  <label className="block text-slate-400 text-xs mb-1">Organization Name</label>
                  <input
                    type="text"
                    placeholder="Acme Corp"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "-"));
                    }}
                    required
                    className="w-full bg-slate-800 border border-white/10 text-white text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 text-xs mb-1">URL Slug</label>
                  <input
                    type="text"
                    placeholder="acme-corp"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    required
                    className="w-full bg-slate-800 border border-white/10 text-slate-300 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-violet-500 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold py-2.5 rounded-xl transition-all disabled:opacity-50"
                >
                  {creating ? "Creating..." : "+ Create Organization"}
                </button>
              </form>
            </div>

            {/* Organizations List */}
            <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
              <h2 className="text-white font-semibold text-base mb-3">Your Organizations ({orgs.length})</h2>
              {loading ? (
                <p className="text-slate-400 text-xs">Loading orgs...</p>
              ) : orgs.length === 0 ? (
                <p className="text-slate-500 text-xs">No organizations created yet.</p>
              ) : (
                <div className="space-y-2">
                  {orgs.map((org) => {
                    const isSelected = selectedOrg?._id === org._id;
                    return (
                      <div
                        key={org._id}
                        onClick={() => selectOrg(org)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                          isSelected
                            ? "bg-violet-600/20 border-violet-500 text-white"
                            : "bg-slate-800/40 border-white/5 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-xs">{org.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{org.slug}</p>
                        </div>
                        <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded-full font-mono">
                          {org.members?.length || 0} members
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Selected Org Details & Team Stats */}
          <div className="lg:col-span-2 space-y-6">
            {selectedOrg ? (
              <>
                {/* Org Summary & Invite Box */}
                <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-md space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xl font-bold text-white">{selectedOrg.name}</h2>
                      <p className="text-xs text-slate-400">Slug: {selectedOrg.slug}</p>
                    </div>
                    <span className="text-xs px-3 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 uppercase font-semibold">
                      {selectedOrg.plan || "Free"} Plan
                    </span>
                  </div>

                  {/* Invite Form */}
                  <form onSubmit={handleInvite} className="flex gap-2 pt-2 border-t border-white/5">
                    <input
                      type="email"
                      placeholder="developer@company.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      required
                      className="flex-1 bg-slate-800 border border-white/10 text-white text-xs rounded-xl px-4 py-2.5 focus:outline-none focus:border-violet-500"
                    />
                    <button
                      type="submit"
                      disabled={inviting}
                      className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all disabled:opacity-50"
                    >
                      {inviting ? "Sending..." : "Invite Member"}
                    </button>
                  </form>
                </div>

                {/* Team Developer Health Cards */}
                <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
                  <h3 className="text-white font-semibold text-base mb-4">Team Performance Analytics</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {orgStats.map((stat, i) => (
                      <div
                        key={i}
                        className="bg-slate-800/60 border border-white/5 rounded-xl p-4 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-violet-600/30 border border-violet-500/30 flex items-center justify-center font-bold text-violet-300 text-sm">
                            {stat.user?.name?.charAt(0) || stat.user?.email?.charAt(0) || "U"}
                          </div>
                          <div>
                            <p className="text-white font-semibold text-xs">
                              {stat.user?.name || stat.user?.email || "Team Developer"}
                            </p>
                            <p className="text-[10px] text-slate-400 capitalize">{stat.role}</p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="text-lg font-bold text-emerald-400">{stat.avgScore}</p>
                          <p className="text-[10px] text-slate-400">{stat.totalReviews} reviews</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-slate-900/40 border border-white/5 border-dashed rounded-2xl p-12 text-center text-slate-500 text-sm">
                Select or create an organization to view team details.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Organization;

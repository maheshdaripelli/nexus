import { type FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Users,
  UserRound,
  Plus,
  Copy,
  Search,
  ShieldCheck,
  Pencil,
  Power,
  Eye,
  X,
  RefreshCw,
} from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import { apiRequest } from "../lib/api";

type Overview = {
  organization_count: number;
  active_organization_count: number;
  suspended_organization_count: number;
  user_count: number;
  membership_count: number;
  platform_admin_count: number;
};
type Organization = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  is_active: boolean;
  member_count: number;
  owner_name: string | null;
  owner_email: string | null;
};
type Created = {
  id: string;
  name: string;
  owner_email: string;
  invitation_token: string;
  email_sent: boolean;
};
type OrganizationDetail = Organization & {
  members: {
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    role: string;
    custom_role_id: string | null;
  }[];
  invitations: {
    id: string;
    email: string;
    role: string;
    status: string;
    expires_at: string;
    created_at: string;
  }[];
};
type PlatformAdmin = {
  user_id: string;
  email: string;
  full_name: string;
  access_level: string;
  created_at: string;
};
type StatusFilter = "all" | "active" | "suspended";
const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

export default function PlatformAdminPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const overview = useQuery({
    queryKey: ["platform-overview"],
    queryFn: () => apiRequest<Overview>("/api/platform/overview"),
  });
  const organizations = useQuery({
    queryKey: ["platform-organizations", search, status],
    queryFn: () =>
      apiRequest<Organization[]>(
        `/api/platform/organizations?search=${encodeURIComponent(search)}&status=${status}`,
      ),
  });
  const detail = useQuery({
    queryKey: ["platform-organization", selectedId],
    enabled: !!selectedId,
    queryFn: () =>
      apiRequest<OrganizationDetail>(
        `/api/platform/organizations/${selectedId}`,
      ),
  });
  const admins = useQuery({
    queryKey: ["platform-admins"],
    queryFn: () => apiRequest<PlatformAdmin[]>("/api/platform/admins"),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["platform-overview"] });
    qc.invalidateQueries({ queryKey: ["platform-organizations"] });
    qc.invalidateQueries({ queryKey: ["platform-organization"] });
    qc.invalidateQueries({ queryKey: ["platform-admins"] });
  };
  const create = useMutation({
    mutationFn: () =>
      apiRequest<Created>("/api/platform/organizations", {
        method: "POST",
        body: JSON.stringify({ name, owner_email: ownerEmail }),
      }),
    onSuccess: (r) => {
      setCreated(r);
      setErrorMessage("");
      setName("");
      setOwnerEmail("");
      setNotice("Organization created and Owner invitation generated.");
      refresh();
    },
    onError: (e) =>
      setErrorMessage(
        e instanceof Error ? e.message : "Could not provision organization",
      ),
  });
  const update = useMutation({
    mutationFn: () =>
      apiRequest(`/api/platform/organizations/${selectedId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: editName }),
      }),
    onSuccess: () => {
      setNotice("Organization details updated.");
      setErrorMessage("");
      refresh();
    },
    onError: (e) =>
      setErrorMessage(
        e instanceof Error ? e.message : "Could not update organization",
      ),
  });
  const toggle = useMutation({
    mutationFn: (org: Organization) =>
      apiRequest(`/api/platform/organizations/${org.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !org.is_active }),
      }),
    onSuccess: () => {
      setNotice("Organization status updated.");
      setErrorMessage("");
      refresh();
    },
    onError: (e) =>
      setErrorMessage(
        e instanceof Error ? e.message : "Could not change organization status",
      ),
  });
  const addAdmin = useMutation({
    mutationFn: () =>
      apiRequest("/api/platform/admins", {
        method: "POST",
        body: JSON.stringify({ email: adminEmail }),
      }),
    onSuccess: () => {
      setAdminEmail("");
      setNotice("Platform Super Admin access granted.");
      setErrorMessage("");
      refresh();
    },
    onError: (e) =>
      setErrorMessage(
        e instanceof Error ? e.message : "Could not grant platform access",
      ),
  });
  const removeAdmin = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/platform/admins/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setNotice("Platform Super Admin access revoked.");
      setErrorMessage("");
      refresh();
    },
    onError: (e) =>
      setErrorMessage(
        e instanceof Error ? e.message : "Could not revoke platform access",
      ),
  });
  const inviteUrl = created
    ? `${window.location.origin}/accept-invitation?organization_id=${created.id}&token=${encodeURIComponent(created.invitation_token)}`
    : "";
  const visibleOrganizations = organizations.data ?? [];
  function submitCreate(e: FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setNotice("");
    create.mutate();
  }
  function submitEdit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    update.mutate();
  }
  function submitAdmin(e: FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    addAdmin.mutate();
  }
  function selectOrg(org: Organization) {
    setSelectedId(org.id);
    setEditName(org.name);
    setErrorMessage("");
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-7">
      <SectionHeading
        title="Platform administration"
        description="Manage organizations, platform access and global workspace operations."
        action={
          <button
            onClick={() => refresh()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={14} />
            Refresh data
          </button>
        }
      />
      {(errorMessage ||
        overview.error ||
        organizations.error ||
        admins.error) && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {errorMessage ||
            "Some platform data could not be loaded. Check your session and API response."}
        </p>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice("")}>
            <X size={16} />
          </button>
        </div>
      )}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Organizations",
            value: overview.data?.organization_count,
            icon: Building2,
            sub: `${overview.data?.active_organization_count ?? 0} active`,
          },
          {
            label: "Global users",
            value: overview.data?.user_count,
            icon: Users,
            sub: "Across all workspaces",
          },
          {
            label: "Memberships",
            value: overview.data?.membership_count,
            icon: UserRound,
            sub: "Organization memberships",
          },
          {
            label: "Platform admins",
            value: overview.data?.platform_admin_count,
            icon: ShieldCheck,
            sub: `${overview.data?.suspended_organization_count ?? 0} suspended workspaces`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <item.icon size={18} className="text-indigo-600" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
              {item.value ?? "—"}
            </p>
            <p className="mt-1 text-xs text-slate-400">{item.sub}</p>
          </div>
        ))}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
            <Plus size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Provision an organization
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Create a workspace and issue a one-time, seven-day invitation to
              its initial Owner.
            </p>
          </div>
        </div>
        {created && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-emerald-900">
                {created.name} created
              </p>
              <span className="text-xs text-emerald-800">
                {created.email_sent
                  ? "Invitation email sent"
                  : "Email failed — share the link manually"}
              </span>
            </div>
            <p className="mt-1 text-xs text-emerald-800">
              Owner: {created.owner_email}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                value={inviteUrl}
                className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-600"
              />
              <button
                onClick={() => {
                  void navigator.clipboard.writeText(inviteUrl);
                  setNotice("Invitation link copied.");
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800"
              >
                <Copy size={14} />
                Copy invitation
              </button>
            </div>
          </div>
        )}
        <form
          onSubmit={submitCreate}
          className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto]"
        >
          <input
            required
            minLength={2}
            maxLength={160}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Organization name"
            className="min-w-0 rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
          />
          <input
            required
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            placeholder="Initial Owner email"
            className="min-w-0 rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
          />
          <button
            disabled={create.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {create.isPending ? (
              "Creating…"
            ) : (
              <>
                <Plus size={14} />
                Create workspace
              </>
            )}
          </button>
        </form>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Organization management
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Inspect, update and suspend or reactivate workspaces. Suspended
              workspaces cannot be accessed by their members.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search organizations"
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-400 sm:w-56"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Organization</th>
                <th className="px-5 py-3">Owner</th>
                <th className="px-5 py-3">Members</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleOrganizations.map((org) => (
                <tr key={org.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <p className="text-sm font-semibold text-slate-800">
                      {org.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {org.slug}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-xs text-slate-700">
                      {org.owner_name ?? "Invitation pending"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {org.owner_email ?? "—"}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-xs tabular-nums text-slate-700">
                    {org.member_count}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${org.is_active ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                    >
                      {org.is_active ? "Active" : "Suspended"}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500">
                    {date(org.created_at)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      <button
                        title="View details"
                        onClick={() => selectOrg(org)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        title="Edit organization"
                        onClick={() => {
                          selectOrg(org);
                          setEditName(org.name);
                        }}
                        className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        title={
                          org.is_active
                            ? "Suspend organization"
                            : "Reactivate organization"
                        }
                        disabled={toggle.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `${org.is_active ? "Suspend" : "Reactivate"} ${org.name}?`,
                            )
                          )
                            toggle.mutate(org);
                        }}
                        className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                      >
                        <Power size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {organizations.isLoading && (
            <p className="p-8 text-center text-sm text-slate-500">
              Loading organizations…
            </p>
          )}
          {!organizations.isLoading && !visibleOrganizations.length && (
            <p className="p-8 text-center text-sm text-slate-500">
              No organizations match this filter.
            </p>
          )}
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-violet-50 p-2 text-violet-700">
            <ShieldCheck size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Platform Super Admins
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Grant or revoke global platform administration access for existing
              Nexus accounts.
            </p>
          </div>
        </div>
        <form
          onSubmit={submitAdmin}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            required
            type="email"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="Existing user email address"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
          />
          <button
            disabled={addAdmin.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700 disabled:opacity-60"
          >
            <Plus size={14} />
            Grant Super Admin access
          </button>
        </form>
        <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100">
          {(admins.data ?? []).map((admin) => (
            <div
              key={admin.user_id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
            >
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  {admin.full_name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{admin.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-slate-400">
                  Since {date(admin.created_at)}
                </span>
                <button
                  disabled={
                    removeAdmin.isPending || (admins.data?.length ?? 0) <= 1
                  }
                  onClick={() => {
                    if (
                      window.confirm(
                        `Revoke Platform Super Admin access for ${admin.email}?`,
                      )
                    )
                      removeAdmin.mutate(admin.user_id);
                  }}
                  className="rounded-lg border border-red-100 px-2.5 py-1.5 text-[10px] font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Revoke
                </button>
              </div>
            </div>
          ))}
          {admins.isLoading && (
            <p className="p-4 text-xs text-slate-500">
              Loading platform admins…
            </p>
          )}
        </div>
      </section>
      {selectedId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedId(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Organization details
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Platform-level workspace management
                </p>
              </div>
              <button
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={17} />
              </button>
            </div>
            {detail.isLoading ? (
              <p className="p-6 text-sm text-slate-500">Loading details…</p>
            ) : (
              detail.data && (
                <div className="space-y-5 p-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Organization
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {detail.data.name}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Status
                      </p>
                      <p className="mt-1 text-sm">
                        {detail.data.is_active ? "Active" : "Suspended"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Slug
                      </p>
                      <p className="mt-1 text-xs">{detail.data.slug}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Created
                      </p>
                      <p className="mt-1 text-xs">
                        {date(detail.data.created_at)}
                      </p>
                    </div>
                  </div>
                  <form
                    onSubmit={submitEdit}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <h3 className="text-xs font-semibold">
                      Update organization
                    </h3>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        required
                        minLength={2}
                        maxLength={160}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                      <button
                        disabled={update.isPending || !editName.trim()}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {update.isPending ? "Saving…" : "Save changes"}
                      </button>
                    </div>
                  </form>
                  <div>
                    <h3 className="text-xs font-semibold">
                      Members ({detail.data.members.length})
                    </h3>
                    <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-100">
                      {detail.data.members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 last:border-0"
                        >
                          <div>
                            <p className="text-xs font-medium">{m.full_name}</p>
                            <p className="text-[11px] text-slate-500">
                              {m.email}
                            </p>
                          </div>
                          <span className="rounded bg-slate-100 px-2 py-1 text-[10px] capitalize text-slate-600">
                            {m.role}
                          </span>
                        </div>
                      ))}
                      {!detail.data.members.length && (
                        <p className="p-3 text-xs text-slate-500">
                          No accepted members yet.
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold">
                      Recent invitations ({detail.data.invitations.length})
                    </h3>
                    <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-100">
                      {detail.data.invitations.map((i) => (
                        <div
                          key={i.id}
                          className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 last:border-0"
                        >
                          <div>
                            <p className="text-xs">{i.email}</p>
                            <p className="text-[10px] text-slate-400">
                              {i.role} · Expires {date(i.expires_at)}
                            </p>
                          </div>
                          <span className="text-[10px] capitalize text-slate-500">
                            {i.status}
                          </span>
                        </div>
                      ))}
                      {!detail.data.invitations.length && (
                        <p className="p-3 text-xs text-slate-500">
                          No invitations found.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import { useBusiness } from '../../contexts/BusinessContext';
import { useAuth } from '../../contexts/AuthContext';
import { teamService } from '../../services/teamService';
import { AppLayout } from '../../components/layout/AppLayout';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { formatDate } from '../../utils/formatDate';
import {
  Users,
  UserPlus,
  Mail,
  Crown,
  Shield,
  Briefcase,
  User,
  Trash2,
  ChevronDown,
  Copy,
  Check,
  Clock,
  X,
  RefreshCw,
  LogOut as LeaveIcon,
} from 'lucide-react';

// ─── Role Configuration ───────────────────────────────────────────────────────
const ROLE_CONFIG = {
  owner: {
    label: 'Pemilik',
    icon: Crown,
    badgeVariant: 'navy',
    color: 'text-blue-900',
    bg: 'bg-blue-50',
  },
  admin: {
    label: 'Admin',
    icon: Shield,
    badgeVariant: 'primary',
    color: 'text-emerald-900',
    bg: 'bg-emerald-50',
  },
  cashier: {
    label: 'Kasir',
    icon: Briefcase,
    badgeVariant: 'warning',
    color: 'text-amber-900',
    bg: 'bg-amber-50',
  },
  staff: {
    label: 'Staf',
    icon: User,
    badgeVariant: 'neutral',
    color: 'text-slate-700',
    bg: 'bg-slate-50',
  },
};

const INVITABLE_ROLES = [
  { value: 'admin', label: 'Admin' },
  { value: 'cashier', label: 'Kasir' },
  { value: 'staff', label: 'Staf' },
];

// ─── Helper: Avatar initials ──────────────────────────────────────────────────
function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

// ─── Avatar Component ─────────────────────────────────────────────────────────
function Avatar({ name, avatarUrl, size = 'md' }) {
  const [failed, setFailed] = useState(false);
  const initials = getInitials(name) || '?';
  const sizeClass = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={`Foto ${name || 'anggota'}`}
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-white/20 object-cover`}
      />
    );
  }

  const colors = [
    'bg-emerald-100 text-emerald-700',
    'bg-blue-100 text-blue-700',
    'bg-amber-100 text-amber-700',
    'bg-purple-100 text-purple-700',
    'bg-rose-100 text-rose-700',
  ];
  const colorIndex = (name.charCodeAt(0) || 0) % colors.length;
  return (
    <div
      className={`${sizeClass} ${colors[colorIndex]} flex shrink-0 items-center justify-center rounded-full font-semibold`}
    >
      {initials}
    </div>
  );
}

// ─── Invite Link Display ──────────────────────────────────────────────────────
function InviteLinkCard({ token, email, role, onDismiss }) {
  const [copied, setCopied] = useState(false);
  const inviteUrl = `${window.location.origin}/invite/${token}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  const roleLabel = ROLE_CONFIG[role]?.label || role;

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 mt-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-emerald-900">Undangan Berhasil Dibuat</p>
          <p className="text-xs text-emerald-700 mt-0.5">
            Bagikan tautan ini kepada <span className="font-medium">{email}</span> ({roleLabel})
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-emerald-500 hover:text-emerald-700 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2 bg-white rounded-xl border border-emerald-200 px-3 py-2">
        <span className="text-xs text-slate-600 truncate flex-1 font-mono">{inviteUrl}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Tersalin!' : 'Salin'}
        </button>
      </div>
      <p className="text-[11px] text-emerald-600 mt-2">
        ⚠ Tautan berlaku 7 hari. Hanya bisa digunakan oleh akun dengan email yang sesuai.
      </p>
    </div>
  );
}

// ─── Invite Modal ─────────────────────────────────────────────────────────────
function InviteModal({ open, onClose, businessId, onInvited }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('cashier');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const reset = () => {
    setEmail('');
    setRole('cashier');
    setError('');
    setResult(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Email tidak boleh kosong.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Format email tidak valid.');
      return;
    }

    setLoading(true);
    try {
      const data = await teamService.createInvitation({
        businessId,
        email: email.trim().toLowerCase(),
        role,
      });
      const token = data?.token || data;
      if (!token || typeof token !== 'string') {
        throw new Error('Undangan dibuat, tetapi tautan tidak dapat dibuat.');
      }
      setResult({ token, email: email.trim().toLowerCase(), role });
      onInvited();
    } catch (err) {
      setError(err.message || 'Gagal membuat undangan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Undang Anggota Tim">
      {result ? (
        <div className="space-y-4">
          <InviteLinkCard
            token={result.token}
            email={result.email}
            role={result.role}
            onDismiss={() => setResult(null)}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => setResult(null)}>
              Undang Lagi
            </Button>
            <Button size="sm" onClick={handleClose}>
              Selesai
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-slate-500">
            Masukkan email dan pilih peran untuk anggota baru.
          </p>
          {error && <Alert variant="error" message={error} onDismiss={() => setError('')} />}

          <Input
            label="Alamat Email"
            type="email"
            placeholder="email@contoh.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<Mail className="w-4 h-4" />}
            autoFocus
            required
          />

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Peran</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
            >
              {INVITABLE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              {role === 'admin' && 'Admin dapat mengelola transaksi, kategori, dan laporan.'}
              {role === 'cashier' && 'Kasir dapat mencatat transaksi pemasukan dan pengeluaran.'}
              {role === 'staff' && 'Staf memiliki akses baca terhadap data yang diizinkan.'}
            </p>
          </div>

          <div className="flex gap-2 justify-end pt-1">
            <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={loading}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={loading}>
              <UserPlus className="w-4 h-4" />
              Kirim Undangan
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ─── Role Change Dropdown ─────────────────────────────────────────────────────
function RoleSelect({ currentRole, memberId, businessId, currentUserId, memberUserId, onChanged, isOwner }) {
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  if (!isOwner || currentRole === 'owner' || memberUserId === currentUserId) return null;

  const availableRoles = INVITABLE_ROLES;

  const handleChange = async (newRole) => {
    if (newRole === currentRole) {
      setOpen(false);
      return;
    }
    setLoading(true);
    setOpen(false);
    try {
      await teamService.updateMemberRole({ businessId, memberId, newRole });
      onChanged();
    } catch (err) {
      alert('Gagal mengubah role: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        disabled={loading}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 px-2 py-1 rounded-lg transition-colors"
      >
        {loading ? (
          <RefreshCw className="w-3 h-3 animate-spin" />
        ) : (
          <>
            <span>Ubah Role</span>
            <ChevronDown className="w-3 h-3" />
          </>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1 w-36 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30">
            {availableRoles.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => handleChange(r.value)}
                className={`w-full text-left text-xs px-3 py-1.5 hover:bg-slate-50 transition-colors ${
                  r.value === currentRole ? 'font-semibold text-emerald-700' : 'text-slate-700'
                }`}
              >
                {r.value === currentRole && '✓ '}
                {r.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Member Card ──────────────────────────────────────────────────────────────
function MemberCard({ member, currentUserId, businessId, canManage, isOwner, onChanged, onLeft }) {
  const [removing, setRemoving] = useState(false);
  const isSelf = member.user_id === currentUserId;
  const isOwnerMember = member.role === 'owner';

  const cfg = ROLE_CONFIG[member.role] || ROLE_CONFIG.staff;
  const RoleIcon = cfg.icon;

  // Can remove? Owner can remove all non-owner; Admin can remove cashier/staff; never remove self if owner
  const canRemove =
    !isOwnerMember &&
    !isSelf &&
    (isOwner || (!isOwner && canManage && ['cashier', 'staff'].includes(member.role)));

  // Can leave? Non-owner can leave the team
  const canLeave = isSelf && !isOwnerMember;

  const handleRemoveOrLeave = async () => {
    const confirmMsg = isSelf
      ? `Anda yakin ingin keluar dari tim bisnis ini?`
      : `Hapus ${member.full_name} dari tim? Tindakan ini tidak dapat dibatalkan.`;
    if (!window.confirm(confirmMsg)) return;

    setRemoving(true);
    try {
      await teamService.removeMember({ businessId, memberId: member.member_id });
      if (isSelf) {
        await onLeft();
      } else {
        onChanged();
      }
    } catch (err) {
      alert('Gagal: ' + err.message);
      setRemoving(false);
    }
  };

  return (
    <div className="flex items-center gap-3 p-3 sm:p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-colors">
      <Avatar name={member.full_name} avatarUrl={member.avatar_url} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-slate-900 truncate">
            {member.full_name}
          </span>
          {isSelf && (
            <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
              Anda
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 truncate">{member.email}</p>
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          <div className={`flex items-center gap-1 px-2 py-0.5 rounded-lg ${cfg.bg}`}>
            <RoleIcon className={`w-3 h-3 ${cfg.color}`} />
            <span className={`text-[11px] font-semibold ${cfg.color}`}>{cfg.label}</span>
          </div>
          {member.joined_at && (
            <span className="text-[10px] text-slate-400">
              Bergabung {formatDate(member.joined_at, 'dd MMM yyyy')}
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <RoleSelect
          currentRole={member.role}
          memberId={member.member_id}
          businessId={businessId}
          currentUserId={currentUserId}
          memberUserId={member.user_id}
          onChanged={onChanged}
          isOwner={isOwner}
        />

        {(canRemove || canLeave) && (
          <button
            type="button"
            disabled={removing}
            onClick={handleRemoveOrLeave}
            title={isSelf ? 'Keluar dari tim' : 'Hapus anggota'}
            className={`p-1.5 rounded-lg transition-colors ${
              isSelf
                ? 'text-amber-500 hover:text-amber-700 hover:bg-amber-50'
                : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
            }`}
          >
            {removing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : isSelf ? (
              <LeaveIcon className="w-3.5 h-3.5" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Invitation Row ───────────────────────────────────────────────────────────
const STATUS_CONFIG = {
  pending: { label: 'Menunggu', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  accepted: { label: 'Diterima', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  expired: { label: 'Kedaluwarsa', color: 'text-slate-500 bg-slate-50 border-slate-200' },
  revoked: { label: 'Dibatalkan', color: 'text-red-600 bg-red-50 border-red-200' },
};

function InvitationRow({ invitation, businessId, canManage, onRevoked }) {
  const [revoking, setRevoking] = useState(false);
  const [copied, setCopied] = useState(false);

  const sc = STATUS_CONFIG[invitation.status] || STATUS_CONFIG.pending;
  const isPending = invitation.status === 'pending';

  const handleRevoke = async () => {
    if (!window.confirm(`Batalkan undangan untuk ${invitation.email}?`)) return;
    setRevoking(true);
    try {
      await teamService.revokeInvitation({ businessId, invitationId: invitation.id });
      onRevoked();
    } catch (err) {
      alert('Gagal membatalkan undangan: ' + err.message);
      setRevoking(false);
    }
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}/invite/${invitation.token}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const roleLabel = ROLE_CONFIG[invitation.role]?.label || invitation.role;

  return (
    <div className="flex items-center gap-3 py-3 px-3 sm:px-4 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 transition-colors">
      <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center shrink-0">
        <Mail className="w-3.5 h-3.5 text-slate-400" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-slate-800 truncate">{invitation.email}</span>
          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${sc.color}`}>
            {sc.label}
          </span>
        </div>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <span className="text-[11px] text-slate-400">{roleLabel}</span>
          {isPending && invitation.expires_at && (
            <span className="flex items-center gap-1 text-[11px] text-slate-400">
              <Clock className="w-3 h-3" />
              Kedaluwarsa {formatDate(invitation.expires_at, 'dd MMM yyyy')}
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      {isPending && canManage && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopyLink}
            title="Salin tautan undangan"
            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            disabled={revoking}
            onClick={handleRevoke}
            title="Batalkan undangan"
            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
          >
            {revoking ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <X className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export function TeamManagementPage() {
  const { user } = useAuth();
  const { activeBusiness, activeRole, isOwner, isAdmin, refreshBusinesses } = useBusiness();

  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [activeTab, setActiveTab] = useState('members');

  const canManage = isAdmin; // Owner + Admin can manage

  const loadData = useCallback(async () => {
    if (!activeBusiness?.id) return;
    setLoading(true);
    setError('');
    try {
      const [memberData, invData] = await Promise.all([
        teamService.getTeamMembers(activeBusiness.id),
        canManage ? teamService.getInvitations(activeBusiness.id) : Promise.resolve([]),
      ]);
      setMembers(memberData);
      setInvitations(invData);
    } catch (err) {
      setError(err.message || 'Gagal memuat data tim.');
    } finally {
      setLoading(false);
    }
  }, [activeBusiness?.id, canManage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLeft = async () => {
    await refreshBusinesses();
  };

  const pendingInvitations = invitations.filter((i) => i.status === 'pending');
  const otherInvitations = invitations.filter((i) => i.status !== 'pending');

  const roleLabel = ROLE_CONFIG[activeRole]?.label || activeRole;

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl">
        {/* Page Header */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Manajemen Tim</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Kelola anggota dan hak akses bisnis <span className="font-medium text-slate-700">{activeBusiness?.name}</span>
            </p>
          </div>
          {canManage && (
            <Button size="sm" onClick={() => setShowInviteModal(true)}>
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Undang Anggota</span>
              <span className="sm:hidden">Undang</span>
            </Button>
          )}
        </div>

        {/* Your Role Banner */}
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-slate-200 mb-6">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center ${ROLE_CONFIG[activeRole]?.bg || 'bg-slate-100'}`}>
            {React.createElement(ROLE_CONFIG[activeRole]?.icon || User, {
              className: `w-4 h-4 ${ROLE_CONFIG[activeRole]?.color || 'text-slate-600'}`,
            })}
          </div>
          <div>
            <p className="text-xs text-slate-500">Peran Anda di bisnis ini</p>
            <p className="text-sm font-semibold text-slate-900">{roleLabel}</p>
          </div>
          <div className="ml-auto">
            {!canManage && (
              <span className="text-xs text-slate-400">Lihat saja</span>
            )}
          </div>
        </div>

        {error && <Alert variant="error" message={error} onDismiss={() => setError('')} className="mb-4" />}

        {/* Tabs */}
        {canManage && (
          <div className="flex gap-1 p-1 bg-slate-100 rounded-xl mb-5 w-fit">
            {[
              { key: 'members', label: `Anggota (${members.length})` },
              { key: 'invitations', label: `Undangan (${pendingInvitations.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  activeTab === tab.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Members Tab */}
        {(!canManage || activeTab === 'members') && (
          <section>
            {!canManage && (
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-4 h-4 text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-700">
                  Anggota Tim ({members.length})
                </h2>
              </div>
            )}

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-2xl bg-slate-200 animate-pulse" />
                ))}
              </div>
            ) : members.length === 0 ? (
              <div className="text-center py-16">
                <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-500">Belum ada anggota tim.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {members.map((member) => (
                  <MemberCard
                    key={member.member_id}
                    member={member}
                    currentUserId={user?.id}
                    businessId={activeBusiness?.id}
                    canManage={canManage}
                    isOwner={isOwner}
                    onChanged={loadData}
                    onLeft={handleLeft}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Invitations Tab */}
        {canManage && activeTab === 'invitations' && (
          <section className="space-y-5">
            {/* Pending */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 px-1">
                Menunggu Respons ({pendingInvitations.length})
              </h3>
              {loading ? (
                <div className="space-y-2">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-14 rounded-xl bg-slate-200 animate-pulse" />
                  ))}
                </div>
              ) : pendingInvitations.length === 0 ? (
                <div className="text-center py-8 rounded-xl border border-dashed border-slate-200">
                  <Mail className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs text-slate-400">Tidak ada undangan yang menunggu.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {pendingInvitations.map((inv) => (
                    <InvitationRow
                      key={inv.id}
                      invitation={inv}
                      businessId={activeBusiness?.id}
                      canManage={canManage}
                      onRevoked={loadData}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* History */}
            {otherInvitations.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 px-1">
                  Riwayat Undangan
                </h3>
                <div className="space-y-2">
                  {otherInvitations.map((inv) => (
                    <InvitationRow
                      key={inv.id}
                      invitation={inv}
                      businessId={activeBusiness?.id}
                      canManage={false}
                      onRevoked={loadData}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      {/* Invite Modal */}
      <InviteModal
        open={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        businessId={activeBusiness?.id}
        onInvited={loadData}
      />
      </div>
    </AppLayout>
  );
}

export default TeamManagementPage;

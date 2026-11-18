import { supabase, isSupabaseConfigured } from '../lib/supabase';

/**
 * Service Layer untuk Pengelolaan Tim, Role & Undangan
 */
export const teamService = {
  /**
   * Mengambil daftar seluruh anggota tim pada bisnis aktif
   * @param {string} businessId
   */
  async getTeamMembers(businessId) {
    if (!isSupabaseConfigured || !businessId) return [];

    // 1. Coba panggil Stored Procedure
    try {
      const { data, error } = await supabase.rpc('get_business_team_members', {
        p_business_id: businessId,
      });

      if (!error && Array.isArray(data)) {
        return data;
      }
      console.warn('RPC get_business_team_members fallback to direct query:', error?.message);
    } catch (e) {
      console.warn('RPC invocation failed:', e.message);
    }

    // 2. Fallback Kueri Langsung
    const { data, error } = await supabase
      .from('business_members')
      .select(`
        id,
        user_id,
        role,
        joined_at,
        profiles (
          full_name,
          email,
          avatar_url,
          phone_number
        )
      `)
      .eq('business_id', businessId)
      .order('joined_at', { ascending: true });

    if (error) {
      console.error('Error fetching team members:', error);
      throw error;
    }

    return (data || []).map((item) => ({
      member_id: item.id,
      user_id: item.user_id,
      role: item.role,
      joined_at: item.joined_at,
      full_name: item.profiles?.full_name || 'Anggota Tim',
      email: item.profiles?.email || '-',
      avatar_url: item.profiles?.avatar_url || '',
      phone_number: item.profiles?.phone_number || '',
    }));
  },

  /**
   * Mengambil riwayat undangan pada bisnis aktif
   * @param {string} businessId
   */
  async getInvitations(businessId) {
    if (!isSupabaseConfigured || !businessId) return [];

    const { data, error } = await supabase
      .from('invitations')
      .select(`
        id,
        business_id,
        email,
        role,
        token,
        status,
        expires_at,
        created_at,
        invited_by,
        profiles:invited_by (
          full_name
        )
      `)
      .eq('business_id', businessId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching invitations:', error);
      throw error;
    }

    return (data || []).map((item) => {
      // Periksa apakah sudah kedaluwarsa secara dinamis
      let computedStatus = item.status;
      if (item.status === 'pending' && new Date(item.expires_at) < new Date()) {
        computedStatus = 'expired';
      }
      return {
        ...item,
        status: computedStatus,
        inviter_name: item.profiles?.full_name || 'Admin',
      };
    });
  },

  /**
   * Membuat undangan anggota tim baru
   * @param {Object} params
   * @param {string} params.businessId
   * @param {string} params.email
   * @param {string} params.role
   */
  async createInvitation({ businessId, email, role }) {
    if (!isSupabaseConfigured) throw new Error('Supabase belum terkonfigurasi.');

    const { data, error } = await supabase.rpc('create_team_invitation', {
      p_business_id: businessId,
      p_email: email,
      p_role: role,
    });

    if (error) {
      throw new Error(error.message || 'Gagal mengirimkan undangan.');
    }

    return data;
  },

  /**
   * Mengambil ringkasan undangan untuk calon anggota (tanpa mengubah status)
   * @param {string} token
   */
  async getInvitationPreview(token) {
    if (!isSupabaseConfigured) throw new Error('Supabase belum terkonfigurasi.');

    const { data, error } = await supabase.rpc('get_invitation_preview', {
      p_token: token,
    });

    if (error) {
      throw new Error(error.message || 'Gagal memuat detail undangan.');
    }
    if (!data) {
      throw new Error('Undangan tidak ditemukan atau tautan tidak valid.');
    }

    return data;
  },

  /**
   * Menerima undangan bergabung ke bisnis berdasarkan token
   * @param {string} token
   */
  async acceptInvitation(token) {
    if (!isSupabaseConfigured) throw new Error('Supabase belum terkonfigurasi.');

    const { data, error } = await supabase.rpc('accept_team_invitation', {
      p_token: token,
    });

    if (error) {
      throw new Error(error.message || 'Gagal menerima undangan tim.');
    }

    return data;
  },

  /**
   * Memperbarui role anggota tim
   * @param {Object} params
   * @param {string} params.businessId
   * @param {string} params.memberId
   * @param {string} params.newRole
   */
  async updateMemberRole({ businessId, memberId, newRole }) {
    if (!isSupabaseConfigured) throw new Error('Supabase belum terkonfigurasi.');

    // 1. Coba panggil RPC atomik
    try {
      const { data, error } = await supabase.rpc('update_team_member_role', {
        p_business_id: businessId,
        p_member_id: memberId,
        p_new_role: newRole,
      });

      if (!error) return data;
      console.warn('RPC update_team_member_role error:', error.message);
      throw error;
    } catch (e) {
      // Jika RPC gagal, lemparkan error pesan database asli
      throw new Error(e.message || 'Gagal mengubah role anggota tim.');
    }
  },

  /**
   * Menghapus anggota tim atau keluar dari bisnis
   * @param {Object} params
   * @param {string} params.businessId
   * @param {string} params.memberId
   */
  async removeMember({ businessId, memberId }) {
    if (!isSupabaseConfigured) throw new Error('Supabase belum terkonfigurasi.');

    const { data, error } = await supabase.rpc('remove_team_member', {
      p_business_id: businessId,
      p_member_id: memberId,
    });

    if (error) {
      throw new Error(error.message || 'Gagal menghapus anggota tim.');
    }

    return data || { success: true };
  },

  /**
   * Membatalkan undangan yang masih pending
   * @param {Object} params
   * @param {string} params.businessId
   * @param {string} params.invitationId
   */
  async revokeInvitation({ businessId, invitationId }) {
    if (!isSupabaseConfigured) throw new Error('Supabase belum terkonfigurasi.');

    const { data, error } = await supabase.rpc('revoke_team_invitation', {
      p_business_id: businessId,
      p_invitation_id: invitationId,
    });

    if (error) {
      throw new Error(error.message || 'Gagal membatalkan undangan.');
    }

    return data;
  },
};

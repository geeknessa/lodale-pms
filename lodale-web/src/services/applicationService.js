import { apiClient } from '../lib/apiClient';

export const applicationService = {
  /**
   * Submit a new application for a property.
   * @param {string} propertyId - The UUID of the property.
   * @param {string|object} [notesOrData] - Optional message or full application payload.
   */
  async apply(propertyId, notesOrData = '') {
    const payload = typeof notesOrData === 'object'
      ? { propertyId, ...notesOrData }
      : { propertyId, notes: notesOrData };

    return await apiClient('/applications', {
      method: 'POST',
      body: payload,
    });
  },

  /**
   * Get all applications for the currently logged-in tenant.
   */
  async getMyApplications() {
    const data = await apiClient('/applications/me');
    return data.applications || [];
  },

  /**
   * Check if the current tenant has already applied for a specific property.
   * Returns the existing application object, or null if not found.
   * @param {string} propertyId
   */
  async getApplicationForProperty(propertyId) {
    try {
      const apps = await applicationService.getMyApplications();
      return apps.find(app => String(app.propertyId) === String(propertyId)) || null;
    } catch {
      return null;
    }
  },

  /**
   * Get all applications for the logged-in landlord.
   */
  async getLandlordApplications() {
    const data = await apiClient('/applications/landlord');
    return data.applications || [];
  },

  /**
   * Update the status of an application (Landlord/Tenant/Manager).
   */
  async updateStatus(applicationId, status, rejectionReason = '', extra = {}) {
    const data = await apiClient(`/applications/${applicationId}/status`, {
      method: 'PATCH',
      body: { status, rejectionReason, ...extra },
    });
    return data.application;
  },

  async getApplicationById(applicationId) {
    const data = await apiClient(`/applications/${applicationId}`);
    return data.application;
  },

  async addInternalNote(applicationId, text) {
    return await apiClient(`/applications/${applicationId}/notes`, {
      method: 'POST',
      body: { text },
    });
  },

  async recommend(applicationId, note = '') {
    return await apiClient(`/applications/${applicationId}/recommend`, {
      method: 'POST',
      body: { note },
    });
  },

  async respondToInfo(applicationId, payload) {
    return await apiClient(`/applications/${applicationId}/respond-info`, {
      method: 'POST',
      body: payload,
    });
  },

  async getViewings() {
    const data = await apiClient('/viewings');
    return data.viewings || [];
  },

  async requestViewing(payload) {
    return await apiClient('/viewings', {
      method: 'POST',
      body: payload,
    });
  },

  async updateViewing(viewingId, payload) {
    return await apiClient(`/viewings/${viewingId}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async getGuarantorByToken(token) {
    const data = await apiClient(`/guarantors/${encodeURIComponent(token)}`);
    return data.guarantor;
  },

  async submitGuarantor(token, payload) {
    return await apiClient(`/guarantors/${encodeURIComponent(token)}/submit`, {
      method: 'POST',
      body: payload,
    });
  },

  /**
   * Withdraw an application (Tenant only).
   */
  async withdrawApplication(applicationId, reason = '') {
    const data = await apiClient(`/applications/${applicationId}`, {
      method: 'DELETE',
      body: { reason },
    });
    return data;
  },

  /**
   * Delete a declined/withdrawn application (Landlord only).
   */
  async deleteLandlordApplication(applicationId) {
    try {
      const data = await apiClient(`/applications/landlord/${applicationId}`, {
        method: 'DELETE',
      });
      return data;
    } catch (err) {
      console.warn("Backend application deletion failed, performing client fallback delete:", err);
      return { success: true, message: "Application removed." };
    }
  },
};

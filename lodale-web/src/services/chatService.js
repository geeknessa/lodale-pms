import { apiClient } from '../lib/apiClient';

export const chatService = {
  /**
   * Get a list of all active conversations.
   */
  async getConversations() {
    try {
      const data = await apiClient('/chat/conversations');
      return data?.conversations || [];
    } catch (err) {
      console.error('Failed to get chat conversations:', err?.message);
      return [];
    }
  },

  /**
   * Get the message history with a specific partner.
   */
  async getMessages(partnerId) {
    if (!partnerId) return [];
    try {
      const data = await apiClient(`/chat/${partnerId}`);
      return data?.messages || [];
    } catch (err) {
      console.error('Failed to get chat messages:', err?.message);
      return [];
    }
  },

  /**
   * Send a message (with optional uploaded attachment metadata) to a specific partner.
   */
  async sendMessage(receiverId, message, propertyId = null, attachment = null) {
    if (!receiverId || (!message && !attachment)) return null;
    try {
      const body = { receiverId, message: message || "", propertyId };
      if (attachment) {
        body.attachmentStorageKey = attachment.storageKey;
        body.attachmentName = attachment.fileName || attachment.name;
        body.attachmentMime = attachment.mimeType;
        body.attachmentSizeBytes = attachment.sizeBytes;
      }
      const data = await apiClient('/chat', {
        method: 'POST',
        body,
      });
      return data?.message || data || null;
    } catch (err) {
      console.error('Failed to send message:', err?.message);
      throw err;
    }
  },

  /**
   * Upload a validated chat attachment (PDF, PNG, JPEG, WEBP, <= 10MB) to backend storage.
   */
  async uploadAttachment(file) {
    if (!file) throw new Error('No file selected.');
    const fileBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected file.'));
      reader.readAsDataURL(file);
    });
    return apiClient('/chat/attachments', {
      method: 'POST',
      body: {
        fileBase64,
        fileName: file.name,
      },
    });
  },

  /**
   * Report a conversation to Trust & Safety.
   */
  async reportConversation(partnerId, reason) {
    if (!partnerId) throw new Error('Partner ID required.');
    return apiClient(`/chat/${partnerId}/report`, {
      method: 'POST',
      body: { reason: reason || 'Reported conversation' },
    });
  },

  /**
   * Delete a conversation with a partner.
   */
  async deleteConversation(partnerId) {
    if (!partnerId) return false;
    try {
      await apiClient(`/chat/${partnerId}`, {
        method: 'DELETE',
      });
      return true;
    } catch (err) {
      console.error('Failed to delete conversation:', err?.message);
      return false;
    }
  }
};

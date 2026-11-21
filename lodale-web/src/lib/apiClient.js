import { safeGetItem } from '../utils/safeStorage';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5050/api';

function handleFeeAckRedirect(code) {
  if (code !== 'FEE_ACK_REQUIRED' || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem('lodale_fee_ack_required', 'true');
  } catch {
    // ignore storage errors
  }
  const path = window.location.pathname || '';
  if (!path.startsWith('/fee-disclosure') && !path.startsWith('/login')) {
    const next = `${path}${window.location.search || ''}`;
    window.location.replace(`/fee-disclosure?next=${encodeURIComponent(next)}`);
  }
}

/**
 * Custom REST API Client for communicating with the local Express Backend
 */
export async function apiClient(endpoint, options = {}) {
  if (import.meta.env.VITE_DATA_MODE === 'mock') {
    const { handleMockRequest } = await import('./mockApi');
    try {
      return await handleMockRequest(endpoint, options);
    } catch (mockErr) {
      if (mockErr?.code === 'FEE_ACK_REQUIRED') {
        handleFeeAckRedirect(mockErr.code);
      }
      throw mockErr;
    }
  }

  const token = safeGetItem('session', 'lodale_token');
  const actingFor = safeGetItem('session', 'lodale_acting_for_landlord_id');
  const currentRole = safeGetItem('session', 'userRole');

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers = {
    // Don't set Content-Type for FormData — the browser sets it with the correct boundary
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(currentRole === 'manager' && actingFor ? { 'X-Acting-For': actingFor } : {}),
    ...options.headers,
  };

  const config = {
    ...options,
    headers,
  };

  // Only JSON-stringify plain objects, not FormData
  if (options.body && typeof options.body === 'object' && !isFormData) {
    config.body = JSON.stringify(options.body);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    let errorMessage = errorData.error || errorData.message;

    if (response.status === 403 && errorData?.code === 'FEE_ACK_REQUIRED') {
      handleFeeAckRedirect(errorData.code);
    }

    // Convert technical or missing errors into user-friendly messages
    const isTechnical = !errorMessage ||
      errorMessage.toLowerCase().includes('http error') ||
      errorMessage.toLowerCase().includes('server error') ||
      errorMessage.toLowerCase().includes('database') ||
      errorMessage.toLowerCase().includes('failed to fetch');

    if (response.status >= 500 || isTechnical) {
      if (response.status === 404) {
        errorMessage = "The requested information could not be found. Please check and try again.";
      } else if (response.status === 401 || response.status === 403) {
        errorMessage = "You don't have permission to perform this action. Please log in and try again.";
      } else if (response.status >= 500) {
        errorMessage = "We're experiencing a temporary issue on our end. Please try again in a few moments.";
      } else {
        errorMessage = "Something went wrong. Please try again.";
      }
    }

    const err = new Error(errorMessage);
    err.status = response.status;
    if (errorData?.code) err.code = errorData.code;
    err.data = errorData;
    throw err;
  }

  return response.json();
}

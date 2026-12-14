const API_BASE_URL =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://localhost:8000" : "");
const TOKEN_KEY = "smartclinic_token";

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.detail || `Request failed (${response.status})`);
  }
  return payload;
}

export const api = {
  baseUrl: API_BASE_URL,
  getHealth: () => request("/api/health"),
  getCities: (lat = null, lng = null) => {
    const params = new URLSearchParams();
    if (lat != null && lng != null) {
      params.set("lat", String(lat));
      params.set("lng", String(lng));
    }
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request(`/api/cities${qs}`);
  },

  // Auth (Unique ID or Email + Password for Patient, Doctor, Pharmacy)
  login: (identifier, password, expectedRole = null) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        identifier,
        password,
        ...(expectedRole ? { expected_role: expectedRole } : {}),
      }),
    }),
  register: (body) =>
    request("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  me: () => request("/api/auth/me"),
  updateCity: (city) =>
    request("/api/auth/city", { method: "PATCH", body: JSON.stringify({ city }) }),
  exportMyData: () => request("/api/auth/export"),
  deleteMyAccount: (password) =>
    request("/api/auth/account", { method: "DELETE", body: JSON.stringify({ password }) }),

  // Discovery
  getDoctors: (targetDate = "", city = "", search = "") => {
    const params = new URLSearchParams();
    if (targetDate) params.set("target_date", targetDate);
    if (city) params.set("city", city);
    if (search.trim()) params.set("search", search.trim());
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request(`/api/doctors${qs}`);
  },
  getMedicines: (search = "") => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return request(`/api/medicines${qs}`);
  },
  getMedicineAlternatives: (id) => request(`/api/medicines/${id}/alternatives`),
  getLiveQueue: (doctorId) => request(`/api/queue/live/${doctorId}`),

  // Patient
  getPaymentConfig: () => request("/api/payments/config"),
  createPaymentOrder: (body, idempotencyKey = null) =>
    request("/api/payments/create-order", {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
      body: JSON.stringify(body),
    }),
  completeSandboxPayment: (orderId, method) =>
    request("/api/payments/sandbox-pay", {
      method: "POST",
      body: JSON.stringify({ order_id: orderId, method }),
    }),
  verifyPayment: (body) =>
    request("/api/payments/verify", { method: "POST", body: JSON.stringify(body) }),
  getMyPayments: () => request("/api/payments/my"),
  bookAppointment: (body, idempotencyKey = null) =>
    request("/api/appointments/book", {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
      body: JSON.stringify(body),
    }),
  getMyAppointments: () => request("/api/appointments/my"),
  getMyPrescriptions: () => request("/api/prescriptions/my"),
  markAdherence: (body) =>
    request("/api/adherence/mark", { method: "POST", body: JSON.stringify(body) }),
  recommendStores: (body) =>
    request("/api/stores/recommend", { method: "POST", body: JSON.stringify(body) }),
  reserveStore: (body) =>
    request("/api/stores/reserve", { method: "POST", body: JSON.stringify(body) }),
  cancelReservation: (reservationId) =>
    request(`/api/stores/reservations/${reservationId}/cancel`, { method: "POST" }),
  getMyReservations: () => request("/api/stores/reservations/my"),

  // Doctor
  updateAvailability: (body) =>
    request("/api/doctor/availability", { method: "PUT", body: JSON.stringify(body) }),
  closeDoctorDay: () => request("/api/doctor/close-day", { method: "POST" }),
  getDoctorQueue: (targetDate = "") => {
    const qs = targetDate ? `?target_date=${encodeURIComponent(targetDate)}` : "";
    return request(`/api/doctor/queue${qs}`);
  },
  queueAction: (appointmentId, action) =>
    request(`/api/doctor/queue/${appointmentId}/action`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  checkPrescriptionSafety: (appointmentId, medicineIds) =>
    request("/api/prescriptions/check-safety", {
      method: "POST",
      body: JSON.stringify({ appointment_id: appointmentId, medicine_ids: medicineIds }),
    }),
  createPrescription: (body) =>
    request("/api/prescriptions", { method: "POST", body: JSON.stringify(body) }),

  // Pharmacy
  getPharmacyDashboard: (storeId = "") => {
    const qs = storeId ? `?store_id=${storeId}` : "";
    return request(`/api/pharmacy/dashboard${qs}`);
  },
  updateInventory: (body) =>
    request("/api/pharmacy/inventory", { method: "PATCH", body: JSON.stringify(body) }),
};

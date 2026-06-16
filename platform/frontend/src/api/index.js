import api from './client.js';

export const authApi = {
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
  refresh: () => api.post('/auth/refresh'),
};

export const profileApi = {
  get: () => api.get('/profile'),
  complete: (data) => api.post('/profile/complete', data),
  update: (data) => api.patch('/profile', data),
};

export const eventsApi = {
  list: () => api.get('/events'),
  detail: (slug) => api.get(`/events/slug/${slug}`),       // legacy slug (admin use)
  detailById: (id) => api.get(`/events/${id}`),            // UUID-based (public pages)
};

export const registrationsApi = {
  register: (data) => api.post('/registrations', data),
  mine: () => api.get('/registrations/me'),
  cancel: (id) => api.delete(`/registrations/${id}`),
  capacity: (eventId) => api.get(`/registrations/capacity/${eventId}`),
};

export const teamsApi = {
  create: (data) => api.post('/teams', data),
  mine: () => api.get('/teams/me'),
  myInvites: () => api.get('/teams/invites/me'),
  join: (inviteCode) => api.post('/teams/join', { inviteCode }),
  leave: (teamId) => api.post(`/teams/${teamId}/leave`),
  invite: (teamId, receiverHtpId) => api.post(`/teams/${teamId}/invite`, { receiverHtpId }),
  respondInvite: (inviteId, accept) => api.post(`/teams/invites/${inviteId}/respond`, { accept }),
  removeMember: (teamId, userId) => api.delete(`/teams/${teamId}/members/${userId}`),
  dissolve: (teamId) => api.delete(`/teams/${teamId}`),
};

export const qrApi = {
  getMyQr: (eventId) => api.get(`/qr/me/${eventId}`),
  getTeamQr: (teamId, eventId) => api.get(`/qr/team/${teamId}/${eventId}`),
  regenerate: (eventId) => api.post(`/qr/regenerate/${eventId}`),
  scan: (data) => api.post('/qr/scan', data),
  revoke: (tokenId, reason) => api.post(`/qr/revoke/${tokenId}`, { reason }),
};

export const attendanceApi = {
  mine: () => api.get('/attendance/me'),
  eventList: (eventId) => api.get(`/attendance/ops/${eventId}`),
  mark: (data) => api.post('/attendance/ops/mark', data),
  markTeamMembers: (data) => api.post('/attendance/ops/team-mark', data),
  markWristband: (id) => api.post(`/attendance/ops/wristband/${id}`),
  markBadge: (id) => api.post(`/attendance/ops/badge/${id}`),
  override: (id, data) => api.patch(`/attendance/admin/${id}/override`, data),
};

export const replacementsApi = {
  request: (data) => api.post('/replacements', data),
  list: (params) => api.get('/replacements/admin', { params }),
  approve: (id, data) => api.patch(`/replacements/admin/${id}/approve`, data),
  reject: (id, data) => api.patch(`/replacements/admin/${id}/reject`, data),
  checkin: (id) => api.post(`/replacements/ops/${id}/checkin`),
};

export const adminApi = {
  users: (params) => api.get('/admin/users', { params }),
  user: (id) => api.get(`/admin/users/${id}`),
  assignRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }),
  deactivate: (id) => api.patch(`/admin/users/${id}/deactivate`),
  reactivate: (id) => api.patch(`/admin/users/${id}/reactivate`),
  auditLogs: (params) => api.get('/admin/audit-logs', { params }),
  metrics: () => api.get('/admin/metrics'),
  incidents: () => api.get('/admin/incidents'),
  resolveIncident: (id) => api.patch(`/admin/incidents/${id}/resolve`),
  generateCerts: (eventId) => api.post('/admin/certificates/generate', { eventId }),
  certificates: (params) => api.get('/admin/certificates', { params }),
  emailLogs: (params) => api.get('/admin/email-logs', { params }),
  duplicates: () => api.get('/admin/duplicates'),
};

export const sponsorsApi = {
  list: () => api.get('/sponsors/admin'),
  create: (data) => api.post('/sponsors/admin', data),
  update: (id, data) => api.patch(`/sponsors/admin/${id}`, data),
  remove: (id) => api.delete(`/sponsors/admin/${id}`),
};

export const superAdminApi = {
  reset: (data) => api.post('/super-admin/reset', data),
  health: () => api.get('/super-admin/health'),
  forceLogout: (data) => api.post('/super-admin/force-logout', data),
  cachePurge: (data) => api.post('/super-admin/cache-purge', data),
  resetNotifications: (data) => api.post('/super-admin/notifications/reset', data),
  roles: () => api.get('/super-admin/roles'),
  auditLogs: (params) => api.get('/super-admin/audit-logs', { params }),
};

export const platformApi = {
  status: () => api.get('/platform/status'),
  fullStatus: () => api.get('/platform/status/full'),
  toggleMaintenance: (data) => api.post('/platform/maintenance', data),
  toggleFreeze: (data) => api.post('/platform/freeze', data),
  toggleLockdown: (data) => api.post('/platform/lockdown', data),
};

export const rsvpApi = {
  respond: (data) => api.post('/rsvp/respond', data),
  trigger: (data) => api.post('/rsvp/trigger', data),
  metrics: (eventId) => api.get(`/rsvp/metrics/${eventId}`),
  promote: (data) => api.post('/rsvp/promote', data),
  forceStatus: (data) => api.post('/rsvp/force-status', data),
  exportCsv: (eventId) => api.get(`/rsvp/export/${eventId}`, { responseType: 'blob' }),
  sendReminders: (data) => api.post('/rsvp/reminders', data),
  extendDeadline: (data) => api.post('/rsvp/extend-deadline', data),
  togglePause: (data) => api.post('/rsvp/toggle-pause', data),
  closeWaitlist: (data) => api.post('/rsvp/close-waitlist', data),
};

export const monitorApi = {
  overview:     ()       => api.get('/monitor/overview'),
  participants: (params) => api.get('/monitor/participants', { params }),
  teams:        (params) => api.get('/monitor/teams', { params }),
  qr:           (params) => api.get('/monitor/qr', { params }),
  opsActivity:  (params) => api.get('/monitor/ops-activity', { params }),
  analytics:    ()       => api.get('/monitor/analytics'),
  export:       (params) => api.get('/monitor/export', { params }),
};

export const opsApi = {
  dashboard: (eventId) => api.get(`/ops/dashboard/${eventId}`),
  lookup: (q) => api.get('/ops/participants/lookup', { params: { q } }),
  createIncident: (data) => api.post('/ops/incidents', data),
  myActivity: () => api.get('/ops/my-activity'),
  walkIn: (data) => api.post('/ops/walk-in', data),
};

export const certificatesApi = {
  mine: () => api.get('/certificates/me'),
  verify: (certNumber) => api.get(`/certificates/verify/${certNumber}`),
};

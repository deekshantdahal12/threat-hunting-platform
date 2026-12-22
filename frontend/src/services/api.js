import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_URL || (window.location.port === '3000' ? 'http://localhost:8000/api/v1/' : '/api/v1/');

const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Alerts ──────────────────────────────────────────────────────────────────

export const getAlerts = (params = {}) =>
  api.get('alerts', { params }).then(r => r.data);

export const getAlertDetail = (id) =>
  api.get(`alerts/${id}`).then(r => r.data);

export const acknowledgeAlert = (id, acknowledged = true) =>
  api.patch(`alerts/${id}/acknowledge`, { acknowledged }).then(r => r.data);

// ─── Logs ─────────────────────────────────────────────────────────────────────

export const getLogs = (params = {}) =>
  api.get('logs', { params }).then(r => r.data);

// ─── Hunt Console ─────────────────────────────────────────────────────────────

export const hunt = (body) =>
  api.post('hunt', body).then(r => r.data);

export const huntGroups = (body) =>
  api.post('hunt/groups', body).then(r => r.data);

export const getLogDetail = (id) =>
  api.get(`logs/${id}`).then(r => r.data);

// ─── Backend status ───────────────────────────────────────────────────────────

export const getHealth = () =>
  api.get(new URL('/health', new URL(API_BASE, window.location.origin)).href).then(r => r.data);

// ─── Stats ────────────────────────────────────────────────────────────────────

export const getStats = () =>
  api.get('stats').then(r => r.data);

// ─── Timeline ─────────────────────────────────────────────────────────────────

export const getTimeline = (params = {}) =>
  api.get('timeline', { params }).then(r => r.data);

// ─── Hosts ────────────────────────────────────────────────────────────────────

export const getHosts = () =>
  api.get('hosts').then(r => r.data);

export default api;

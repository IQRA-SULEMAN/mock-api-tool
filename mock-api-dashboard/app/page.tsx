'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-40 bg-gray-900 rounded text-gray-400 text-sm">
      Loading editor...
    </div>
  ),
});

interface Mock {
  id: number;
  path: string;
  method: string;
  status_code: number;
  response_body: Record<string, unknown>;
  headers: Record<string, unknown>;
  delay: number;
  created_at: string;
}

const API_BASE = 'https://mock-api-tool-production.up.railway.app';

// Quick status presets — the core of error simulation feature
const STATUS_PRESETS = [
  { code: 200, label: '200 OK', color: 'bg-green-600', description: 'Success' },
  { code: 201, label: '201 Created', color: 'bg-green-700', description: 'Created' },
  { code: 400, label: '400 Bad Request', color: 'bg-yellow-600', description: 'Bad Request' },
  { code: 401, label: '401 Unauthorized', color: 'bg-orange-600', description: 'Unauthorized' },
  { code: 403, label: '403 Forbidden', color: 'bg-orange-700', description: 'Forbidden' },
  { code: 404, label: '404 Not Found', color: 'bg-red-500', description: 'Not Found' },
  { code: 500, label: '500 Server Error', color: 'bg-red-700', description: 'Server Error' },
];

// Response body templates for each status code
const RESPONSE_TEMPLATES: Record<number, string> = {
  200: JSON.stringify({ success: true, data: {} }, null, 2),
  201: JSON.stringify({ success: true, message: 'Resource created successfully' }, null, 2),
  400: JSON.stringify({ success: false, error: 'Bad Request', message: 'Invalid input provided' }, null, 2),
  401: JSON.stringify({ success: false, error: 'Unauthorized', message: 'Authentication required' }, null, 2),
  403: JSON.stringify({ success: false, error: 'Forbidden', message: 'You do not have permission' }, null, 2),
  404: JSON.stringify({ success: false, error: 'Not Found', message: 'The requested resource was not found' }, null, 2),
  500: JSON.stringify({ success: false, error: 'Internal Server Error', message: 'Something went wrong on the server' }, null, 2),
};

function MethodBadge({ method }: { method: string }) {
  const colors: Record<string, string> = {
    GET: 'bg-green-500',
    POST: 'bg-blue-500',
    PUT: 'bg-yellow-500',
    PATCH: 'bg-orange-500',
    DELETE: 'bg-red-500',
  };
  return (
    <span className={`${colors[method] ?? 'bg-gray-500'} text-white text-xs font-bold px-2 py-1 rounded`}>
      {method}
    </span>
  );
}

function StatusBadge({ code }: { code: number }) {
  const color = code >= 500 ? 'text-red-400' : code >= 400 ? 'text-orange-400' : code >= 300 ? 'text-yellow-400' : 'text-green-400';
  return <span className={`font-mono font-bold ${color}`}>{code}</span>;
}

export default function Dashboard() {
  const [mocks, setMocks] = useState<Mock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Form fields
  const [path, setPath] = useState('/');
  const [method, setMethod] = useState('GET');
  const [statusCode, setStatusCode] = useState(200);
  const [delay, setDelay] = useState('0');
  const [responseBody, setResponseBody] = useState(RESPONSE_TEMPLATES[200]);
  const [jsonError, setJsonError] = useState('');

  async function fetchMocks() {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/api/mocks`);
      const data = await res.json();
      setMocks(data);
      setError('');
    } catch {
      setError('Could not connect to backend. Is your server running?');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMocks();
  }, []);

  async function deleteMock(id: number) {
    if (!confirm('Are you sure you want to delete this mock?')) return;
    try {
      await fetch(`${API_BASE}/api/mocks/${id}`, { method: 'DELETE' });
      setSuccessMessage('Mock deleted successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchMocks();
    } catch {
      setError('Failed to delete mock.');
    }
  }

  // When user clicks a status preset, update both the
  // status code AND auto-fill the response body template
  function handleStatusPreset(code: number) {
    setStatusCode(code);
    setResponseBody(RESPONSE_TEMPLATES[code] ?? JSON.stringify({ status: code }, null, 2));
  }

  async function createMock() {
    try {
      JSON.parse(responseBody);
      setJsonError('');
    } catch {
      setJsonError('Invalid JSON — please fix the response body before saving.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/mocks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path,
          method,
          statusCode,
          responseBody: JSON.parse(responseBody),
          delay: parseInt(delay),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.message ?? 'Failed to create mock');
        return;
      }

      setPath('/');
      setMethod('GET');
      setStatusCode(200);
      setDelay('0');
      setResponseBody(RESPONSE_TEMPLATES[200]);
      setShowForm(false);
      setSuccessMessage('Mock created successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      fetchMocks();
    } catch {
      setError('Failed to create mock. Is your server running?');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* HEADER */}
      <header className="border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">🧪 Mock API Server</h1>
            <p className="text-gray-400 text-sm mt-0.5">Manage your fake API endpoints</p>
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded transition-colors"
          >
            {showForm ? '✕ Cancel' : '+ New Mock'}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">

        {successMessage && (
          <div className="bg-green-900 border border-green-700 text-green-300 px-4 py-3 rounded">
            ✓ {successMessage}
          </div>
        )}

        {error && (
          <div className="bg-red-900 border border-red-700 text-red-300 px-4 py-3 rounded">
            ⚠ {error}
          </div>
        )}

        {/* CREATE MOCK FORM */}
        {showForm && (
          <div className="bg-gray-900 border border-gray-700 rounded-lg p-6 space-y-5">
            <h2 className="text-lg font-semibold text-white">Create New Mock</h2>

            {/* Method + Path */}
            <div className="flex gap-3">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="bg-gray-800 border border-gray-600 text-white rounded px-3 py-2 text-sm"
              >
                {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <input
                type="text"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                placeholder="/your/path/:id"
                className="flex-1 bg-gray-800 border border-gray-600 text-white rounded px-3 py-2 text-sm font-mono"
              />
            </div>

            {/* ERROR SIMULATION — STATUS PRESETS */}
            <div>
              <label className="block text-gray-400 text-xs mb-2">
                Status Code — click a preset or type your own
              </label>

              {/* Preset buttons */}
              <div className="flex flex-wrap gap-2 mb-3">
                {STATUS_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    onClick={() => handleStatusPreset(preset.code)}
                    className={`${preset.color} ${statusCode === preset.code ? 'ring-2 ring-white' : 'opacity-70 hover:opacity-100'} text-white text-xs font-bold px-3 py-1.5 rounded transition-all`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Manual input */}
              <input
                type="number"
                value={statusCode}
                onChange={(e) => setStatusCode(parseInt(e.target.value))}
                className="w-32 bg-gray-800 border border-gray-600 text-white rounded px-3 py-2 text-sm"
              />
            </div>

            {/* Delay */}
            <div>
              <label className="block text-gray-400 text-xs mb-1">
                Delay (milliseconds) — 0 = instant, 3000 = 3 seconds
              </label>
              <input
                type="number"
                value={delay}
                onChange={(e) => setDelay(e.target.value)}
                className="w-32 bg-gray-800 border border-gray-600 text-white rounded px-3 py-2 text-sm"
              />
            </div>

            {/* JSON Editor */}
            <div>
              <label className="block text-gray-400 text-xs mb-1">
                Response Body (JSON) — auto-filled based on status code
              </label>
              <div className="border border-gray-600 rounded overflow-hidden">
                <MonacoEditor
                  height="200px"
                  language="json"
                  theme="vs-dark"
                  value={responseBody}
                  onChange={(value) => setResponseBody(value ?? '')}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    lineNumbers: 'on',
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              </div>
              {jsonError && (
                <p className="text-red-400 text-xs mt-1">{jsonError}</p>
              )}
            </div>

            <button
              onClick={createMock}
              disabled={submitting}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-6 py-2 rounded transition-colors"
            >
              {submitting ? 'Creating...' : 'Create Mock'}
            </button>
          </div>
        )}

        {/* MOCKS TABLE */}
        <div className="bg-gray-900 border border-gray-700 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-700">
            <h2 className="text-lg font-semibold text-white">
              Your Mocks{' '}
              <span className="text-gray-400 text-sm font-normal">
                ({mocks.length} total)
              </span>
            </h2>
          </div>

          {loading ? (
            <div className="px-6 py-12 text-center text-gray-400">Loading mocks...</div>
          ) : mocks.length === 0 ? (
            <div className="px-6 py-12 text-center text-gray-400">
              No mocks yet. Click <strong>+ New Mock</strong> to create one.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-800 text-gray-400 text-xs uppercase">
                <tr>
                  <th className="px-6 py-3 text-left">Method</th>
                  <th className="px-6 py-3 text-left">Path</th>
                  <th className="px-6 py-3 text-left">Status</th>
                  <th className="px-6 py-3 text-left">Delay</th>
                  <th className="px-6 py-3 text-left">Created</th>
                  <th className="px-6 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {mocks.map((mock) => (
                  <tr key={mock.id} className="hover:bg-gray-800 transition-colors">
                    <td className="px-6 py-4">
                      <MethodBadge method={mock.method} />
                    </td>
                    <td className="px-6 py-4 font-mono text-blue-400">{mock.path}</td>
                    <td className="px-6 py-4">
                      <StatusBadge code={mock.status_code} />
                    </td>
                    <td className="px-6 py-4 text-gray-300">
                      {mock.delay > 0 ? `${mock.delay}ms` : '—'}
                    </td>
                    <td className="px-6 py-4 text-gray-400">
                      {new Date(mock.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => deleteMock(mock.id)}
                        className="text-red-400 hover:text-red-300 text-xs font-medium transition-colors"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
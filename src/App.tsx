import { useState, useEffect, useCallback } from 'react';

// TypeScript Interfaces for the API responses
interface TelemetryData {
  status: string;
  timestamp: number;
  server_details: {
    php_version: string;
    server_software: string;
    request_origin: string;
    request_method: string;
  };
  satellite_metrics: {
    node_id: string;
    orbit_altitude_km: number;
    velocity_km_s: number;
    signal_strength_dbm: number;
    thermal_cpu_c: number;
    battery_charge_percent: number;
  };
  subsystems: Array<{
    name: string;
    status: string;
    load_percent: number;
    description: string;
  }>;
  logs: string[];
}

interface ConsoleLog {
  type: 'info' | 'error' | 'success';
  text: string;
}

export default function App() {
  // App Modes and Configuration
  const [isSimulated, setIsSimulated] = useState<boolean>(true);
  const [apiHost, setApiHost] = useState<string>('http://localhost:8000/index.php');
  const [simulatedScenario, setSimulatedScenario] = useState<string>('missing_header');
  
  // App Data and UI States
  const [data, setData] = useState<TelemetryData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLog[]>([]);
  const [selectedErrorId, setSelectedErrorId] = useState<number | null>(0);
  const [manualTrigger, setManualTrigger] = useState<number>(0);

  // Error Dictionary Content
  const errorDictionary = [
    {
      id: 0,
      title: "Missing Access-Control-Allow-Origin",
      tag: "CORS: Missing Header",
      consoleError: "Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.",
      cause: "The PHP server sent the response payload, but did not include the 'Access-Control-Allow-Origin' header. Under cross-origin security rules, the browser blocks the React application from reading the data.",
      mdnLink: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Origin",
      phpLink: "https://www.php.net/manual/en/function.header.php",
      codeFix: `<?php
// Add this line at the very top of your api/index.php:
header("Access-Control-Allow-Origin: http://localhost:5173");
header("Content-Type: application/json");`
    },
    {
      id: 1,
      title: "Origin Mismatch",
      tag: "CORS: Incorrect Origin",
      consoleError: "Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: The 'Access-Control-Allow-Origin' header has a value 'http://example.com' that is not equal to the supplied origin.",
      cause: "The PHP backend returned an Access-Control-Allow-Origin header, but it allowed a different domain (e.g. example.com) than the origin on which React is running (localhost:5173).",
      mdnLink: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS",
      phpLink: "https://www.php.net/manual/en/reserved.variables.server.php",
      codeFix: `<?php
// Authorize the exact incoming origin dynamically or hardcode your local frontend:
if (isset($_SERVER['HTTP_ORIGIN'])) {
    header("Access-Control-Allow-Origin: " . $_SERVER['HTTP_ORIGIN']);
}`
    },
    {
      id: 2,
      title: "OPTIONS Preflight Blocked",
      tag: "CORS: Preflight Failed",
      consoleError: "Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: Response to preflight request doesn't pass access control check: It does not have HTTP ok status.",
      cause: "React sent a custom request (e.g., JSON headers or non-GET method). The browser triggers an OPTIONS preflight request. The PHP server did not respond to OPTIONS with HTTP 200 OK or omitted CORS headers in that response.",
      mdnLink: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS#preflighted_requests",
      phpLink: "https://www.php.net/manual/en/function.exit.php",
      codeFix: `<?php
// Intercept HTTP OPTIONS requests at the absolute start of your script:
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header("Access-Control-Allow-Origin: http://localhost:5173");
    header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
    header("Access-Control-Allow-Headers: Content-Type, Authorization");
    header("HTTP/1.1 200 OK");
    exit();
}`
    },
    {
      id: 3,
      title: "Disallowed HTTP Method",
      tag: "CORS: Method Restricted",
      consoleError: "Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: Method POST is not allowed by Access-Control-Allow-Methods in preflight response.",
      cause: "The React client requested a POST, PUT or DELETE method, but the PHP preflight headers allowed only simple methods or specifically excluded the method you requested.",
      mdnLink: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Methods",
      phpLink: "https://www.php.net/manual/en/function.header.php",
      codeFix: `<?php
// Instruct the browser which HTTP verbs are permitted for cross-origin:
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");`
    },
    {
      id: 4,
      title: "Wildcard vs Credentials Conflict",
      tag: "CORS: Credential Conflict",
      consoleError: "Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: The value of the 'Access-Control-Allow-Origin' header in the response must not be the wildcard '*' when the request's credentials mode is 'include'.",
      cause: "React made a request setting 'credentials: include' (e.g. for cookies/sessions), but the PHP backend returned a wildcard origin '*'. For security, browsers require an explicit origin when credentials are sent.",
      mdnLink: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Credentials",
      phpLink: "https://www.php.net/manual/en/function.header.php",
      codeFix: `<?php
// For requests with credentials, wildcard '*' is rejected. You must:
// 1. Explicitly echo the request origin.
// 2. Allow credentials.
header("Access-Control-Allow-Origin: http://localhost:5173");
header("Access-Control-Allow-Credentials: true");`
    }
  ];

  // Helper: Build Simulated Scenario Responses
  const getSimulatedData = useCallback((scenario: string) => {
    const timestamp = Math.floor(Date.now() / 1000);
    const dateStr = (offset: number) => {
      const d = new Date((timestamp - offset) * 1000);
      return d.toTimeString().split(' ')[0];
    };

    if (scenario === 'nominal') {
      return {
        status: "nominal",
        timestamp: timestamp,
        server_details: {
          php_version: "8.3.6 (Simulated)",
          server_software: "PHP Development Server",
          request_origin: "http://localhost:5173",
          request_method: "GET"
        },
        satellite_metrics: {
          node_id: "ORION-NODE-7",
          orbit_altitude_km: 421.6,
          velocity_km_s: 7.66,
          signal_strength_dbm: -68,
          thermal_cpu_c: 38.4,
          battery_charge_percent: 94.2
        },
        subsystems: [
          { name: "Telemetry Stream", status: "nominal", load_percent: 14, description: "Real-time coordinate transmission active" },
          { name: "Solar Arrays", status: "nominal", load_percent: 42, description: "Sun tracking mode engaged, generating 14.2 kW" },
          { name: "Atmospheric Sensor", status: "degraded", load_percent: 85, description: "Calibration drifts detected, scheduling self-test" },
          { name: "Ion Thrusters", status: "standby", load_percent: 0, description: "Orbital correction idle" }
        ],
        logs: [
          `[${dateStr(300)}] Handshake initiated with tracking station Alpha`,
          `[${dateStr(180)}] Solar array charge rate stabilized at 98.4%`,
          `[${dateStr(45)}] Sensor calibration deviation threshold exceeded (0.43%)`,
          `[${dateStr(0)}] Telemetry data package compiled and prepared for dispatch`
        ]
      };
    }
    return null;
  }, []);

  // Fetch logic
  useEffect(() => {
    if (isSimulated) {
      setLoading(true);
      const timer = setTimeout(() => {
        const simulatedLogs: ConsoleLog[] = [
          { type: 'info', text: `Fetching telemetry data from ${apiHost}...` }
        ];

        switch (simulatedScenario) {
          case 'missing_header':
            simulatedLogs.push({
              type: 'error',
              text: `Access to fetch at '${apiHost}' from origin 'http://localhost:5173' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.`
            });
            simulatedLogs.push({ type: 'error', text: 'TypeError: Failed to fetch' });
            setData(null);
            break;
          case 'incorrect_origin':
            simulatedLogs.push({
              type: 'error',
              text: `Access to fetch at '${apiHost}' from origin 'http://localhost:5173' has been blocked by CORS policy: The 'Access-Control-Allow-Origin' header has a value 'http://example.com' that is not equal to the supplied origin.`
            });
            simulatedLogs.push({ type: 'error', text: 'TypeError: Failed to fetch' });
            setData(null);
            break;
          case 'options_preflight':
            simulatedLogs.push({ type: 'info', text: 'OPTIONS preflight check initiated...' });
            simulatedLogs.push({
              type: 'error',
              text: `Access to fetch at '${apiHost}' from origin 'http://localhost:5173' has been blocked by CORS policy: Response to preflight request doesn't pass access control check: It does not have HTTP ok status.`
            });
            simulatedLogs.push({ type: 'error', text: 'TypeError: Failed to fetch' });
            setData(null);
            break;
          case 'method_disallowed':
            simulatedLogs.push({
              type: 'error',
              text: `Access to fetch at '${apiHost}' from origin 'http://localhost:5173' has been blocked by CORS policy: Method POST is not allowed by Access-Control-Allow-Methods in preflight response.`
            });
            simulatedLogs.push({ type: 'error', text: 'TypeError: Failed to fetch' });
            setData(null);
            break;
          case 'credentials_conflict':
            simulatedLogs.push({
              type: 'error',
              text: `Access to fetch at '${apiHost}' from origin 'http://localhost:5173' has been blocked by CORS policy: The value of the 'Access-Control-Allow-Origin' header in the response must not be the wildcard '*' when the request's credentials mode is 'include'.`
            });
            simulatedLogs.push({ type: 'error', text: 'TypeError: Failed to fetch' });
            setData(null);
            break;
          case 'nominal':
            simulatedLogs.push({
              type: 'success',
              text: `GET ${apiHost} 200 OK (CORS connection verified)`
            });
            simulatedLogs.push({
              type: 'info',
              text: 'UI Hydration: Telemetry parameters synchronized successfully.'
            });
            setData(getSimulatedData('nominal'));
            break;
        }

        setConsoleLogs(simulatedLogs);
        setLoading(false);
      }, 500);

      return () => clearTimeout(timer);
    } else {
      // Real API mode execution
      setLoading(true);
      const activeLogs: ConsoleLog[] = [
        { type: 'info', text: `Fetching telemetry data from live host: ${apiHost}...` }
      ];
      setConsoleLogs(activeLogs);

      fetch(apiHost)
        .then(response => {
          if (!response.ok) {
            throw new Error(`HTTP response error: ${response.status}`);
          }
          return response.json();
        })
        .then(jsonData => {
          setConsoleLogs(prev => [
            ...prev,
            { type: 'success', text: `GET ${apiHost} ${200} OK (CORS Handshake Resolved)` },
            { type: 'info', text: `Data hydrated: Telemetry node '${jsonData?.satellite_metrics?.node_id || 'Unknown'}' online.` }
          ]);
          setData(jsonData);
          setLoading(false);
        })
        .catch(err => {
          setConsoleLogs(prev => [
            ...prev,
            { type: 'error', text: `${err.toString()}` },
            { type: 'error', text: `CORS Policy Block: Network response lacks permissions or is unreachable. Inspect browser DevTools Console (F12) for details.` }
          ]);
          setData(null);
          setLoading(false);
        });
    }
  }, [isSimulated, apiHost, simulatedScenario, manualTrigger, getSimulatedData]);

  // Helper to re-fire real connection test
  const handleTestConnection = () => {
    setManualTrigger(prev => prev + 1);
  };

  return (
    <>
      {/* Header bar area */}
      <header className="header-area">
        <div className="header-title-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
            <span className="tag-badge tla">TLA 1 Lab Activity</span>
            <span className="server-info-badge" style={{ borderColor: 'rgba(0,245,255,0.2)', color: 'var(--cyan)' }}>
              Decoupled Architecture Mockup
            </span>
          </div>
          <h1>Documentation-Driven CORS Provisioning</h1>
          <p>
            Locate, research, and apply native PHP <code>header()</code> directives to resolve console cross-origin errors and hydrate the telemetry client dashboard.
          </p>
        </div>
        
        {/* Offline Simulation toggle badge */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
          <button 
            className="btn btn-secondary"
            onClick={() => {
              setIsSimulated(!isSimulated);
              setData(null);
            }}
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
          >
            Mode: <strong>{isSimulated ? "Simulated Sandbox" : "Live LAN Backend"}</strong>
          </button>
        </div>
      </header>

      {/* Main Grid: Client Dashboard on Left, Dictionary Scaffolding on Right */}
      <main className="main-grid">
        
        {/* LEFT COLUMN: The Client App view */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Section 1: Server Connection Config Card */}
          <div className={`panel-card ${isSimulated ? '' : 'active'}`}>
            <h2 className="panel-title">
              <span>PHP Backend Settings</span>
              <span className={`status-beacon ${isSimulated ? 'nominal' : 'blocked'}`}></span>
            </h2>

            {isSimulated ? (
              <div className="animate-fade">
                <p style={{ fontSize: '0.85rem', marginBottom: '1rem', color: 'var(--text-muted)' }}>
                  <strong>Sandbox Mode Enabled:</strong> Cycle scenarios to simulate how browsers handle missing or faulty PHP headers. Select a state to test:
                </p>
                <div className="sim-controls">
                  <button 
                    className={`sim-btn ${simulatedScenario === 'missing_header' ? 'active' : ''}`}
                    onClick={() => setSimulatedScenario('missing_header')}
                  >
                    1. No CORS Header
                  </button>
                  <button 
                    className={`sim-btn ${simulatedScenario === 'incorrect_origin' ? 'active' : ''}`}
                    onClick={() => setSimulatedScenario('incorrect_origin')}
                  >
                    2. Bad Origin Allowed
                  </button>
                  <button 
                    className={`sim-btn ${simulatedScenario === 'options_preflight' ? 'active' : ''}`}
                    onClick={() => setSimulatedScenario('options_preflight')}
                  >
                    3. Preflight OPTIONS Error
                  </button>
                  <button 
                    className={`sim-btn ${simulatedScenario === 'method_disallowed' ? 'active' : ''}`}
                    onClick={() => setSimulatedScenario('method_disallowed')}
                  >
                    4. Disallowed Verb (POST)
                  </button>
                  <button 
                    className={`sim-btn ${simulatedScenario === 'credentials_conflict' ? 'active' : ''}`}
                    onClick={() => setSimulatedScenario('credentials_conflict')}
                  >
                    5. Wildcard vs Auth
                  </button>
                  <button 
                    className={`sim-btn ${simulatedScenario === 'nominal' ? 'active' : ''}`}
                    style={{ borderColor: 'var(--green)', color: simulatedScenario === 'nominal' ? '#51cf66' : 'var(--text-muted)' }}
                    onClick={() => setSimulatedScenario('nominal')}
                  >
                    🚀 CORS Resolved (Success)
                  </button>
                </div>
              </div>
            ) : (
              <div className="animate-fade">
                <p style={{ fontSize: '0.85rem', marginBottom: '1rem', color: 'var(--text-muted)' }}>
                  <strong>Live LAN Mode:</strong> The client will perform real HTTP fetch requests to your PHP server. Specify your laptop's LAN IP or localhost server below:
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.75rem' }}>
                  <div className="input-group" style={{ marginBottom: 0 }}>
                    <input 
                      type="text" 
                      className="input-control" 
                      value={apiHost}
                      onChange={(e) => setApiHost(e.target.value)}
                      placeholder="e.g. http://192.168.1.100:8000/index.php" 
                    />
                  </div>
                  <button 
                    className="btn btn-primary"
                    onClick={handleTestConnection}
                    disabled={loading}
                  >
                    {loading ? "Connecting..." : "Test Pipeline"}
                  </button>
                </div>
                <div className="server-info-badge-row">
                  <span className="server-info-badge">Target API: {apiHost}</span>
                  <span className="server-info-badge">Request Method: GET</span>
                  <span className="server-info-badge">React Origin: http://localhost:5173</span>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Browser Inspection Console Console Log Simulation */}
          <div className="panel-card">
            <h2 className="panel-title">
              <span>Simulated Browser Inspection Console</span>
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--mono)', color: 'var(--text-muted)' }}>Console Logs</span>
            </h2>
            <div className="console-box">
              <div className="console-header">
                <div className="console-tab">
                  <span style={{ display: 'inline-flex', gap: '4px', marginRight: '8px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff5f56' }}></span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ffbd2e' }}></span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#27c93f' }}></span>
                  </span>
                  <span className="console-title">Console</span>
                  <span style={{ color: 'var(--text-muted)' }}>Issues</span>
                </div>
                <div>Default Level ▾</div>
              </div>
              <div className="console-body">
                {consoleLogs.map((log, idx) => (
                  <div key={idx} className={`console-line ${log.type}`}>
                    {log.type === 'error' && (
                      <span style={{ marginRight: '6px', color: 'var(--red)' }}>✖</span>
                    )}
                    {log.type === 'success' && (
                      <span style={{ marginRight: '6px', color: 'var(--green)' }}>✔</span>
                    )}
                    {log.type === 'info' && (
                      <span style={{ marginRight: '6px', color: '#4dabf7' }}>ℹ</span>
                    )}
                    {log.text}
                  </div>
                ))}
                {loading && <div className="console-line info">⚡ Handshake in progress...</div>}
                {consoleLogs.length === 0 && !loading && (
                  <div className="console-line text-muted">Console idle. Awaiting request trigger...</div>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: The Dashboard Display Interface */}
          <div className="panel-card active">
            <h2 className="panel-title">
              <span>Satellite Orbit Telemetry Station</span>
              <span className={`tag-badge ${data ? 'tla' : ''}`} style={{ borderColor: data ? 'var(--green)' : 'var(--red)', color: data ? 'var(--green)' : 'var(--red)' }}>
                {data ? 'Hydrated (Operational)' : 'Offline'}
              </span>
            </h2>

            {!data ? (
              <div className="decoupled-interface offline animate-fade">
                <div className="blocked-overlay">
                  <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                  <h3>Decoupled Connection Terminated</h3>
                  <p>
                    {isSimulated 
                      ? "Select 'CORS Resolved' in backend settings to simulate passing headers."
                      : "The browser blocked access to the payload. Add native PHP header commands to allow the request origin."}
                  </p>
                  <p style={{ marginTop: '0.5rem', fontSize: '0.75rem', fontStyle: 'italic' }}>
                    Error type: CORS Handshake Failed (Origin Access Denied)
                  </p>
                </div>
              </div>
            ) : (
              <div className="decoupled-interface online animate-fade" style={{ display: 'block' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Satellite Node Identification</span>
                    <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#fff' }}>{data.satellite_metrics.node_id}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Transmission Sync</span>
                    <div style={{ fontSize: '0.9rem', color: 'var(--cyan)', fontFamily: 'var(--mono)' }}>
                      {new Date(data.timestamp * 1000).toLocaleTimeString()}
                    </div>
                  </div>
                </div>

                {/* Telemetry Widgets Grid */}
                <div className="dashboard-grid">
                  <div className="widget-card">
                    <div className="widget-card-label">Orbit Altitude</div>
                    <div className="widget-card-value">{data.satellite_metrics.orbit_altitude_km} <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>km</span></div>
                    <div className="widget-card-footer">▲ Stable LEO Orbit</div>
                  </div>
                  <div className="widget-card">
                    <div className="widget-card-label">Relay Signal</div>
                    <div className="widget-card-value">{data.satellite_metrics.signal_strength_dbm} <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>dBm</span></div>
                    <div className="widget-card-footer" style={{ color: 'var(--green)' }}>● Signal Strength High</div>
                  </div>
                  <div className="widget-card">
                    <div className="widget-card-label">Array Battery</div>
                    <div className="widget-card-value">{data.satellite_metrics.battery_charge_percent}%</div>
                    <div className="widget-card-footer">⚡ Solar Charge Nominal</div>
                  </div>
                </div>

                {/* Satellite Subsystems */}
                <div className="subsystems-list">
                  <h4>Subsystems Operations Status</h4>
                  {data.subsystems.map((sub, idx) => (
                    <div key={idx} className="subsystem-row">
                      <span className="subsystem-name">{sub.name}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div className="subsystem-progress">
                          <div 
                            className="subsystem-progress-fill" 
                            style={{ 
                              width: `${sub.load_percent}%`,
                              backgroundColor: sub.status === 'degraded' ? 'var(--yellow)' : 'var(--cyan)'
                            }}
                          ></div>
                        </div>
                        <span className={`subsystem-status-indicator ${sub.status}`}>
                          {sub.status.toUpperCase()} ({sub.load_percent}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Dynamic logs panel */}
                <div style={{ marginTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '1rem' }}>
                  <h4 style={{ fontSize: '0.8rem', color: 'var(--text-h)', marginBottom: '0.5rem', textTransform: 'uppercase' }}>Server Payload Logs</h4>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', background: '#05060b', padding: '0.75rem', borderRadius: '6px', maxHeight: '100px', overflowY: 'auto' }}>
                    {data.logs.map((log, idx) => (
                      <div key={idx} style={{ color: 'var(--text)', marginBottom: '0.25rem' }}>{log}</div>
                    ))}
                  </div>
                </div>

                {/* Server metadata badge row */}
                <div className="server-info-badge-row" style={{ marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '1rem' }}>
                  <span className="server-info-badge" style={{ color: 'var(--green)' }}>PHP API Live: {data.server_details.php_version}</span>
                  <span className="server-info-badge">Engine: {data.server_details.server_software}</span>
                  <span className="server-info-badge">Received Origin: {data.server_details.request_origin}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: The Interactive Spec / Error Dictionary Drawer */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <div className="panel-card" style={{ height: '100%' }}>
            <h2 className="panel-title">
              <span>Error Dictionary & Spec Navigator</span>
              <span className="tag-badge" style={{ color: 'var(--cyan)', borderColor: 'rgba(0, 245, 255, 0.3)', background: 'var(--cyan-glow)' }}>
                Lab Workbook
              </span>
            </h2>
            
            <p style={{ fontSize: '0.85rem', marginBottom: '1.25rem', color: 'var(--text-muted)' }}>
              Identify the exact browser console error message pattern and click it to discover its diagnostic explanation, spec references, and native PHP code fixes.
            </p>

            <div className="dictionary-explorer">
              {errorDictionary.map((item) => {
                const isSelected = selectedErrorId === item.id;
                return (
                  <div 
                    key={item.id} 
                    className={`error-accordion-item ${isSelected ? 'selected' : ''}`}
                  >
                    <div 
                      className="error-accordion-header"
                      onClick={() => setSelectedErrorId(isSelected ? null : item.id)}
                    >
                      <div className="error-accordion-header-left">
                        <span className="error-tag">{item.tag}</span>
                        <span style={{ fontSize: '0.9rem' }}>{item.title}</span>
                      </div>
                      <div>
                        {isSelected ? '▲' : '▼'}
                      </div>
                    </div>

                    {isSelected && (
                      <div className="error-accordion-content animate-fade">
                        {/* Browser console representation */}
                        <div className="error-details-section">
                          <div className="error-details-title">Console Error Signature:</div>
                          <div className="dictionary-code-block red">
                            {item.consoleError}
                          </div>
                        </div>

                        {/* Diagnostics explanation */}
                        <div className="error-details-section">
                          <div className="error-details-title">Root Cause:</div>
                          <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text)' }}>
                            {item.cause}
                          </p>
                        </div>

                        {/* MDN specifications */}
                        <div className="error-details-section">
                          <div className="error-details-title">Documentation Coordinates:</div>
                          <div style={{ display: 'flex', gap: '1rem' }}>
                            <a href={item.mdnLink} target="_blank" rel="noopener noreferrer" className="spec-link">
                              MDN Web Docs: {item.title} ↗
                            </a>
                            <a href={item.phpLink} target="_blank" rel="noopener noreferrer" className="spec-link">
                              PHP: header() Spec ↗
                            </a>
                          </div>
                        </div>

                        {/* Code fix guide */}
                        <div className="error-details-section">
                          <div className="error-details-title">Reference Resolution:</div>
                          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 0.25rem 0' }}>
                            Apply this native header logic on your server backend script to grant authorization:
                          </p>
                          <pre className="dictionary-code-block green">
                            <code>{item.codeFix}</code>
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border)', borderRadius: '8px' }}>
              <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem', color: '#fff' }}>💡 Student Self-Check Checklist</h3>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.6' }}>
                <li>Did you verify that the PHP development server is running and bound to port <code>8000</code> or your LAN IP?</li>
                <li>Is the React dev server running on port <code>5173</code>?</li>
                <li>Is the protocol (<code>http://</code> vs <code>https://</code>) matching exactly?</li>
                <li>Did you intercept the browser's initial <code>OPTIONS</code> request before processing headers?</li>
              </ul>
            </div>

          </div>

        </div>
      </main>

      {/* Footer copyright */}
      <footer className="footer-text">
        TLA 1 Lab Environment Mockup • Created for Computer Science Decoupled Web Applications Lab
      </footer>
    </>
  );
}

<?php
/**
 * TLA 1: Decoupled PHP Telemetry Endpoint
 * Course Module: Web Systems Architecture
 * 
 * -------------------------------------------------------------------------
 * INSTRUCTIONS FOR STUDENTS:
 * 1. Start this PHP server locally by running:
 *    php -S 0.0.0.0:8000 -t api
 *    (Binding to 0.0.0.0 makes the server accessible across your local LAN network).
 * 
 * 2. Initially, accessing this API from your React app (running on port 5173)
 *    will fail due to CORS security policies in the browser.
 * 
 * 3. Use the "Error Dictionary Lookup Sheet" and MDN Web Docs to identify
 *    the exact native PHP header commands needed.
 * 
 * 4. Add your researched PHP code in the "CORS PROVISIONING ZONE" below.
 * -------------------------------------------------------------------------
 */

// ==========================================
// START: CORS PROVISIONING ZONE
// ==========================================

// [STUDENT TASK] Locate, write, and test the native PHP commands to:
// 1. Allow access from your React frontend origin (e.g. http://localhost:5173 or LAN IP)
// 2. Allow necessary HTTP methods (GET, POST, OPTIONS, etc.)
// 3. Handle the preflight OPTIONS request if custom headers are sent.
//
// Example syntax:
// header("Access-Control-Allow-Origin: http://localhost:5173");
// ...

// ==========================================
// END: CORS PROVISIONING ZONE
// ==========================================


// Set response header to JSON format
header('Content-Type: application/json');

// Mock data representing Orbiting Satellite Telemetry
$telemetry = [
    "status" => "nominal",
    "timestamp" => time(),
    "server_details" => [
        "php_version" => PHP_VERSION,
        "server_software" => $_SERVER['SERVER_SOFTWARE'] ?? 'PHP Development Server',
        "request_origin" => $_SERVER['HTTP_ORIGIN'] ?? 'none',
        "request_method" => $_SERVER['REQUEST_METHOD'] ?? 'GET',
    ],
    "satellite_metrics" => [
        "node_id" => "ORION-NODE-7",
        "orbit_altitude_km" => 421.6,
        "velocity_km_s" => 7.66,
        "signal_strength_dbm" => -68,
        "thermal_cpu_c" => 38.4,
        "battery_charge_percent" => 94.2
    ],
    "subsystems" => [
        [
            "name" => "Telemetry Stream",
            "status" => "nominal",
            "load_percent" => 14,
            "description" => "Real-time coordinate transmission active"
        ],
        [
            "name" => "Solar Arrays",
            "status" => "nominal",
            "load_percent" => 42,
            "description" => "Sun tracking mode engaged, generating 14.2 kW"
        ],
        [
            "name" => "Atmospheric Sensor",
            "status" => "degraded",
            "load_percent" => 85,
            "description" => "Calibration drifts detected, scheduling self-test"
        ],
        [
            "name" => "Ion Thrusters",
            "status" => "standby",
            "load_percent" => 0,
            "description" => "Orbital correction idle"
        ]
    ],
    "logs" => [
        "[" . date('H:i:s', time() - 300) . "] Handshake initiated with tracking station Alpha",
        "[" . date('H:i:s', time() - 180) . "] Solar array charge rate stabilized at 98.4%",
        "[" . date('H:i:s', time() - 45) . "] Sensor calibration deviation threshold exceeded (0.43%)",
        "[" . date('H:i:s', time()) . "] Telemetry data package compiled and prepared for dispatch"
    ]
];

// Return response payload as JSON string
echo json_encode($telemetry);

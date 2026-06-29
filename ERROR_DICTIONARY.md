# TLA 1: Decoupled Pipeline CORS Error Dictionary
**Course Module:** Web Systems Architecture & Decoupled Provisioning
**Activity Category:** Discovery Activities & Application and Transfer

This dictionary serves as your troubleshooting scaffolding. When your React frontend (on port `5173`) attempts to retrieve telemetry data from your PHP server (running on port `8000` or a LAN IP) and fails, the browser console will print a red CORS error. Use the exact text of the error to locate its description, reference the official specs, and write the native PHP `header()` commands to resolve it.

---

## 1. Missing Access-Control-Allow-Origin Header

### ❌ Browser Console Error Text
```text
Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource. If an opaque response serves your needs, set the request's mode to 'no-cors' to fetch the resource with CORS disabled.
```

### 🔍 Diagnostic Root Cause
The PHP server successfully received the request and sent back JSON data. However, the PHP script did not include the `Access-Control-Allow-Origin` header in the HTTP response. Because the origins differ (`localhost:5173` vs. `192.168.1.100:8000`), the browser prevents the React script from reading the response payload for security reasons.

### 📚 Official Spec & Reference Coordinates
- **MDN Web Docs:** [Access-Control-Allow-Origin](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Origin)
- **PHP Manual:** [header() Function](https://www.php.net/manual/en/function.header.php)

### 💡 Lab Resolution Code (Native PHP)
Add the following line to the top of your `api/index.php` (before outputting any body content):
```php
header("Access-Control-Allow-Origin: http://localhost:5173");
```
*Note: If testing on a LAN network, make sure to replace `http://localhost:5173` with the exact IP and port your React app is running on.*

---

## 2. Disallowed Origin (Mismatch)

### ❌ Browser Console Error Text
```text
Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: The 'Access-Control-Allow-Origin' header has a value 'http://example.com' that is not equal to the supplied origin.
```

### 🔍 Diagnostic Root Cause
The PHP server sent the `Access-Control-Allow-Origin` header, but it allowed a specific origin (e.g., `http://example.com`) that does not match the React frontend's origin (`http://localhost:5173`). 

### 📚 Official Spec & Reference Coordinates
- **MDN Web Docs:** [CORS Origins](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)

### 💡 Lab Resolution Code (Native PHP)
Modify your header in PHP to match your current React client origin:
```php
header("Access-Control-Allow-Origin: http://localhost:5173");
```
Or dynamically match the incoming request's origin (useful for testing on multiple LAN devices):
```php
if (isset($_SERVER['HTTP_ORIGIN'])) {
    header("Access-Control-Allow-Origin: " . $_SERVER['HTTP_ORIGIN']);
}
```

---

## 3. Preflight OPTIONS Request Blocked

### ❌ Browser Console Error Text
```text
Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: Response to preflight request doesn't pass access control check: It does not have HTTP ok status.
```

### 🔍 Diagnostic Root Cause
When the React frontend performs certain operations (such as setting custom headers like `Content-Type: application/json` or using non-simple HTTP methods), the browser automatically sends a preflight `OPTIONS` request before making the actual request. The PHP server received an `OPTIONS` request but did not return a successful HTTP status code (like `200 OK`) and did not send the CORS headers back for the preflight request.

### 📚 Official Spec & Reference Coordinates
- **MDN Web Docs:** [Preflight Request](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS#preflighted_requests)

### 💡 Lab Resolution Code (Native PHP)
Intercept the `OPTIONS` request method at the very start of your PHP script, respond with the CORS headers, and terminate immediately with a `200 OK` status:
```php
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header("Access-Control-Allow-Origin: http://localhost:5173");
    header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
    header("Access-Control-Allow-Headers: Content-Type, Authorization");
    header("HTTP/1.1 200 OK");
    exit();
}
```

---

## 4. Disallowed HTTP Method

### ❌ Browser Console Error Text
```text
Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: Method POST is not allowed by Access-Control-Allow-Methods in preflight response.
```

### 🔍 Diagnostic Root Cause
The React frontend attempted to use an HTTP method (e.g. `POST`, `PUT`, `DELETE`) that the PHP server did not explicitly whitelist in its preflight CORS handshake response.

### 📚 Official Spec & Reference Coordinates
- **MDN Web Docs:** [Access-Control-Allow-Methods](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Methods)

### 💡 Lab Resolution Code (Native PHP)
Define the allowed HTTP methods in PHP:
```php
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
```

---

## 5. Wildcard and Credentials Conflict

### ❌ Browser Console Error Text
```text
Access to fetch at 'http://192.168.1.100:8000/index.php' from origin 'http://localhost:5173' has been blocked by CORS policy: The value of the 'Access-Control-Allow-Origin' header in the response must not be the wildcard '*' when the request's credentials mode is 'include'.
```

### 🔍 Diagnostic Root Cause
The React app set `credentials: 'include'` (which is standard when transferring cookies or authorization headers). Under CORS specifications, when cookies or credentials are included, the server's `Access-Control-Allow-Origin` cannot be the wildcard `*`. It must be an explicit origin domain, and the server must return `Access-Control-Allow-Credentials: true`.

### 📚 Official Spec & Reference Coordinates
- **MDN Web Docs:** [Access-Control-Allow-Credentials](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Credentials)

### 💡 Lab Resolution Code (Native PHP)
Instead of returning a wildcard, output the explicit client origin and set the credentials header to `true`:
```php
header("Access-Control-Allow-Origin: http://localhost:5173");
header("Access-Control-Allow-Credentials: true");
```

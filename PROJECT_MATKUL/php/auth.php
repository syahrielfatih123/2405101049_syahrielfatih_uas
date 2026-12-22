<?php
declare(strict_types=1);

/**
 * Endpoint Autentikasi Admin
 * GET  php/auth.php?action=check
 * POST php/auth.php (action: login | logout)
 */

require_once __DIR__ . '/config.php';

$pdo = getPDO();
startSecureSession();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$body = $method === 'POST' ? array_merge($_POST, readJsonInput()) : [];
$action = $_GET['action'] ?? ($body['action'] ?? ($method === 'GET' ? 'check' : 'login'));

if ($method === 'GET' && $action === 'check') {
    $admin = getSessionAdmin($pdo);
    sendJson([
        'ok' => true,
        'backend' => 'php-mysql',
        'authenticated' => $admin !== null,
        'admin' => $admin,
    ]);
}

if ($method === 'POST' && $action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }
    session_destroy();
    sendJson(['ok' => true, 'authenticated' => false]);
}

if ($method === 'POST' && $action === 'login') {
    $username = trim((string) ($body['username'] ?? ''));
    $password = (string) ($body['password'] ?? '');

    if ($username === '' || $password === '') {
        sendError('Username dan password wajib diisi.', 400);
    }

    $stmt = $pdo->prepare(
        'SELECT id, username, nama_lengkap, password_hash, role FROM admins WHERE username = ? AND aktif = 1 LIMIT 1'
    );
    $stmt->execute([$username]);
    $row = $stmt->fetch();

    $valid = false;
    if ($row) {
        $storedHash = (string) $row['password_hash'];
        if (str_starts_with($storedHash, '$2y$') || str_starts_with($storedHash, '$argon2')) {
            $valid = password_verify($password, $storedHash);
        } else {
            $valid = hash_equals(strtolower($storedHash), hash('sha256', $password));
        }
    }

    if (!$valid) {
        sendError('Username atau password salah.', 401);
    }

    session_regenerate_id(true);
    $_SESSION['admin_id'] = (int) $row['id'];

    sendJson([
        'ok' => true,
        'admin' => [
            'id' => (int) $row['id'],
            'username' => $row['username'],
            'nama_lengkap' => $row['nama_lengkap'],
            'role' => $row['role'],
        ],
    ]);
}

sendError('Metode atau aksi tidak dikenali.', 405);

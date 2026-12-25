<?php
function startAdminSession()
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    $cookieParams = session_get_cookie_params();
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => $cookieParams['path'],
        'domain' => $cookieParams['domain'],
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'httponly' => true,
        'samesite' => 'Strict'
    ]);
    session_start();
}

function adminIsLocalRequest()
{
    return isset($_SERVER['REMOTE_ADDR']) && in_array($_SERVER['REMOTE_ADDR'], ['127.0.0.1', '::1'], true);
}

function adminCredentialsConfigured()
{
    return getenv('QCM_ADMIN_USER') !== false
        && getenv('QCM_ADMIN_USER') !== ''
        && getenv('QCM_ADMIN_PASSWORD_HASH') !== false
        && getenv('QCM_ADMIN_PASSWORD_HASH') !== '';
}

function adminIsAuthenticated()
{
    if (empty($_SESSION['admin_authenticated'])) {
        return false;
    }
    if (!isset($_SESSION['admin_last_activity']) || time() - $_SESSION['admin_last_activity'] > 7200) {
        unset($_SESSION['admin_authenticated'], $_SESSION['admin_user'], $_SESSION['admin_last_activity']);
        $_SESSION['admin_csrf_token'] = bin2hex(random_bytes(32));
        return false;
    }
    $_SESSION['admin_last_activity'] = time();
    return true;
}

function adminLogin($username, $password)
{
    if (!adminCredentialsConfigured()
        || !is_string($username)
        || !is_string($password)
        || !hash_equals((string)getenv('QCM_ADMIN_USER'), $username)
        || !password_verify($password, (string)getenv('QCM_ADMIN_PASSWORD_HASH'))) {
        return false;
    }

    session_regenerate_id(true);
    $_SESSION['admin_authenticated'] = true;
    $_SESSION['admin_user'] = $username;
    $_SESSION['admin_last_activity'] = time();
    $_SESSION['admin_csrf_token'] = bin2hex(random_bytes(32));
    return true;
}

function adminLogout()
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
}

function adminCsrfToken()
{
    if (empty($_SESSION['admin_csrf_token'])) {
        $_SESSION['admin_csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['admin_csrf_token'];
}

function adminVerifyCsrfToken($token)
{
    return is_string($token)
        && isset($_SESSION['admin_csrf_token'])
        && hash_equals($_SESSION['admin_csrf_token'], $token);
}
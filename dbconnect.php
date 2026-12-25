<?php
$user = getenv('QCM_DB_USER') !== false ? getenv('QCM_DB_USER') : 'root';
$pass = getenv('QCM_DB_PASSWORD') !== false ? getenv('QCM_DB_PASSWORD') : '';
$base = getenv('QCM_DB_NAME') !== false ? getenv('QCM_DB_NAME') : 'qcm_answers';
$host = getenv('QCM_DB_HOST') !== false ? getenv('QCM_DB_HOST') : '127.0.0.1';

try {
  $dbh = new PDO("mysql:dbname={$base};host=$host", 
  $user, $pass, 
  [
    PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4",
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_EMULATE_PREPARES => false
  ]);
} catch (PDOException $e) {
  error_log('Connexion à la base de données impossible : ' . $e->getMessage());
  http_response_code(503);
  if (isset($_SERVER['SCRIPT_NAME']) && basename($_SERVER['SCRIPT_NAME']) === 'adminindex.php') {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['isok' => false, 'error' => 'Le service de données est temporairement indisponible.']);
  } else {
    echo 'Le service de données est temporairement indisponible.';
  }
  exit();
}
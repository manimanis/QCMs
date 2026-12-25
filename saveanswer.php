<?php
require_once 'dbconnect.php';
header('Content-Type: application/json; charset=utf-8');
/*
nom_prenom	"Mohamed Anis MANI"
questions_count	"10"
classe	"2TI"
description	"Structures itératives"
q1	"1A"
q2	"2A"
q3	"3A"
q4	"4A"
q5	"5B"
q6	"6C"
q7	"7D"
q8	"8C"
q9	"9B"
q10	"10B"
REMOTE_ADDR	"127.0.0.1"
AT_TIME	"2022-02-12 17:55:55"
*/
$fields = ["nom_prenom", "questions_count", "qcm_id"];
$errors = [];
foreach ($fields as $field) {
    if (!isset($_POST[$field])) {
        $errors[] = "'$field' est requis.";
    }
}
if (count($errors)) {
    echo json_encode(["isok" => false, "errors" => $errors]);
    exit();
}

$name = $_POST['nom_prenom'];
$questionCount = is_scalar($_POST['questions_count']) ? filter_var((string) $_POST['questions_count'], FILTER_VALIDATE_INT) : false;
$qcmId = is_scalar($_POST['qcm_id']) ? filter_var((string) $_POST['qcm_id'], FILTER_VALIDATE_INT) : false;
if (!is_string($name) || trim($name) === '' || strlen(trim($name)) > 255) {
    $errors[] = "'nom_prenom' doit contenir un nom.";
}
if ($questionCount === false || $questionCount < 1 || $questionCount > 50) {
    $errors[] = "'questions_count' doit être compris entre 1 et 50.";
}
if ($qcmId === false || $qcmId < 1) {
    $errors[] = "'qcm_id' doit être un entier positif.";
}
if (count($errors)) {
    echo json_encode(["isok" => false, "errors" => $errors]);
    exit();
}

$dbh->beginTransaction();
$stmt = $dbh->prepare("SELECT nbr_questions FROM qcms WHERE id = :qcm_id FOR UPDATE");
$stmt->execute([':qcm_id' => $qcmId]);
$qcm = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$qcm) {
    $dbh->rollBack();
    $errors[] = "QCM introuvable.";
    echo json_encode(["isok" => false, "errors" => $errors]);
    exit();
}
if ($questionCount !== (int) $qcm['nbr_questions']) {
    $errors[] = "Le nombre de questions ne correspond pas au QCM.";
}

$reponse = "";
for ($i = 1; $i <= $questionCount; $i++) {
    $field = "q{$i}";
    if (!isset($_POST[$field]) || !is_string($_POST[$field]) || trim($_POST[$field]) === '') {
        $errors[] = "La réponse à la question {$field} est requise.";
    } else {
        $reponse .= $_POST[$field];
    }
}
if (count($errors)) {
    $dbh->rollBack();
    echo json_encode(["isok" => false, "errors" => $errors]);
    exit();
}

$stmt = $dbh->prepare("INSERT INTO answers (qcm_id, nom_prenom, date_rep, ip_addr, reponse) 
                       VALUES (:qcm_id, :nom_prenom, :date_rep, :ip_addr, :reponse)");
$data = [
    ':qcm_id'=> $qcmId,
    ':nom_prenom' => trim($name),
    ':date_rep' => date("Y-m-d H:i:s"),
    ':ip_addr' => $_SERVER['REMOTE_ADDR'] ?? '',
    ':reponse' => $reponse
];

try {
    $stmt->execute($data);
    $dbh->commit();
    echo json_encode(["isok" => true]);
} catch (Throwable $error) {
    if ($dbh->inTransaction()) {
        $dbh->rollBack();
    }
    error_log('Échec de l’enregistrement d’une réponse : ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(["isok" => false, "errors" => ["La réponse n'a pas pu être enregistrée."]]);
}

<?php
require_once __DIR__ . '/../dbconnect.php';
require_once __DIR__ . '/../db/qcm_validation.php';

$stmt = $dbh->query('SELECT id, classe, titre, `description`, nbr_questions, questions, reponses FROM qcms ORDER BY id');
$invalidQcms = [];
foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $qcm) {
    try {
        validateAndNormalizeQcm([
            'classe' => $qcm['classe'],
            'titre' => $qcm['titre'],
            'description' => $qcm['description'],
            'nbr_questions' => (string)$qcm['nbr_questions'],
            'questions' => $qcm['questions'],
            'reponses' => $qcm['reponses']
        ]);
    } catch (InvalidArgumentException $error) {
        $invalidQcms[] = 'QCM ' . $qcm['id'] . ' : ' . $error->getMessage();
    }
}

if (count($invalidQcms) > 0) {
    fwrite(STDERR, implode(PHP_EOL, $invalidQcms) . PHP_EOL);
    exit(1);
}

fwrite(STDOUT, 'Tous les QCM existants respectent les règles de validation.' . PHP_EOL);
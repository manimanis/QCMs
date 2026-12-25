<?php
require_once 'admin_auth.php';
startAdminSession();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function adminJsonResponse(array $data, $status = 200)
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit();
}

function requestString(array $source, $field, $required = true)
{
    if (!isset($source[$field]) || !is_string($source[$field])) {
        if ($required) {
            throw new InvalidArgumentException("Le champ « {$field} » est manquant ou invalide.");
        }
        return null;
    }
    return $source[$field];
}

function requestId(array $source, $field)
{
    $value = requestString($source, $field);
    if (!ctype_digit($value) || (int)$value < 1) {
        throw new InvalidArgumentException("L’identifiant « {$field} » est invalide.");
    }
    return (int)$value;
}

if (!adminIsLocalRequest()) {
    adminJsonResponse(['isok' => false, 'error' => 'Administration accessible uniquement depuis le serveur local.'], 403);
}
if (!adminIsAuthenticated()) {
    adminJsonResponse(['isok' => false, 'error' => 'Authentification requise.'], 401);
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : '';
if (!in_array($method, ['GET', 'POST'], true)) {
    adminJsonResponse(['isok' => false, 'error' => 'Méthode non autorisée.'], 405);
}
if ($method === 'POST' && !adminVerifyCsrfToken(isset($_POST['csrf_token']) ? $_POST['csrf_token'] : null)) {
    adminJsonResponse(['isok' => false, 'error' => 'Jeton CSRF manquant ou invalide. Rechargez la page.'], 403);
}

require_once 'dbconnect.php';
require_once 'db/eleves.php';
require_once 'db/qcms.php';
require_once 'db/answers.php';

$source = $method === 'GET' ? $_GET : $_POST;

try {
    $op = requestString($source, 'op');
    if ($method === 'GET' && $op === 'classes') {
        adminJsonResponse(['isok' => true, 'classes' => listClasses($dbh)]);
    }
    if ($method === 'GET' && $op === 'qcms') {
        $classe = trim(requestString($_GET, 'classe'));
        if ($classe === '' || qcmTextLength($classe) > 16) {
            throw new InvalidArgumentException('La classe est invalide.');
        }
        adminJsonResponse(['isok' => true, 'qcms' => listQcmsAndContent($dbh, $classe)]);
    }
    if ($method === 'GET' && $op === 'single_qcm') {
        $answer = getAnswerById($dbh, requestId($_GET, 'ans_id'));
        if (!$answer) {
            adminJsonResponse(['isok' => false, 'error' => 'Réponse introuvable.'], 404);
        }
        $qcm = getQcmById($dbh, (int)$answer['qcm_id']);
        if (!$qcm) {
            adminJsonResponse(['isok' => false, 'error' => 'QCM associé introuvable.'], 404);
        }
        adminJsonResponse(['isok' => true, 'qcm' => $qcm, 'answer' => $answer]);
    }
    if ($method === 'GET' && $op === 'qcmsTitles') {
        $classe = trim(requestString($_GET, 'classe'));
        if ($classe === '' || qcmTextLength($classe) > 16) {
            throw new InvalidArgumentException('La classe est invalide.');
        }
        adminJsonResponse(['isok' => true, 'qcmsTitles' => listQcmsTitles($dbh, $classe)]);
    }
    if ($method === 'GET' && $op === 'qcmsAnswers') {
        $qcmId = requestId($_GET, 'id');
        $dateDeb = isset($_GET['dateDeb']) && is_string($_GET['dateDeb']) ? $_GET['dateDeb'] : '2000-01-01';
        $dateFin = isset($_GET['dateFin']) && is_string($_GET['dateFin']) ? $_GET['dateFin'] : '9999-12-31';
        foreach ([$dateDeb, $dateFin] as $date) {
            $parsedDate = DateTime::createFromFormat('!Y-m-d', $date);
            if (!$parsedDate || $parsedDate->format('Y-m-d') !== $date) {
                throw new InvalidArgumentException('La plage de dates est invalide.');
            }
        }
        $qcm = getQcmById($dbh, $qcmId);
        if (!$qcm) {
            adminJsonResponse(['isok' => false, 'error' => 'QCM introuvable.'], 404);
        }
        unset($qcm['questions']);
        adminJsonResponse(['isok' => true, 'qcmsAnswers' => listAnswers($dbh, $qcmId, $dateDeb, $dateFin), 'qcm' => $qcm]);
    }
    if ($method === 'POST' && $op === 'insertQcm') {
        $qcm = validateAndNormalizeQcm($_POST);
        $id = insertQcm($dbh, $qcm['classe'], $qcm['titre'], $qcm['description'], $qcm['nbr_questions'], $qcm['questions'], $qcm['reponses']);
        if ($id == -1) {
            adminJsonResponse(['isok' => false, 'error' => 'Le QCM n’a pas pu être enregistré.'], 500);
        }
        adminJsonResponse(['isok' => true, 'id' => $id]);
    }
    if ($method === 'POST' && $op === 'updateQcm') {
        $qcm = validateAndNormalizeQcm($_POST, true);
        if (!getQcmById($dbh, $qcm['id'])) {
            adminJsonResponse(['isok' => false, 'error' => 'QCM introuvable.'], 404);
        }
        $isok = updateQcm($dbh, $qcm['id'], $qcm['classe'], $qcm['titre'], $qcm['description'], $qcm['nbr_questions'], $qcm['questions'], $qcm['reponses']);
        adminJsonResponse(['isok' => $isok, 'error' => $isok ? null : 'Le QCM n’a pas pu être modifié.'], $isok ? 200 : 500);
    }
    if ($method === 'POST' && $op === 'insertQcms') {
        $rawQcms = requestString($_POST, 'qcms');
        if (strlen($rawQcms) > 2097152) {
            throw new InvalidArgumentException('Le lot à importer est trop volumineux.');
        }
        $batch = json_decode($rawQcms, true);
        if (json_last_error() !== JSON_ERROR_NONE || !is_array($batch) || count($batch) < 1 || count($batch) > 100
            || array_keys($batch) !== range(0, count($batch) - 1)) {
            throw new InvalidArgumentException('Le lot doit contenir de 1 à 100 QCM valides.');
        }
        $normalizedBatch = [];
        foreach ($batch as $qcmInput) {
            if (!is_array($qcmInput)) {
                throw new InvalidArgumentException('Le lot contient un QCM mal formé.');
            }
            $normalizedBatch[] = validateAndNormalizeQcm($qcmInput);
        }

        $dbh->beginTransaction();
        try {
            $ids = [];
            foreach ($normalizedBatch as $qcm) {
                $id = insertQcm($dbh, $qcm['classe'], $qcm['titre'], $qcm['description'], $qcm['nbr_questions'], $qcm['questions'], $qcm['reponses']);
                if ($id == -1) {
                    throw new RuntimeException('Échec de l’insertion du lot.');
                }
                $ids[] = $id;
            }
            $dbh->commit();
        } catch (Throwable $error) {
            if ($dbh->inTransaction()) {
                $dbh->rollBack();
            }
            throw $error;
        }
        adminJsonResponse(['isok' => true, 'ids' => $ids]);
    }
    if ($method === 'POST' && $op === 'deleteQcm') {
        $id = requestId($_POST, 'id');
        $dbh->beginTransaction();
        try {
            $qcmLock = $dbh->prepare('SELECT id FROM qcms WHERE id = :id FOR UPDATE');
            $qcmLock->execute([':id' => $id]);
            if (!$qcmLock->fetch(PDO::FETCH_ASSOC)) {
                $dbh->rollBack();
                adminJsonResponse(['isok' => false, 'error' => 'QCM introuvable.'], 404);
            }
            $answerCheck = $dbh->prepare('SELECT COUNT(*) FROM answers WHERE qcm_id = :id');
            $answerCheck->execute([':id' => $id]);
            if ((int)$answerCheck->fetchColumn() > 0) {
                $dbh->rollBack();
                adminJsonResponse(['isok' => false, 'error' => 'Suppression refusée : ce QCM possède déjà des réponses.'], 409);
            }
            $isok = deleteQcm($dbh, $id);
            if (!$isok) {
                throw new RuntimeException('Échec de suppression du QCM.');
            }
            $dbh->commit();
        } catch (Throwable $error) {
            if ($dbh->inTransaction()) {
                $dbh->rollBack();
            }
            throw $error;
        }
        adminJsonResponse(['isok' => $isok, 'error' => $isok ? null : 'Suppression refusée ou impossible.'], $isok ? 200 : 409);
    }
    if ($method === 'GET' && $op === 'eleves') {
        $classe = trim(requestString($_GET, 'classe'));
        if ($classe === '' || qcmTextLength($classe) > 16) {
            throw new InvalidArgumentException('La classe est invalide.');
        }
        adminJsonResponse(['isok' => true, 'eleves' => listEleves($dbh, $classe)]);
    }
    if ($method === 'POST' && $op === 'insertEleve') {
        $classe = trim(requestString($_POST, 'classe'));
        $eleve = trim(requestString($_POST, 'nom_prenom'));
        if ($classe === '' || qcmTextLength($classe) > 16 || $eleve === '' || qcmTextLength($eleve) > 255) {
            throw new InvalidArgumentException('La classe ou le nom de l’élève est invalide.');
        }
        $id = insertEleve($dbh, $eleve, $classe);
        adminJsonResponse(['isok' => $id != -1, 'id' => $id], $id != -1 ? 200 : 500);
    }
    if ($method === 'POST' && $op === 'updateEleve') {
        $id = requestId($_POST, 'id');
        $classe = trim(requestString($_POST, 'classe'));
        $eleve = trim(requestString($_POST, 'nom_prenom'));
        if ($classe === '' || qcmTextLength($classe) > 16 || $eleve === '' || qcmTextLength($eleve) > 255) {
            throw new InvalidArgumentException('La classe ou le nom de l’élève est invalide.');
        }
        $isok = updateEleve($dbh, $id, $eleve, $classe);
        adminJsonResponse(['isok' => $isok, 'error' => $isok ? null : 'L’élève n’a pas pu être modifié.'], $isok ? 200 : 500);
    }
    if ($method === 'POST' && $op === 'deleteEleve') {
        $isok = deleteEleve($dbh, requestId($_POST, 'id'));
        adminJsonResponse(['isok' => $isok, 'error' => $isok ? null : 'L’élève n’a pas pu être supprimé.'], $isok ? 200 : 404);
    }
    if ($method === 'POST' && $op === 'insertClasse') {
        $classe = trim(requestString($_POST, 'classe'));
        $rawEleves = requestString($_POST, 'eleves');
        if ($classe === '' || qcmTextLength($classe) > 16 || strlen($rawEleves) > 100000) {
            throw new InvalidArgumentException('La classe est invalide ou la liste est trop volumineuse.');
        }
        $eleves = array_values(array_filter(array_map('trim', preg_split('/\r\n|\n|\r/', $rawEleves)), function ($name) {
            return $name !== '';
        }));
        if (count($eleves) < 1 || count($eleves) > 500) {
            throw new InvalidArgumentException('La liste doit contenir de 1 à 500 élèves.');
        }
        foreach ($eleves as $eleve) {
            if (qcmTextLength($eleve) > 255) {
                throw new InvalidArgumentException('Un nom d’élève dépasse 255 caractères.');
            }
        }
        $dbh->beginTransaction();
        try {
            $ids = insertEleves($dbh, $eleves, $classe);
            if (count($ids) !== count($eleves)) {
                throw new RuntimeException('Échec de l’insertion de la classe.');
            }
            $dbh->commit();
        } catch (Throwable $error) {
            if ($dbh->inTransaction()) {
                $dbh->rollBack();
            }
            throw $error;
        }
        adminJsonResponse(['isok' => true, 'ids' => $ids]);
    }

    adminJsonResponse(['isok' => false, 'error' => 'Opération inconnue ou méthode incorrecte.'], 400);
} catch (InvalidArgumentException $error) {
    adminJsonResponse(['isok' => false, 'error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('Erreur adminindex: ' . $error->getMessage());
    adminJsonResponse(['isok' => false, 'error' => 'Une erreur interne a empêché cette opération.'], 500);
}

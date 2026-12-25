<?php
require_once __DIR__ . '/../db/qcm_validation.php';
require_once __DIR__ . '/../admin_auth.php';

function assertAdminTest($condition, $message)
{
    if (!$condition) {
        fwrite(STDERR, "Échec : {$message}\n");
        exit(1);
    }
}

function assertInvalidQcm(array $input, $message)
{
    try {
        validateAndNormalizeQcm($input);
    } catch (InvalidArgumentException $error) {
        return;
    }
    assertAdminTest(false, $message);
}

$input = [
    'classe' => '2TI',
    'titre' => 'QCM de test',
    'description' => '<p onclick="alert(1)">Présentation<script>alert(2)</script></p>',
    'nbr_questions' => '2',
    'questions' => json_encode([
        [
            'enonce' => '<p>Question <strong>une</strong></p>',
            'is_single' => true,
            'propositions' => ['Réponse A', 'Réponse B']
        ],
        [
            'enonce' => '<p>Question deux</p>',
            'is_single' => false,
            'propositions' => ['Choix A', 'Choix B']
        ]
    ], JSON_UNESCAPED_UNICODE),
    'reponses' => '1A2A2B'
];

$normalized = validateAndNormalizeQcm($input);
$cleanDescription = $normalized['description'];
$cleanQuestions = json_decode($normalized['questions'], true);
assertAdminTest(strpos($cleanDescription, 'onclick') === false && stripos($cleanDescription, '<script') === false, 'le HTML dangereux de la description doit être supprimé');
assertAdminTest(strpos($cleanQuestions[0]['enonce'], '<strong>une</strong>') !== false, 'la mise en forme autorisée doit être conservée');
assertAdminTest($normalized['nbr_questions'] === 2, 'le nombre de questions normalisé doit correspondre au JSON');

$wrongCount = $input;
$wrongCount['nbr_questions'] = '3';
assertInvalidQcm($wrongCount, 'un nombre de questions incohérent doit être refusé');

$wrongAnswer = $input;
$wrongAnswer['reponses'] = '1C2A2B';
assertInvalidQcm($wrongAnswer, 'une proposition absente doit être refusée');

$missingAnswer = $input;
$missingAnswer['reponses'] = '1A';
assertInvalidQcm($missingAnswer, 'toute question doit avoir une réponse correcte');

$invalidHtml = sanitizeQcmHtml('<img src=x onerror=alert(1)><a href="javascript:alert(1)" style="color:red">Lien</a>');
assertAdminTest(stripos($invalidHtml, '<img') === false && stripos($invalidHtml, 'javascript:') === false && stripos($invalidHtml, 'onerror') === false, 'les balises et URL dangereuses doivent être supprimées');

$_SESSION = ['admin_csrf_token' => str_repeat('a', 64)];
assertAdminTest(adminVerifyCsrfToken(str_repeat('a', 64)), 'le jeton CSRF exact doit être accepté');
assertAdminTest(!adminVerifyCsrfToken(str_repeat('b', 64)), 'un jeton CSRF incorrect doit être refusé');

startAdminSession();
putenv('QCM_ADMIN_USER=test-admin');
putenv('QCM_ADMIN_PASSWORD_HASH=' . password_hash('mot-de-passe-de-test', PASSWORD_DEFAULT));
$_SESSION = [];
assertAdminTest(!adminLogin('test-admin', 'incorrect'), 'un mot de passe incorrect doit être refusé');
assertAdminTest(adminLogin('test-admin', 'mot-de-passe-de-test'), 'les identifiants configurés doivent être acceptés');
assertAdminTest(adminIsAuthenticated(), 'une connexion réussie doit créer une session authentifiée');
$_SESSION['admin_last_activity'] = time() - 7201;
assertAdminTest(!adminIsAuthenticated(), 'une session inactive depuis deux heures doit expirer');
adminLogout();
putenv('QCM_ADMIN_USER');
putenv('QCM_ADMIN_PASSWORD_HASH');

fwrite(STDOUT, "Tests de validation administrative réussis.\n");
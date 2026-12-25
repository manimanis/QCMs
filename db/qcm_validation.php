<?php
function qcmTextLength($value)
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($value, 'UTF-8');
    }
    if (preg_match_all('/./us', $value, $matches) !== false) {
        return count($matches[0]);
    }
    return strlen($value);
}

function qcmSafeHref($href)
{
    $href = trim(html_entity_decode($href, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    if ($href === '' || preg_match('/[\x00-\x20\x7f]/', $href)) {
        return false;
    }

    if (preg_match('/^(https?:\/\/|mailto:)/i', $href)) {
        $parts = parse_url($href);
        return $parts !== false && isset($parts['scheme'])
            && in_array(strtolower($parts['scheme']), ['http', 'https', 'mailto'], true);
    }

    return $href[0] === '#'
        || $href[0] === '?'
        || ($href[0] === '/' && substr($href, 0, 2) !== '//');
}

function qcmSanitizeNode($node, DOMDocument $document)
{
    if ($node->nodeType === XML_COMMENT_NODE) {
        $node->parentNode->removeChild($node);
        return;
    }
    if ($node->nodeType !== XML_ELEMENT_NODE) {
        return;
    }

    $tag = strtolower($node->nodeName);
    if (in_array($tag, ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript'], true)) {
        $node->parentNode->removeChild($node);
        return;
    }

    $children = [];
    foreach ($node->childNodes as $child) {
        $children[] = $child;
    }
    foreach ($children as $child) {
        qcmSanitizeNode($child, $document);
    }

    $allowedTags = ['a', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul'];
    if (!in_array($tag, $allowedTags, true)) {
        $parent = $node->parentNode;
        while ($node->firstChild) {
            $parent->insertBefore($node->firstChild, $node);
        }
        $parent->removeChild($node);
        return;
    }

    $attributes = [];
    foreach ($node->attributes as $attribute) {
        $attributes[] = [$attribute->name, $attribute->value];
    }
    foreach ($attributes as [$name, $value]) {
        $name = strtolower($name);
        $keep = false;
        if ($tag === 'a' && $name === 'href' && qcmSafeHref($value)) {
            $keep = true;
        } elseif ($tag === 'a' && $name === 'title') {
            $keep = true;
        } elseif (in_array($tag, ['code', 'pre', 'span'], true) && $name === 'class' && preg_match('/^[a-zA-Z0-9 _-]{1,80}$/', $value)) {
            $keep = true;
        } elseif ($tag === 'a' && $name === 'target' && $value === '_blank') {
            $keep = true;
        }

        if (!$keep) {
            $node->removeAttribute($name);
        }
    }
    if ($tag === 'a' && $node->getAttribute('target') === '_blank') {
        $node->setAttribute('rel', 'noopener noreferrer');
    }
}

function sanitizeQcmHtml($html)
{
    if (!class_exists('DOMDocument')) {
        return htmlspecialchars($html, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    $document = new DOMDocument('1.0', 'UTF-8');
    $previousErrors = libxml_use_internal_errors(true);
    $loaded = $document->loadHTML(
        '<?xml encoding="UTF-8"><div id="qcm-sanitizer-root">' . $html . '</div>',
        LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET
    );
    libxml_clear_errors();
    libxml_use_internal_errors($previousErrors);

    $root = $loaded ? $document->getElementById('qcm-sanitizer-root') : null;
    if (!$root) {
        return htmlspecialchars($html, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    $children = [];
    foreach ($root->childNodes as $child) {
        $children[] = $child;
    }
    foreach ($children as $child) {
        qcmSanitizeNode($child, $document);
    }

    $cleanHtml = '';
    foreach ($root->childNodes as $child) {
        $cleanHtml .= $document->saveHTML($child);
    }
    return $cleanHtml;
}

function validateAndNormalizeQcm(array $input, $requireId = false)
{
    foreach (['classe', 'titre', 'description', 'questions', 'reponses'] as $field) {
        if (!isset($input[$field]) || !is_string($input[$field])) {
            throw new InvalidArgumentException("Le champ « {$field} » est manquant ou invalide.");
        }
    }
    if (!isset($input['nbr_questions']) || (!is_string($input['nbr_questions']) && !is_int($input['nbr_questions']))) {
        throw new InvalidArgumentException('Le nombre de questions est manquant ou invalide.');
    }
    $questionCountInput = (string)$input['nbr_questions'];

    $classe = trim($input['classe']);
    $titre = trim($input['titre']);
    if ($classe === '' || qcmTextLength($classe) > 16) {
        throw new InvalidArgumentException('La classe est obligatoire et limitée à 16 caractères.');
    }
    if ($titre === '' || qcmTextLength($titre) > 255) {
        throw new InvalidArgumentException('Le titre est obligatoire et limité à 255 caractères.');
    }

    $description = sanitizeQcmHtml($input['description']);
    if (qcmTextLength($description) > 1024) {
        throw new InvalidArgumentException('La description dépasse la limite de 1024 caractères.');
    }
    if (strlen($input['questions']) > 1048576) {
        throw new InvalidArgumentException('Le contenu des questions est trop volumineux.');
    }

    $questions = json_decode($input['questions'], true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($questions) || count($questions) < 1 || count($questions) > 50) {
        throw new InvalidArgumentException('Le QCM doit contenir de 1 à 50 questions au format JSON valide.');
    }
    if (!ctype_digit($questionCountInput) || (int)$questionCountInput !== count($questions)) {
        throw new InvalidArgumentException('Le nombre de questions indiqué ne correspond pas au contenu.');
    }
    if (array_keys($questions) !== range(0, count($questions) - 1)) {
        throw new InvalidArgumentException('Les questions doivent former une liste ordonnée.');
    }

    $normalizedQuestions = [];
    foreach ($questions as $index => $question) {
        $number = $index + 1;
        if (!is_array($question)
            || !isset($question['enonce'], $question['is_single'], $question['propositions'])
            || !is_string($question['enonce'])
            || !is_bool($question['is_single'])
            || !is_array($question['propositions'])
            || count($question['propositions']) < 2
            || count($question['propositions']) > 10) {
            throw new InvalidArgumentException("La structure de la question {$number} est invalide.");
        }

        $enonce = sanitizeQcmHtml($question['enonce']);
        if (trim(html_entity_decode(strip_tags($enonce), ENT_QUOTES | ENT_HTML5, 'UTF-8')) === '' || qcmTextLength($enonce) > 10000) {
            throw new InvalidArgumentException("L’énoncé de la question {$number} est vide ou trop long.");
        }

        $propositions = [];
        foreach ($question['propositions'] as $proposalIndex => $proposition) {
            if (!is_string($proposition)) {
                throw new InvalidArgumentException("La proposition " . chr(65 + $proposalIndex) . " de la question {$number} est invalide.");
            }
            $proposition = sanitizeQcmHtml($proposition);
            if (trim(html_entity_decode(strip_tags($proposition), ENT_QUOTES | ENT_HTML5, 'UTF-8')) === '' || qcmTextLength($proposition) > 5000) {
                throw new InvalidArgumentException("La proposition " . chr(65 + $proposalIndex) . " de la question {$number} est vide ou trop longue.");
            }
            $propositions[] = $proposition;
        }

        $normalizedQuestions[] = [
            'enonce' => $enonce,
            'is_single' => $question['is_single'],
            'propositions' => $propositions
        ];
    }

    $answers = $input['reponses'];
    if ($answers === '' || strlen($answers) > 1024 || !preg_match_all('/([1-9][0-9]*)([A-J])/', $answers, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
        throw new InvalidArgumentException('Le corrigé est manquant ou mal formé.');
    }

    $offset = 0;
    $answersByQuestion = array_fill(0, count($normalizedQuestions), []);
    foreach ($matches as $match) {
        $token = $match[0][0];
        $tokenOffset = $match[0][1];
        $questionIndex = (int)$match[1][0] - 1;
        $proposal = $match[2][0];
        if ($tokenOffset !== $offset || $questionIndex < 0 || $questionIndex >= count($normalizedQuestions)) {
            throw new InvalidArgumentException('Le corrigé contient un numéro de question invalide.');
        }
        $offset += strlen($token);
        if (ord($proposal) - 65 >= count($normalizedQuestions[$questionIndex]['propositions'])
            || in_array($proposal, $answersByQuestion[$questionIndex], true)) {
            throw new InvalidArgumentException('Le corrigé contient une proposition invalide ou dupliquée.');
        }
        $answersByQuestion[$questionIndex][] = $proposal;
    }
    if ($offset !== strlen($answers)) {
        throw new InvalidArgumentException('Le corrigé contient des caractères inattendus.');
    }
    foreach ($normalizedQuestions as $index => $question) {
        $answerCount = count($answersByQuestion[$index]);
        if ($answerCount === 0 || ($question['is_single'] && $answerCount !== 1)) {
            throw new InvalidArgumentException('Chaque question doit avoir un corrigé cohérent avec son mode de réponse.');
        }
    }

    $normalized = [
        'classe' => $classe,
        'titre' => $titre,
        'description' => $description,
        'nbr_questions' => count($normalizedQuestions),
        'questions' => json_encode($normalizedQuestions, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        'reponses' => $answers
    ];
    if ($normalized['questions'] === false) {
        throw new InvalidArgumentException('Le contenu du QCM ne peut pas être encodé en JSON.');
    }

    if ($requireId) {
        if (!isset($input['id']) || !is_string($input['id']) || !ctype_digit($input['id']) || (int)$input['id'] < 1) {
            throw new InvalidArgumentException('L’identifiant du QCM est invalide.');
        }
        $normalized['id'] = (int)$input['id'];
    }

    return $normalized;
}
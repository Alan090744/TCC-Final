<?php

declare(strict_types=1);

const CPS_PUBLIC_DIR = __DIR__ . '/public';

function cps_load_env(): array
{
    static $env = null;

    if ($env !== null) {
        return $env;
    }

    $env = [];
    $files = [__DIR__ . '/.env.example', __DIR__ . '/.env'];

    foreach ($files as $file) {
        if (!is_file($file)) {
            continue;
        }

        foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);

            if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
                continue;
            }

            [$key, $value] = explode('=', $line, 2);
            $env[trim($key)] = trim($value);
        }
    }

    foreach ($_ENV as $key => $value) {
        if (is_string($value)) {
            $env[$key] = $value;
        }
    }

    $systemEnv = getenv();
    if (is_array($systemEnv)) {
        foreach ($systemEnv as $key => $value) {
            if (is_string($key) && is_string($value)) {
                $env[$key] = $value;
            }
        }
    }

    return $env;
}

function cps_env(string $key, ?string $default = null): ?string
{
    $env = cps_load_env();
    return $env[$key] ?? $default;
}

function cps_pdo(?string $database = null, bool $root = false): PDO
{
    $host = cps_env('DB_HOST', '127.0.0.1');
    $port = cps_env('DB_PORT', '3306');
    $db = $database ?? cps_env('DB_DATABASE', 'cps_academy');
    $user = $root ? cps_env('DB_ROOT_USERNAME', 'root') : cps_env('DB_USERNAME', 'cps_academy');
    $password = $root ? cps_env('DB_ROOT_PASSWORD', '') : cps_env('DB_PASSWORD', '');
    $dsn = "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4";

    if ($database === '') {
        $dsn = "mysql:host={$host};port={$port};charset=utf8mb4";
    }

    return new PDO($dsn, $user ?? '', $password ?? '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

function cps_json_input(): array
{
    $raw = file_get_contents('php://input');

    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function cps_send_json(mixed $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=UTF-8');

    if ($status !== 204) {
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    exit;
}

function cps_send_html(string $html, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    echo $html;
    exit;
}

function cps_error(string $message, int $status = 400, string $field = 'detail'): void
{
    cps_send_json([$field => $message], $status);
}

function cps_allowed_origins(): array
{
    return array_filter(array_map('trim', explode(',', cps_env('FRONTEND_ORIGINS', 'http://127.0.0.1:5520,http://localhost:5520') ?? '')));
}

function cps_apply_cors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';

    if ($origin !== '' && in_array($origin, cps_allowed_origins(), true)) {
        header("Access-Control-Allow-Origin: {$origin}");
        header('Vary: Origin');
    }

    header('Access-Control-Allow-Credentials: false');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('X-Content-Type-Options: nosniff');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function cps_quote_identifier(string $value): string
{
    return '`' . str_replace('`', '``', $value) . '`';
}

function cps_quote_sql_string(string $value): string
{
    return "'" . str_replace(["\\", "'"], ["\\\\", "\\'"], $value) . "'";
}

function cps_setup_database(): void
{
    $database = cps_env('DB_DATABASE', 'cps_academy') ?? 'cps_academy';
    $username = cps_env('DB_USERNAME', 'cps_academy') ?? 'cps_academy';
    $password = cps_env('DB_PASSWORD', '') ?? '';
    $host = cps_env('DB_HOST', '127.0.0.1') ?? '127.0.0.1';

    $root = cps_pdo('', true);
    $root->exec('CREATE DATABASE IF NOT EXISTS ' . cps_quote_identifier($database) . ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    foreach (array_unique([$host, 'localhost', '%']) as $accountHost) {
        $account = cps_quote_sql_string($username) . '@' . cps_quote_sql_string($accountHost);
        $root->exec('CREATE USER IF NOT EXISTS ' . $account . ' IDENTIFIED BY ' . cps_quote_sql_string($password));
        $root->exec('ALTER USER ' . $account . ' IDENTIFIED BY ' . cps_quote_sql_string($password));
        $root->exec('GRANT ALL PRIVILEGES ON ' . cps_quote_identifier($database) . '.* TO ' . $account);
    }
    $root->exec('FLUSH PRIVILEGES');

    $pdo = cps_pdo($database);

    foreach (cps_schema_statements() as $statement) {
        $pdo->exec($statement);
    }

    cps_seed_demo_data($pdo);
}

function cps_schema_statements(): array
{
    return [
        "CREATE TABLE IF NOT EXISTS users (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(254) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            first_name VARCHAR(150) NOT NULL DEFAULT '',
            last_name VARCHAR(150) NOT NULL DEFAULT '',
            role ENUM('student','teacher') NOT NULL DEFAULT 'student',
            avatar_url VARCHAR(500) NOT NULL DEFAULT '',
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS auth_tokens (
            token CHAR(64) PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS categories (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(80) NOT NULL UNIQUE,
            slug VARCHAR(120) NOT NULL UNIQUE,
            description TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS courses (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            category_id BIGINT UNSIGNED NOT NULL,
            instructor_id BIGINT UNSIGNED NULL,
            title VARCHAR(180) NOT NULL,
            slug VARCHAR(160) NOT NULL UNIQUE,
            summary VARCHAR(240) NOT NULL,
            description TEXT NOT NULL,
            level ENUM('beginner','intermediate','advanced') NOT NULL,
            duration_hours SMALLINT UNSIGNED NOT NULL,
            cover_image_url VARCHAR(500) NOT NULL DEFAULT '',
            published TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_courses_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
            CONSTRAINT fk_courses_instructor FOREIGN KEY (instructor_id) REFERENCES users(id) ON DELETE SET NULL,
            INDEX idx_courses_published_level (published, level)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS course_modules (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            course_id BIGINT UNSIGNED NOT NULL,
            title VARCHAR(180) NOT NULL,
            position SMALLINT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            UNIQUE KEY unique_course_module_position (course_id, position)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS lessons (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            module_id BIGINT UNSIGNED NOT NULL,
            created_by_id BIGINT UNSIGNED NULL,
            title VARCHAR(180) NOT NULL,
            description TEXT NULL,
            video_url VARCHAR(500) NOT NULL DEFAULT '',
            video_file_path VARCHAR(500) NOT NULL DEFAULT '',
            caption_pt_text TEXT NULL,
            caption_en_text TEXT NULL,
            caption_es_text TEXT NULL,
            duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
            position SMALLINT UNSIGNED NOT NULL,
            published TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_lessons_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE CASCADE,
            CONSTRAINT fk_lessons_created_by FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE SET NULL,
            UNIQUE KEY unique_module_lesson_position (module_id, position)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS course_enrollments (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            student_id BIGINT UNSIGNED NOT NULL,
            course_id BIGINT UNSIGNED NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_enrollments_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            UNIQUE KEY unique_student_course_enrollment (student_id, course_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS lesson_progress (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            enrollment_id BIGINT UNSIGNED NOT NULL,
            lesson_id BIGINT UNSIGNED NOT NULL,
            watched_seconds INT UNSIGNED NOT NULL DEFAULT 0,
            completed TINYINT(1) NOT NULL DEFAULT 0,
            completed_at TIMESTAMP NULL DEFAULT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_progress_enrollment FOREIGN KEY (enrollment_id) REFERENCES course_enrollments(id) ON DELETE CASCADE,
            CONSTRAINT fk_progress_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
            UNIQUE KEY unique_enrollment_lesson_progress (enrollment_id, lesson_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS assessments (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            course_id BIGINT UNSIGNED NOT NULL,
            student_id BIGINT UNSIGNED NOT NULL,
            teacher_id BIGINT UNSIGNED NOT NULL,
            score DECIMAL(4,1) NOT NULL,
            feedback TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_assessments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
            CONSTRAINT fk_assessments_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_assessments_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE RESTRICT,
            UNIQUE KEY unique_student_course_assessment (student_id, course_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS support_tickets (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            student_id BIGINT UNSIGNED NOT NULL,
            course_id BIGINT UNSIGNED NULL,
            assigned_to_id BIGINT UNSIGNED NULL,
            subject VARCHAR(180) NOT NULL,
            status ENUM('open','in_progress','answered','resolved') NOT NULL DEFAULT 'open',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_tickets_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_tickets_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
            CONSTRAINT fk_tickets_assigned FOREIGN KEY (assigned_to_id) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS support_messages (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            ticket_id BIGINT UNSIGNED NOT NULL,
            author_id BIGINT UNSIGNED NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_messages_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE,
            CONSTRAINT fk_messages_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

function cps_seed_demo_data(PDO $pdo): void
{
    $teacherPassword = cps_env('SEED_TEACHER_PASSWORD', 'etec2026') ?? 'etec2026';
    $studentPassword = cps_env('SEED_STUDENT_PASSWORD', '2026') ?? '2026';

    cps_upsert_user($pdo, 'professor.cps@etec.sp.gov.br', $teacherPassword, 'Marina', 'CPS', 'teacher');
    cps_upsert_user($pdo, 'aluno.cps@etec.sp.gov.br', $studentPassword, 'Ana', 'Silva', 'student');

    $teacher = cps_fetch_one($pdo, 'SELECT * FROM users WHERE email = ?', ['professor.cps@etec.sp.gov.br']);
    $student = cps_fetch_one($pdo, 'SELECT * FROM users WHERE email = ?', ['aluno.cps@etec.sp.gov.br']);

    $categories = [
        'front-end' => ['Front-end', 'Interfaces web, responsividade e experiencia do usuario.'],
        'back-end' => ['Back-end', 'APIs, persistencia de dados e aplicacoes web.'],
        'design' => ['Design', 'Pesquisa, prototipacao e experiencia do usuario.'],
    ];
    $categoryIds = [];

    foreach ($categories as $slug => [$name, $description]) {
        $pdo->prepare('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)')->execute([$name, $slug, $description]);
        $categoryIds[$slug] = (int)cps_fetch_one($pdo, 'SELECT id FROM categories WHERE slug = ?', [$slug])['id'];
    }

    $courses = cps_seed_courses();

    foreach ($courses as $course) {
        $pdo->prepare('INSERT INTO courses (category_id, instructor_id, title, slug, summary, description, level, duration_hours, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE category_id = VALUES(category_id), instructor_id = VALUES(instructor_id), title = VALUES(title), summary = VALUES(summary), description = VALUES(description), level = VALUES(level), duration_hours = VALUES(duration_hours), published = 1')
            ->execute([$categoryIds[$course['category']], $teacher['id'], $course['title'], $course['slug'], $course['summary'], $course['description'], $course['level'], $course['duration_hours']]);

        $courseRow = cps_fetch_one($pdo, 'SELECT id FROM courses WHERE slug = ?', [$course['slug']]);
        $courseId = (int)$courseRow['id'];

        foreach ($course['topics'] as $index => $topic) {
            $position = $index + 1;
            $pdo->prepare('INSERT INTO course_modules (course_id, title, position) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title)')->execute([$courseId, $topic, $position]);
        }

        $pdo->prepare('INSERT IGNORE INTO course_enrollments (student_id, course_id) VALUES (?, ?)')->execute([$student['id'], $courseId]);
    }
}

function cps_seed_courses(): array
{
    return [
        ['slug' => 'html-css-completo', 'category' => 'front-end', 'title' => 'HTML & CSS Completo', 'summary' => 'Base essencial para construir interfaces web modernas.', 'description' => 'Do HTML semantico ao CSS responsivo com boas praticas de acessibilidade.', 'level' => 'beginner', 'duration_hours' => 40, 'topics' => ['Introducao ao HTML e CSS', 'HTML Semantico', 'CSS Posicionamento e Layout', 'Flexbox na pratica', 'CSS Grid completo', 'Projeto Final Landing Page']],
        ['slug' => 'javascript-do-zero-ao-avancado', 'category' => 'front-end', 'title' => 'JavaScript do Zero ao Avancado', 'summary' => 'Linguagem universal da web com DOM, eventos e APIs.', 'description' => 'Aprenda JavaScript moderno com ES6+, async/await e manipulacao do DOM.', 'level' => 'intermediate', 'duration_hours' => 50, 'topics' => ['Fundamentos do JavaScript', 'Funcoes e Escopo', 'DOM e eventos', 'Fetch API e Promises', 'Projeto final']],
        ['slug' => 'react-typescript', 'category' => 'front-end', 'title' => 'React & TypeScript', 'summary' => 'Componentes robustos, hooks e tipagem para interfaces.', 'description' => 'Construa aplicacoes robustas com React, Hooks e TypeScript.', 'level' => 'advanced', 'duration_hours' => 60, 'topics' => ['Componentes e props', 'Hooks essenciais', 'TypeScript no React', 'Estado global']],
        ['slug' => 'node-js-express', 'category' => 'back-end', 'title' => 'Node.js & Express', 'summary' => 'APIs REST profissionais com Node.js e Express.', 'description' => 'Crie APIs REST profissionais com Node.js, Express e MongoDB.', 'level' => 'intermediate', 'duration_hours' => 45, 'topics' => ['Criando APIs REST', 'Rotas e middlewares', 'Autenticacao', 'Persistencia de dados']],
        ['slug' => 'python-django', 'category' => 'back-end', 'title' => 'Python & Django', 'summary' => 'Aplicacoes web completas com Python e Django.', 'description' => 'Desenvolva aplicacoes web completas com Python e Django.', 'level' => 'intermediate', 'duration_hours' => 48, 'topics' => ['Models e migrations', 'Views e rotas', 'Django REST Framework', 'Deploy']],
        ['slug' => 'banco-de-dados-sql-nosql', 'category' => 'back-end', 'title' => 'Banco de Dados SQL & NoSQL', 'summary' => 'Modelagem, consultas e bancos relacionais e documentais.', 'description' => 'Domine PostgreSQL, MySQL e MongoDB para qualquer projeto.', 'level' => 'beginner', 'duration_hours' => 38, 'topics' => ['Modelagem de dados', 'Consultas SQL', 'PostgreSQL e MySQL', 'MongoDB na pratica']],
        ['slug' => 'figma-para-developers', 'category' => 'design', 'title' => 'Figma para Developers', 'summary' => 'Prototipos, componentes e handoff para desenvolvimento.', 'description' => 'Aprenda a criar prototipos e design systems profissionais.', 'level' => 'beginner', 'duration_hours' => 30, 'topics' => ['Interface do Figma', 'Componentes e estilos', 'Prototipos navegaveis', 'Design handoff']],
        ['slug' => 'ui-ux-design-avancado', 'category' => 'design', 'title' => 'UI/UX Design Avancado', 'summary' => 'Pesquisa, usabilidade e design systems em profundidade.', 'description' => 'Aprofunde pesquisa, usabilidade e design systems.', 'level' => 'advanced', 'duration_hours' => 42, 'topics' => ['Pesquisa com usuarios', 'Arquitetura da informacao', 'Prototipos no Figma', 'Design system']],
        ['slug' => 'tailwind-css-masterclass', 'category' => 'front-end', 'title' => 'Tailwind CSS Masterclass', 'summary' => 'Interfaces modernas com utility-first CSS.', 'description' => 'Estilize interfaces modernas com utility-first CSS.', 'level' => 'intermediate', 'duration_hours' => 28, 'topics' => ['Fundamentos utility-first', 'Layout responsivo', 'Componentes com Tailwind', 'Customizacao do tema']],
    ];
}

function cps_upsert_user(PDO $pdo, string $email, string $password, string $firstName, string $lastName, string $role): void
{
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $pdo->prepare('INSERT INTO users (email, password_hash, first_name, last_name, role, is_active) VALUES (?, ?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), first_name = VALUES(first_name), last_name = VALUES(last_name), role = VALUES(role), is_active = 1')
        ->execute([$email, $hash, $firstName, $lastName, $role]);
}

function cps_fetch_one(PDO $pdo, string $sql, array $params = []): ?array
{
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

function cps_fetch_all(PDO $pdo, string $sql, array $params = []): array
{
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

function cps_run_api(): void
{
    cps_apply_cors();

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $path = rtrim($path, '/') . '/';

    if ($path === '/api/docs/') {
        cps_docs();
    }

    if (!str_starts_with($path, '/api/v1/')) {
        cps_error('Rota nao encontrada.', 404);
    }

    $route = substr($path, strlen('/api/v1/'));
    $segments = array_values(array_filter(explode('/', trim($route, '/')), fn($segment) => $segment !== ''));
    $pdo = cps_pdo();

    try {
        cps_dispatch($pdo, $method, $segments);
    } catch (PDOException $error) {
        cps_error('Erro de banco de dados: ' . $error->getMessage(), 500);
    } catch (Throwable $error) {
        cps_error($error->getMessage(), 500);
    }
}

function cps_docs(): void
{
    cps_send_html('<!doctype html><meta charset="utf-8"><title>CPS Academy PHP API</title><body style="font-family:Arial,sans-serif;margin:40px"><h1>CPS Academy PHP API</h1><p>Backend PHP + MySQL ativo.</p><ul><li>POST /api/v1/auth/login/</li><li>GET /api/v1/learning/courses/</li><li>GET /api/v1/learning/courses/{slug}/</li><li>GET/POST /api/v1/teaching/support-tickets/</li></ul></body>');
}

function cps_dispatch(PDO $pdo, string $method, array $segments): void
{
    if (($segments[0] ?? '') === 'auth') {
        cps_auth_routes($pdo, $method, array_slice($segments, 1));
    }

    if (($segments[0] ?? '') === 'learning') {
        cps_learning_routes($pdo, $method, array_slice($segments, 1));
    }

    if (($segments[0] ?? '') === 'teaching') {
        cps_teaching_routes($pdo, $method, array_slice($segments, 1));
    }

    cps_error('Rota nao encontrada.', 404);
}

function cps_auth_routes(PDO $pdo, string $method, array $segments): void
{
    $action = $segments[0] ?? '';

    if ($method === 'POST' && $action === 'login') {
        $payload = cps_json_input();
        $email = strtolower(trim((string)($payload['email'] ?? '')));
        $password = (string)($payload['password'] ?? '');
        $user = cps_fetch_one($pdo, 'SELECT * FROM users WHERE email = ? AND is_active = 1', [$email]);

        if (!$user || !password_verify($password, $user['password_hash'])) {
            cps_send_json(['non_field_errors' => ['E-mail ou senha invalidos.']], 400);
        }

        $token = bin2hex(random_bytes(32));
        $pdo->prepare('DELETE FROM auth_tokens WHERE user_id = ?')->execute([$user['id']]);
        $pdo->prepare('INSERT INTO auth_tokens (token, user_id) VALUES (?, ?)')->execute([$token, $user['id']]);
        cps_send_json(['token' => $token, 'user' => cps_user($user)]);
    }

    if ($method === 'POST' && $action === 'logout') {
        $auth = cps_require_user($pdo);
        $pdo->prepare('DELETE FROM auth_tokens WHERE token = ?')->execute([$auth['token']]);
        cps_send_json(null, 204);
    }

    if ($action === 'me') {
        $auth = cps_require_user($pdo);

        if ($method === 'GET') {
            cps_send_json(cps_user($auth['user']));
        }

        if ($method === 'PATCH') {
            $payload = cps_json_input();
            $pdo->prepare('UPDATE users SET first_name = COALESCE(?, first_name), last_name = COALESCE(?, last_name), avatar_url = COALESCE(?, avatar_url) WHERE id = ?')
                ->execute([$payload['first_name'] ?? null, $payload['last_name'] ?? null, $payload['avatar_url'] ?? null, $auth['user']['id']]);
            cps_send_json(cps_user(cps_fetch_one($pdo, 'SELECT * FROM users WHERE id = ?', [$auth['user']['id']])));
        }
    }

    cps_error('Rota de autenticacao nao encontrada.', 404);
}

function cps_learning_routes(PDO $pdo, string $method, array $segments): void
{
    $resource = $segments[0] ?? '';

    if ($method === 'GET' && $resource === 'categories') {
        cps_send_json(['results' => array_map(fn($row) => cps_category($row), cps_fetch_all($pdo, 'SELECT * FROM categories ORDER BY name'))]);
    }

    if ($resource === 'courses') {
        cps_course_routes($pdo, $method, array_slice($segments, 1));
    }

    if ($resource === 'enrollments' && $method === 'GET') {
        $auth = cps_require_role($pdo, 'student');
        cps_send_json(['results' => cps_enrollments($pdo, (int)$auth['user']['id'])]);
    }

    if ($resource === 'lessons') {
        cps_lesson_routes($pdo, $method, array_slice($segments, 1));
    }

    cps_error('Rota learning nao encontrada.', 404);
}

function cps_course_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method === 'GET' && count($segments) === 0) {
        $auth = cps_optional_user($pdo);
        $courses = cps_fetch_all($pdo, 'SELECT c.*, cat.name category_name, cat.slug category_slug, cat.description category_description, u.email instructor_email, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM courses c JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE c.published = 1 ORDER BY c.title');
        cps_send_json(['results' => array_map(fn($row) => cps_course_list($pdo, $row, $auth['user'] ?? null), $courses)]);
    }

    $slug = $segments[0] ?? '';

    if ($slug === '') {
        cps_error('Curso nao encontrado.', 404);
    }

    if (($segments[1] ?? '') === 'enroll' && $method === 'POST') {
        $auth = cps_require_role($pdo, 'student');
        $course = cps_course_by_slug($pdo, $slug);

        if (!$course) {
            cps_error('Curso nao encontrado.', 404);
        }

        $pdo->prepare('INSERT IGNORE INTO course_enrollments (student_id, course_id) VALUES (?, ?)')->execute([$auth['user']['id'], $course['id']]);
        $enrollment = cps_fetch_one($pdo, 'SELECT * FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$auth['user']['id'], $course['id']]);
        cps_send_json(cps_enrollment($pdo, $enrollment), 201);
    }

    if ($method === 'GET') {
        $auth = cps_optional_user($pdo);
        $course = cps_course_by_slug($pdo, $slug);

        if (!$course) {
            cps_error('Curso nao encontrado.', 404);
        }

        cps_send_json(cps_course_detail($pdo, $course, $auth['user'] ?? null));
    }

    cps_error('Metodo de curso nao permitido.', 405);
}

function cps_lesson_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method === 'GET' && count($segments) === 0) {
        $mine = ($_GET['mine'] ?? '') !== '';
        $params = [];
        $where = 'WHERE l.published = 1';

        if ($mine) {
            $auth = cps_require_role($pdo, 'teacher');
            $where .= ' AND l.created_by_id = ?';
            $params[] = $auth['user']['id'];
        }

        $rows = cps_fetch_all($pdo, cps_lesson_select_sql() . " {$where} ORDER BY l.updated_at DESC", $params);
        cps_send_json(['results' => array_map(fn($row) => cps_lesson($row), $rows)]);
    }

    if ($method === 'POST' && count($segments) === 0) {
        $auth = cps_require_role($pdo, 'teacher');
        cps_create_lesson($pdo, $auth['user']);
    }

    $id = (int)($segments[0] ?? 0);

    if ($id <= 0) {
        cps_error('Aula nao encontrada.', 404);
    }

    if (($segments[1] ?? '') === 'progress' && in_array($method, ['PUT', 'PATCH'], true)) {
        cps_update_progress($pdo, $id);
    }

    if (($segments[1] ?? '') === 'captions' && $method === 'POST') {
        cps_require_user($pdo);
        $payload = cps_json_input();
        $language = strtolower((string)($payload['language'] ?? 'pt'));
        $column = in_array($language, ['pt', 'en', 'es'], true) ? "caption_{$language}_text" : 'caption_pt_text';
        $lesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$id]);

        if (!$lesson) {
            cps_error('Aula nao encontrada.', 404);
        }

        $caption = $lesson[$column] ?: 'Legenda automatica indisponivel no backend PHP local.';
        cps_send_json(['language' => $language, 'caption_text' => $caption, 'lesson' => cps_lesson($lesson)]);
    }

    if ($method === 'PATCH') {
        $auth = cps_require_role($pdo, 'teacher');
        cps_update_lesson($pdo, $id, $auth['user']);
    }

    if ($method === 'DELETE') {
        $auth = cps_require_role($pdo, 'teacher');
        $lesson = cps_fetch_one($pdo, 'SELECT l.* FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = ? AND (c.instructor_id = ? OR l.created_by_id = ?)', [$id, $auth['user']['id'], $auth['user']['id']]);

        if (!$lesson) {
            cps_error('Aula nao encontrada.', 404);
        }

        $pdo->prepare('DELETE FROM lessons WHERE id = ?')->execute([$id]);
        cps_send_json(null, 204);
    }

    cps_error('Metodo de aula nao permitido.', 405);
}

function cps_teaching_routes(PDO $pdo, string $method, array $segments): void
{
    $resource = $segments[0] ?? '';

    if ($resource === 'support-tickets') {
        cps_support_routes($pdo, $method, array_slice($segments, 1));
    }

    if ($resource === 'assessments') {
        cps_assessment_routes($pdo, $method);
    }

    cps_error('Rota teaching nao encontrada.', 404);
}

function cps_support_routes(PDO $pdo, string $method, array $segments): void
{
    if ($method === 'GET' && count($segments) === 0) {
        $auth = cps_require_user($pdo);
        cps_send_json(['results' => cps_support_tickets($pdo, $auth['user'])]);
    }

    if ($method === 'POST' && count($segments) === 0) {
        $auth = cps_require_role($pdo, 'student');
        $payload = cps_json_input();
        $courseId = isset($payload['course']) ? (int)$payload['course'] : null;
        $subject = trim((string)($payload['subject'] ?? 'Duvida do aluno'));
        $content = trim((string)($payload['content'] ?? ''));

        if ($content === '') {
            cps_error('Informe a mensagem do chamado.');
        }

        if ($courseId) {
            $enrollment = cps_fetch_one($pdo, 'SELECT id FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$auth['user']['id'], $courseId]);

            if (!$enrollment) {
                cps_error('Matricule-se no curso antes de abrir um chamado sobre ele.', 403);
            }
        }

        $pdo->beginTransaction();
        $pdo->prepare('INSERT INTO support_tickets (student_id, course_id, subject) VALUES (?, ?, ?)')->execute([$auth['user']['id'], $courseId ?: null, $subject]);
        $ticketId = (int)$pdo->lastInsertId();
        $pdo->prepare('INSERT INTO support_messages (ticket_id, author_id, content) VALUES (?, ?, ?)')->execute([$ticketId, $auth['user']['id'], $content]);
        $pdo->commit();
        cps_send_json(cps_support_ticket($pdo, $ticketId), 201);
    }

    $id = (int)($segments[0] ?? 0);

    if ($id > 0 && ($segments[1] ?? '') === 'reply' && $method === 'POST') {
        $auth = cps_require_user($pdo);
        $payload = cps_json_input();
        $content = trim((string)($payload['content'] ?? ''));

        if ($content === '') {
            cps_error('Informe a resposta.');
        }

        $ticket = cps_support_ticket_row($pdo, $id);

        if (!$ticket) {
            cps_error('Chamado nao encontrado.', 404);
        }

        $pdo->beginTransaction();

        if ($auth['user']['role'] === 'teacher') {
            $pdo->prepare("UPDATE support_tickets SET assigned_to_id = ?, status = 'answered' WHERE id = ?")->execute([$auth['user']['id'], $id]);
        } else {
            $pdo->prepare("UPDATE support_tickets SET status = 'open' WHERE id = ?")->execute([$id]);
        }

        $pdo->prepare('INSERT INTO support_messages (ticket_id, author_id, content) VALUES (?, ?, ?)')->execute([$id, $auth['user']['id'], $content]);
        $messageId = (int)$pdo->lastInsertId();
        $pdo->commit();
        cps_send_json(cps_support_message($pdo, $messageId), 201);
    }

    cps_error('Metodo de suporte nao permitido.', 405);
}

function cps_assessment_routes(PDO $pdo, string $method): void
{
    $auth = cps_require_user($pdo);

    if ($method === 'GET') {
        $where = $auth['user']['role'] === 'teacher' ? 'a.teacher_id = ?' : 'a.student_id = ?';
        $rows = cps_fetch_all($pdo, 'SELECT a.* FROM assessments a WHERE ' . $where . ' ORDER BY a.updated_at DESC', [$auth['user']['id']]);
        cps_send_json(['results' => $rows]);
    }

    if ($method === 'POST') {
        $teacher = cps_require_role($pdo, 'teacher');
        $payload = cps_json_input();
        $pdo->prepare('INSERT INTO assessments (course_id, student_id, teacher_id, score, feedback) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE teacher_id = VALUES(teacher_id), score = VALUES(score), feedback = VALUES(feedback)')
            ->execute([(int)$payload['course'], (int)$payload['student'], $teacher['user']['id'], (float)$payload['score'], (string)($payload['feedback'] ?? '')]);
        cps_send_json(['detail' => 'Avaliacao salva.'], 201);
    }

    cps_error('Metodo de avaliacao nao permitido.', 405);
}

function cps_require_user(PDO $pdo): array
{
    $auth = cps_optional_user($pdo);

    if (!$auth) {
        cps_error('Sessao expirada. Faca login novamente.', 401);
    }

    return $auth;
}

function cps_require_role(PDO $pdo, string $role): array
{
    $auth = cps_require_user($pdo);

    if ($auth['user']['role'] !== $role) {
        cps_error('Esta operacao nao pertence ao seu perfil.', 403);
    }

    return $auth;
}

function cps_optional_user(PDO $pdo): ?array
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';

    if (!preg_match('/^Token\s+([a-f0-9]{64})$/i', $header, $matches)) {
        return null;
    }

    $token = strtolower($matches[1]);
    $row = cps_fetch_one($pdo, 'SELECT u.*, t.token FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ? AND u.is_active = 1', [$token]);

    if (!$row) {
        return null;
    }

    return ['token' => $token, 'user' => $row];
}

function cps_user(array $row): array
{
    return [
        'id' => (int)$row['id'],
        'email' => $row['email'],
        'first_name' => $row['first_name'],
        'last_name' => $row['last_name'],
        'full_name' => trim($row['first_name'] . ' ' . $row['last_name']) ?: $row['email'],
        'role' => $row['role'],
        'avatar_url' => $row['avatar_url'] ?? '',
        'date_joined' => cps_iso($row['created_at'] ?? null),
    ];
}

function cps_public_user(?array $row, string $prefix = ''): ?array
{
    if (!$row || !isset($row[$prefix . 'id'])) {
        return null;
    }

    return [
        'id' => (int)$row[$prefix . 'id'],
        'first_name' => $row[$prefix . 'first_name'] ?? '',
        'last_name' => $row[$prefix . 'last_name'] ?? '',
        'full_name' => trim(($row[$prefix . 'first_name'] ?? '') . ' ' . ($row[$prefix . 'last_name'] ?? '')) ?: ($row[$prefix . 'email'] ?? ''),
        'role' => $row[$prefix . 'role'] ?? '',
        'avatar_url' => $row[$prefix . 'avatar_url'] ?? '',
    ];
}

function cps_category(array $row): array
{
    return ['id' => (int)$row['id'], 'name' => $row['name'], 'slug' => $row['slug'], 'description' => $row['description'] ?? ''];
}

function cps_course_by_slug(PDO $pdo, string $slug): ?array
{
    return cps_fetch_one($pdo, 'SELECT c.*, cat.id category_id, cat.name category_name, cat.slug category_slug, cat.description category_description, u.id instructor_id, u.email instructor_email, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM courses c JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE c.slug = ? AND c.published = 1', [$slug]);
}

function cps_course_list(PDO $pdo, array $row, ?array $user = null): array
{
    return [
        'id' => (int)$row['id'],
        'title' => $row['title'],
        'slug' => $row['slug'],
        'summary' => $row['summary'],
        'level' => $row['level'],
        'duration_hours' => (int)$row['duration_hours'],
        'cover_image_url' => $row['cover_image_url'] ?? '',
        'category' => ['id' => (int)$row['category_id'], 'name' => $row['category_name'], 'slug' => $row['category_slug'], 'description' => $row['category_description'] ?? ''],
        'instructor' => cps_public_user($row, 'instructor_'),
        'enrollment_progress' => $user && $user['role'] === 'student' ? cps_course_progress($pdo, (int)$user['id'], (int)$row['id']) : null,
    ];
}

function cps_course_detail(PDO $pdo, array $row, ?array $user = null): array
{
    $course = cps_course_list($pdo, $row, $user);
    $course['description'] = $row['description'];
    $modules = cps_fetch_all($pdo, 'SELECT * FROM course_modules WHERE course_id = ? ORDER BY position', [$row['id']]);
    $course['modules'] = array_map(function (array $module) use ($pdo) {
        $lessons = cps_fetch_all($pdo, cps_lesson_select_sql() . ' WHERE l.module_id = ? AND l.published = 1 ORDER BY l.position', [$module['id']]);
        return [
            'id' => (int)$module['id'],
            'title' => $module['title'],
            'position' => (int)$module['position'],
            'lessons' => array_map(fn($lesson) => cps_lesson($lesson), $lessons),
        ];
    }, $modules);
    return $course;
}

function cps_enrollments(PDO $pdo, int $studentId): array
{
    $rows = cps_fetch_all($pdo, 'SELECT e.*, c.*, cat.id category_id, cat.name category_name, cat.slug category_slug, cat.description category_description, u.id instructor_id, u.email instructor_email, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM course_enrollments e JOIN courses c ON c.id = e.course_id JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE e.student_id = ? ORDER BY c.title', [$studentId]);
    return array_map(fn($row) => cps_enrollment($pdo, $row), $rows);
}

function cps_enrollment(PDO $pdo, array $row): array
{
    $course = isset($row['title']) ? cps_course_list($pdo, $row, ['id' => $row['student_id'], 'role' => 'student']) : cps_course_list($pdo, cps_course_by_id($pdo, (int)$row['course_id']), ['id' => $row['student_id'], 'role' => 'student']);
    $progress = cps_fetch_all($pdo, 'SELECT lp.*, l.id lesson_id, l.title lesson_title FROM lesson_progress lp JOIN lessons l ON l.id = lp.lesson_id WHERE lp.enrollment_id = ?', [$row['id']]);
    return [
        'id' => (int)$row['id'],
        'course' => $course,
        'created_at' => cps_iso($row['created_at']),
        'progress_percentage' => cps_course_progress($pdo, (int)$row['student_id'], (int)$row['course_id']),
        'lesson_progress' => array_map(fn($item) => [
            'lesson' => ['id' => (int)$item['lesson_id'], 'title' => $item['lesson_title']],
            'watched_seconds' => (int)$item['watched_seconds'],
            'completed' => (bool)$item['completed'],
            'completed_at' => cps_iso($item['completed_at']),
            'updated_at' => cps_iso($item['updated_at']),
        ], $progress),
    ];
}

function cps_course_by_id(PDO $pdo, int $id): ?array
{
    return cps_fetch_one($pdo, 'SELECT c.*, cat.id category_id, cat.name category_name, cat.slug category_slug, cat.description category_description, u.id instructor_id, u.email instructor_email, u.first_name instructor_first_name, u.last_name instructor_last_name, u.role instructor_role, u.avatar_url instructor_avatar_url FROM courses c JOIN categories cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id WHERE c.id = ?', [$id]);
}

function cps_course_progress(PDO $pdo, int $studentId, int $courseId): int
{
    $enrollment = cps_fetch_one($pdo, 'SELECT id FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$studentId, $courseId]);

    if (!$enrollment) {
        return 0;
    }

    $total = (int)cps_fetch_one($pdo, "SELECT COUNT(*) total FROM lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = ? AND l.published = 1 AND (l.video_url <> '' OR l.video_file_path <> '')", [$courseId])['total'];

    if ($total === 0) {
        return 0;
    }

    $done = (int)cps_fetch_one($pdo, 'SELECT COUNT(*) total FROM lesson_progress WHERE enrollment_id = ? AND completed = 1', [$enrollment['id']])['total'];
    return (int)round($done * 100 / $total);
}

function cps_lesson_select_sql(): string
{
    return 'SELECT l.*, m.title topic, c.slug course_slug, c.title course_title, u.id created_by_id, u.email created_by_email, u.first_name created_by_first_name, u.last_name created_by_last_name, u.role created_by_role, u.avatar_url created_by_avatar_url FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id LEFT JOIN users u ON u.id = l.created_by_id';
}

function cps_lesson(array $row): array
{
    $filePath = $row['video_file_path'] ?? '';
    return [
        'id' => (int)$row['id'],
        'title' => $row['title'],
        'description' => $row['description'] ?? '',
        'created_by' => cps_public_user($row, 'created_by_'),
        'video_url' => $row['video_url'] ?? '',
        'video_file' => $filePath,
        'video_source_url' => $filePath !== '' ? '/uploads/lessons/videos/' . basename($filePath) : ($row['video_url'] ?? ''),
        'caption_pt_text' => $row['caption_pt_text'] ?? '',
        'caption_en_text' => $row['caption_en_text'] ?? '',
        'caption_es_text' => $row['caption_es_text'] ?? '',
        'course_slug' => $row['course_slug'],
        'course_title' => $row['course_title'],
        'topic' => $row['topic'],
        'duration_seconds' => (int)$row['duration_seconds'],
        'position' => (int)$row['position'],
        'published' => (bool)$row['published'],
        'created_at' => cps_iso($row['created_at']),
        'updated_at' => cps_iso($row['updated_at']),
    ];
}

function cps_create_lesson(PDO $pdo, array $teacher): void
{
    $courseId = (int)($_POST['course'] ?? 0);
    $topic = trim((string)($_POST['topic'] ?? 'Aula'));
    $title = trim((string)($_POST['title'] ?? 'Nova aula'));
    $course = cps_fetch_one($pdo, 'SELECT * FROM courses WHERE id = ? AND instructor_id = ?', [$courseId, $teacher['id']]);

    if (!$course) {
        cps_error('Curso nao encontrado para este professor.', 404);
    }

    $module = cps_fetch_one($pdo, 'SELECT * FROM course_modules WHERE course_id = ? AND LOWER(title) = LOWER(?)', [$courseId, $topic]);

    if (!$module) {
        $position = (int)cps_fetch_one($pdo, 'SELECT COALESCE(MAX(position), 0) + 1 next_position FROM course_modules WHERE course_id = ?', [$courseId])['next_position'];
        $pdo->prepare('INSERT INTO course_modules (course_id, title, position) VALUES (?, ?, ?)')->execute([$courseId, $topic, $position]);
        $module = cps_fetch_one($pdo, 'SELECT * FROM course_modules WHERE id = ?', [$pdo->lastInsertId()]);
    }

    $videoFilePath = cps_save_video_upload();
    $videoUrl = trim((string)($_POST['video_url'] ?? ''));

    if ($videoUrl === '' && $videoFilePath === '') {
        cps_error('Informe uma URL ou envie um arquivo de video.');
    }

    $position = (int)cps_fetch_one($pdo, 'SELECT COALESCE(MAX(position), 0) + 1 next_position FROM lessons WHERE module_id = ?', [$module['id']])['next_position'];
    $pdo->prepare('INSERT INTO lessons (module_id, created_by_id, title, description, video_url, video_file_path, caption_pt_text, caption_en_text, caption_es_text, position, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$module['id'], $teacher['id'], $title, (string)($_POST['description'] ?? ''), $videoUrl, $videoFilePath, (string)($_POST['caption_pt_text'] ?? ''), (string)($_POST['caption_en_text'] ?? ''), (string)($_POST['caption_es_text'] ?? ''), $position, ($_POST['published'] ?? 'true') !== 'false' ? 1 : 0]);
    $lesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$pdo->lastInsertId()]);
    cps_send_json(cps_lesson($lesson), 201);
}

function cps_save_video_upload(): string
{
    if (!isset($_FILES['video_file']) || ($_FILES['video_file']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return '';
    }

    if ($_FILES['video_file']['error'] !== UPLOAD_ERR_OK) {
        cps_error('Nao foi possivel receber o video.');
    }

    $extension = strtolower(pathinfo($_FILES['video_file']['name'] ?? '', PATHINFO_EXTENSION));

    if (!in_array($extension, ['mp4', 'm4v', 'mov', 'webm'], true)) {
        cps_error('Envie um video em MP4, M4V, MOV ou WEBM.');
    }

    $dir = CPS_PUBLIC_DIR . '/uploads/lessons/videos';

    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }

    $filename = bin2hex(random_bytes(12)) . '.' . $extension;
    $target = $dir . '/' . $filename;

    if (!move_uploaded_file($_FILES['video_file']['tmp_name'], $target)) {
        cps_error('Nao foi possivel salvar o video.');
    }

    return 'uploads/lessons/videos/' . $filename;
}

function cps_update_lesson(PDO $pdo, int $id, array $teacher): void
{
    $lesson = cps_fetch_one($pdo, 'SELECT l.* FROM lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = ? AND (c.instructor_id = ? OR l.created_by_id = ?)', [$id, $teacher['id'], $teacher['id']]);

    if (!$lesson) {
        cps_error('Aula nao encontrada.', 404);
    }

    $payload = cps_json_input();
    $pdo->prepare('UPDATE lessons SET caption_pt_text = COALESCE(?, caption_pt_text), caption_en_text = COALESCE(?, caption_en_text), caption_es_text = COALESCE(?, caption_es_text) WHERE id = ?')
        ->execute([$payload['caption_pt_text'] ?? null, $payload['caption_en_text'] ?? null, $payload['caption_es_text'] ?? null, $id]);
    cps_send_json(cps_lesson(cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$id])));
}

function cps_update_progress(PDO $pdo, int $lessonId): void
{
    $auth = cps_require_role($pdo, 'student');
    $payload = cps_json_input();
    $lesson = cps_fetch_one($pdo, cps_lesson_select_sql() . ' WHERE l.id = ?', [$lessonId]);

    if (!$lesson) {
        cps_error('Aula nao encontrada.', 404);
    }

    $module = cps_fetch_one($pdo, 'SELECT course_id FROM course_modules WHERE id = ?', [$lesson['module_id']]);
    $enrollment = cps_fetch_one($pdo, 'SELECT * FROM course_enrollments WHERE student_id = ? AND course_id = ?', [$auth['user']['id'], $module['course_id']]);

    if (!$enrollment) {
        cps_error('Matricule-se no curso antes de registrar progresso.', 403);
    }

    $watched = isset($payload['watched_seconds']) ? max(0, (int)$payload['watched_seconds']) : 0;
    $completed = array_key_exists('completed', $payload) ? (bool)$payload['completed'] : false;
    $completedAt = $completed ? date('Y-m-d H:i:s') : null;
    $pdo->prepare('INSERT INTO lesson_progress (enrollment_id, lesson_id, watched_seconds, completed, completed_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE watched_seconds = GREATEST(watched_seconds, VALUES(watched_seconds)), completed = VALUES(completed), completed_at = VALUES(completed_at)')
        ->execute([$enrollment['id'], $lessonId, $watched, $completed ? 1 : 0, $completedAt]);
    $progress = cps_fetch_one($pdo, 'SELECT * FROM lesson_progress WHERE enrollment_id = ? AND lesson_id = ?', [$enrollment['id'], $lessonId]);
    cps_send_json(['lesson' => cps_lesson($lesson), 'watched_seconds' => (int)$progress['watched_seconds'], 'completed' => (bool)$progress['completed'], 'completed_at' => cps_iso($progress['completed_at']), 'updated_at' => cps_iso($progress['updated_at'])]);
}

function cps_support_tickets(PDO $pdo, array $user): array
{
    if ($user['role'] === 'teacher') {
        $rows = cps_fetch_all($pdo, 'SELECT st.* FROM support_tickets st LEFT JOIN courses c ON c.id = st.course_id WHERE st.assigned_to_id = ? OR (st.assigned_to_id IS NULL AND (c.instructor_id = ? OR st.course_id IS NULL)) ORDER BY st.updated_at DESC', [$user['id'], $user['id']]);
    } else {
        $rows = cps_fetch_all($pdo, 'SELECT * FROM support_tickets WHERE student_id = ? ORDER BY updated_at DESC', [$user['id']]);
    }

    return array_map(fn($row) => cps_support_ticket($pdo, (int)$row['id']), $rows);
}

function cps_support_ticket_row(PDO $pdo, int $id): ?array
{
    return cps_fetch_one($pdo, 'SELECT * FROM support_tickets WHERE id = ?', [$id]);
}

function cps_support_ticket(PDO $pdo, int $id): array
{
    $ticket = cps_fetch_one($pdo, 'SELECT st.*, s.email student_email, s.first_name student_first_name, s.last_name student_last_name, s.role student_role, s.avatar_url student_avatar_url, a.email assigned_email, a.first_name assigned_first_name, a.last_name assigned_last_name, a.role assigned_role, a.avatar_url assigned_avatar_url FROM support_tickets st JOIN users s ON s.id = st.student_id LEFT JOIN users a ON a.id = st.assigned_to_id WHERE st.id = ?', [$id]);
    $course = $ticket['course_id'] ? cps_course_by_id($pdo, (int)$ticket['course_id']) : null;
    $messages = cps_fetch_all($pdo, 'SELECT sm.*, u.id author_id, u.email author_email, u.first_name author_first_name, u.last_name author_last_name, u.role author_role, u.avatar_url author_avatar_url FROM support_messages sm JOIN users u ON u.id = sm.author_id WHERE sm.ticket_id = ? ORDER BY sm.created_at', [$id]);
    return [
        'id' => (int)$ticket['id'],
        'student' => cps_public_user($ticket, 'student_'),
        'course' => $course ? cps_course_list($pdo, $course) : null,
        'assigned_to' => cps_public_user($ticket, 'assigned_'),
        'subject' => $ticket['subject'],
        'status' => $ticket['status'],
        'messages' => array_map(fn($message) => cps_support_message_row($message), $messages),
        'created_at' => cps_iso($ticket['created_at']),
        'updated_at' => cps_iso($ticket['updated_at']),
    ];
}

function cps_support_message(PDO $pdo, int $id): array
{
    $message = cps_fetch_one($pdo, 'SELECT sm.*, u.id author_id, u.email author_email, u.first_name author_first_name, u.last_name author_last_name, u.role author_role, u.avatar_url author_avatar_url FROM support_messages sm JOIN users u ON u.id = sm.author_id WHERE sm.id = ?', [$id]);
    return cps_support_message_row($message);
}

function cps_support_message_row(array $message): array
{
    return [
        'id' => (int)$message['id'],
        'author' => cps_public_user($message, 'author_'),
        'content' => $message['content'],
        'created_at' => cps_iso($message['created_at']),
    ];
}

function cps_iso(?string $value): ?string
{
    if (!$value) {
        return null;
    }

    return date(DATE_ATOM, strtotime($value));
}

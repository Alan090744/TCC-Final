<?php

declare(strict_types=1);

require __DIR__ . '/app.php';

try {
    cps_setup_database();
    fwrite(STDOUT, "Banco MySQL preparado com sucesso.\n");
    fwrite(STDOUT, "Aluno: aluno.cps@etec.sp.gov.br / " . cps_env('SEED_STUDENT_PASSWORD', '2026') . "\n");
    fwrite(STDOUT, "Professor: professor.cps@etec.sp.gov.br / " . cps_env('SEED_TEACHER_PASSWORD', 'etec2026') . "\n");
} catch (Throwable $error) {
    fwrite(STDERR, "Erro ao preparar banco MySQL: {$error->getMessage()}\n");
    exit(1);
}

<?php

declare(strict_types=1);

final class RegistrationTestMailer implements HtmlMailTransport
{
    public array $messages = [];

    public function send(string $recipient, string $subject, string $text, ?string $html = null): void
    {
        $this->messages[] = compact('recipient', 'subject', 'text', 'html');
    }
}

function authRegressionDatabase(): ?PDO
{
    $connection = [getenv('DB_HOST'), getenv('DB_DATABASE'), getenv('DB_USERNAME')];
    if (!mysqlIntegrationTestsCanMutateDatabase($connection)) {
        fwrite(STDOUT, "SKIP  Auth regression requires an explicitly disposable MySQL database.\n");
        return null;
    }
    $pdo = new PDO(
        'mysql:host=' . $connection[0] . ';port=' . (getenv('DB_PORT') ?: '3306') . ';dbname=' . $connection[1] . ';charset=utf8mb4',
        $connection[2],
        (string) (getenv('DB_PASSWORD') ?: ''),
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
    foreach (['users', 'sellers', 'products', 'withdrawal_requests', 'email_verification_tokens', 'password_reset_tokens', 'rate_limits', 'admin_audit_log'] as $table) {
        // MySQL rejects CREATE TEMPORARY TABLE users LIKE users because the
        // source and destination resolve to the same table alias. Copy through
        // a uniquely named temporary template so the fixture remains isolated.
        $template = "auth_regression_{$table}_template";
        $pdo->exec("CREATE TEMPORARY TABLE `{$template}` LIKE `{$table}`");
        $pdo->exec("CREATE TEMPORARY TABLE `{$table}` LIKE `{$template}`");
        $pdo->exec("DROP TEMPORARY TABLE `{$template}`");
    }
    return $pdo;
}

return [
    'verification mail includes the brand, escapes names and preserves all four digits' => static function (): void {
        $url = 'https://shop.example.test/verify-email';
        $message = new VerificationEmail('André & <b>Ana</b>', '0123', $url);
        $html = $message->html();
        assertTrueValue(str_contains($html, 'André &amp; &lt;b&gt;Ana&lt;/b&gt;'));
        assertTrueValue(str_contains($html, 'BOTANICAL ESSENCE'));
        assertTrueValue(str_contains($html, 'src="cid:' . VerificationEmail::LOGO_CID . '"'));
        assertTrueValue(is_readable(dirname(__DIR__) . '/resources/logo-botanical-crest.png'));
        assertTrueValue(str_contains($html, 'href="' . $url . '"'));
        assertTrueValue(str_contains($html, '>0123<'));
        assertTrueValue(str_contains($message->text(), '0123'));
        assertTrueValue(str_contains($html, 'quatro dígitos') && str_contains($html, '10 minutos'));
        assertTrueValue(str_contains($message->text(), '10 minutos'));
        assertTrueValue(str_contains($message->text(), $url));
        assertTrueValue(!str_contains($html, 'no computador'));
        $local = new VerificationEmail('Ana', '0123', 'http://localhost:4300/verify-email');
        assertTrueValue(str_contains($local->html(), 'no computador'));
        assertTrueValue(str_contains($local->text(), 'no computador'));
    },
    'demo SMTP is opt-in, validates the relay and only delivers authentication mail' => static function (): void {
        $local = [
            'APP_ENV' => 'development', 'APP_URL' => 'http://localhost:4300',
            'PAYMENT_EXECUTION_MODE' => 'local_simulation', 'STRIPE_SECRET_KEY' => '',
            'MAIL_TRANSPORT' => 'log', 'MAIL_FROM' => 'sender@example.test',
            'MAIL_HOST' => 'smtp.example.test', 'MAIL_USERNAME' => '', 'MAIL_PASSWORD' => '',
            'DEMO_AUTH_SMTP' => 'true',
        ];
        withEnvironment($local, static function (): void {
            RuntimeConfiguration::assertSafeStartup();
            assertSameValue('smtp', RuntimeConfiguration::mailTransport(forAuthentication: true));
            assertSameValue('log', RuntimeConfiguration::mailTransport());
        });
        withEnvironment([...$local, 'MAIL_HOST' => ''], static function (): void {
            assertHttpException(static fn () => RuntimeConfiguration::assertSafeStartup(), 503);
        });
        foreach ([['DEMO_AUTH_SMTP' => null], ['DEMO_AUTH_SMTP' => 'false'], ['APP_ENV' => 'test']] as $override) {
            withEnvironment([...$local, ...$override], static function (): void {
                assertSameValue('log', RuntimeConfiguration::mailTransport(forAuthentication: true));
            });
        }
    },
    'password recovery emails private, expiring links and revokes all links and sessions on use' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $pdo->exec("INSERT INTO users (name, email, password_hash, role, status, auth_version, email_verified_at)
            VALUES ('Ana Silva', 'ana@example.test', 'original', 'customer', 'active', 3, CURRENT_TIMESTAMP)");
        $mailer = new RegistrationTestMailer();
        $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        $input = ['email' => 'ana@example.test'];
        $request = static function (string $environment, string $transport, bool $demoSmtp = false) use ($service, $input, $mailer): string {
            $count = count($mailer->messages);
            $url = '';
            withEnvironment(['APP_ENV' => $environment, 'MAIL_TRANSPORT' => $transport, 'DEMO_AUTH_SMTP' => $demoSmtp ? 'true' : 'false', 'APP_URL' => 'https://shop.example.test/'],
                static function () use ($environment, $transport, $demoSmtp, $service, $input, $mailer, $count, &$url): void {
                    $response = $service->requestPasswordReset($input);
                    assertSameValue($count + 1, count($mailer->messages));
                    $message = $mailer->messages[$count];
                    assertSameValue($input['email'], $message['recipient']);
                    assertTrueValue(str_contains($message['text'], '30 minutos'));
                    assertTrueValue((bool) preg_match('~https://shop\.example\.test/reset-password#token=([a-f0-9]{64})~', $message['text'], $matches));
                    if ($environment === 'development' && $transport === 'log' && !$demoSmtp) {
                        assertTrueValue($matches[0] === ($response['developmentResetUrl'] ?? null));
                    } else {
                        assertTrueValue($response === []);
                    }
                    $url = $matches[1];
                });
            return $url;
        };
        $expired = $request('production', 'smtp');
        assertTrueValue(hash('sha256', $expired) === $pdo->query('SELECT token_hash FROM password_reset_tokens')->fetchColumn());
        $pdo->exec('UPDATE password_reset_tokens SET expires_at = CURRENT_TIMESTAMP - INTERVAL 1 SECOND');
        assertHttpException(static fn () => $service->resetPassword(['token' => $expired, 'password' => 'Abc1234!']), 422);
        $sibling = $request('development', 'log', true);
        $token = $request('development', 'log');
        assertTrueValue($sibling !== $token);
        assertHttpException(static fn () => $service->requestPasswordReset($input), 429);
        assertHttpException(static fn () => $service->resetPassword(['token' => $token, 'password' => '1234567']), 422, 'password');
        assertHttpException(static fn () => $service->resetPassword(['token' => $token, 'password' => 'Abcd1234']), 422, 'password');
        assertSameValue('original', $pdo->query('SELECT password_hash FROM users')->fetchColumn());
        $service->resetPassword(['token' => $token, 'password' => 'Abc1234!']);
        $user = $pdo->query('SELECT password_hash, auth_version FROM users')->fetch();
        assertTrueValue(password_verify('Abc1234!', $user['password_hash']));
        assertSameValue(4, (int) $user['auth_version']);
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM password_reset_tokens')->fetchColumn());
        foreach ([$sibling, $token] as $used) {
            assertHttpException(static fn () => $service->resetPassword(['token' => $used, 'password' => 'Xyz1234!']), 422);
        }
    },
    'password recovery skips unknown and pending accounts and removes undelivered links' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $pdo->exec("INSERT INTO users (name, email, password_hash, role, status, email_verified_at)
            VALUES ('Ana Silva', 'ana@example.test', 'original', 'customer', 'active', CURRENT_TIMESTAMP),
                   ('New User', 'pending@example.test', 'original', 'customer', 'pending', NULL)");
        $mailer = new class implements HtmlMailTransport {
            public int $attempts = 0;
            public function send(string $recipient, string $subject, string $text, ?string $html = null): void
            {
                $this->attempts++;
                throw new RuntimeException('SMTP unavailable');
            }
        };
        $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        foreach (['absent@example.test', 'pending@example.test', 'ana@example.test'] as $email) {
            assertTrueValue($service->requestPasswordReset(['email' => $email]) === []);
        }
        assertSameValue(1, $mailer->attempts);
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM password_reset_tokens')->fetchColumn());
    },
    'registration sends a single-use code that confirms the matching account' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $mailer = new RegistrationTestMailer();
        $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        $registration = ['name' => 'Ana Silva', 'email' => 'ana@example.test', 'password' => 'Abc1234!', 'role' => 'customer', 'acceptTerms' => true];
        assertHttpException(static fn () => $service->register([...$registration, 'password' => '12345678']), 422, 'password');
        $service->register($registration);
        assertSameValue(1, count($mailer->messages));
        assertTrueValue((bool) preg_match('/código de confirmação é ([0-9]{4})\./', $mailer->messages[0]['text'], $matches));
        assertSameValue(600, (int) $pdo->query('SELECT TIMESTAMPDIFF(SECOND, created_at, expires_at) FROM email_verification_tokens')->fetchColumn());
        assertSameValue(VerificationEmail::SUBJECT, $mailer->messages[0]['subject']);
        assertTrueValue(str_contains($mailer->messages[0]['html'], '>' . $matches[1] . '<'));
        assertTrueValue(!str_contains($mailer->messages[0]['text'], 'senha'));
        $input = ['email' => 'ana@example.test', 'code' => $matches[1]];
        $wrong = $matches[1] === '0000' ? '0001' : '0000';
        assertHttpException(static fn () => $service->verifyEmail([...$input, 'email' => 'different@example.test']), 422);
        assertHttpException(static fn () => $service->verifyEmail([...$input, 'code' => $wrong]), 422);
        assertHttpException(static fn () => $service->verifyEmail([...$input, 'token' => str_repeat('a', 64)]), 422);
        assertSameValue('pending', $pdo->query('SELECT status FROM users')->fetchColumn());
        $service->verifyEmail($input);
        assertSameValue('active', $pdo->query('SELECT status FROM users')->fetchColumn());
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM email_verification_tokens')->fetchColumn());
        assertHttpException(static fn () => $service->verifyEmail($input), 422);
    },
    'verification preserves leading zeroes and limits retries even across new sessions' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $service = new AuthService($pdo, new RegistrationTestMailer(), new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        $pdo->exec("INSERT INTO users (id, name, email, password_hash, role, status) VALUES
            (1, 'First User', 'first@example.test', 'original', 'customer', 'pending'),
            (2, 'Other User', 'other@example.test', 'original', 'customer', 'pending')");
        $insert = $pdo->prepare('INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
            VALUES (?, ?, CURRENT_TIMESTAMP + INTERVAL 10 MINUTE)');
        foreach ([1, 2] as $id) $insert->execute([$id, 'otp:' . password_hash('0123', PASSWORD_BCRYPT)]);
        foreach (['123', '00000123', '01a3', 123] as $invalid) {
            assertHttpException(static fn () => $service->verifyEmail(['email' => 'first@example.test', 'code' => $invalid]), 422);
        }
        $service->verifyEmail(['email' => 'first@example.test', 'code' => '0123']);
        for ($i = 0; $i < 5; $i++) {
            assertHttpException(static fn () => $service->verifyEmail(['email' => 'other@example.test', 'code' => '9999']), 422);
        }
        $other = new AuthService($pdo, new RegistrationTestMailer(), new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        assertHttpException(static fn () => $other->verifyEmail(['email' => 'other@example.test', 'code' => '0123']), 429);
        assertSameValue('pending', $pdo->query('SELECT status FROM users WHERE id = 2')->fetchColumn());
    },
    'confirmation rejects expired codes and still protects administrative links with the current password' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $service = new AuthService($pdo, new RegistrationTestMailer(), new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        $password = 'legacy-password';
        $email = 'ana@example.test';
        $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, status)
            VALUES (1, 'Ana Silva', :email, :hash, 'customer', 'pending')")
            ->execute([':email' => $email, ':hash' => password_hash($password, PASSWORD_DEFAULT)]);
        $token = bin2hex(random_bytes(32));
        $pdo->prepare('INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
            VALUES (1, :expired, CURRENT_TIMESTAMP - INTERVAL 1 SECOND), (1, :link, CURRENT_TIMESTAMP + INTERVAL 1 HOUR)')
            ->execute([':expired' => 'otp:' . password_hash('0123', PASSWORD_BCRYPT), ':link' => hash('sha256', $token)]);
        assertHttpException(static fn () => $service->verifyEmail(['email' => $email, 'code' => '0123']), 422);
        assertHttpException(static fn () => $service->verifyEmail(['token' => $token]), 422);
        assertHttpException(static fn () => $service->verifyEmail(['token' => $token, 'password' => 'wrong']), 422);
        assertSameValue('pending', $pdo->query('SELECT status FROM users')->fetchColumn());
        $service->verifyEmail(['token' => $token, 'password' => $password]);
        assertSameValue('active', $pdo->query('SELECT status FROM users')->fetchColumn());
    },
    'invalid seller fields do not exhaust signup limits before a valid registration' => static function (): void {
        $pdo = authRegressionDatabase();
        if (!$pdo) return;
        $mailer = new RegistrationTestMailer();
        $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        $input = ['name' => 'Sam', 'email' => 'seller@example.test', 'password' => 'Abc1234!', 'role' => 'seller',
            'acceptTerms' => true, 'storeName' => 'Garden', 'city' => 'Brussels', 'region' => 'Region', 'country' => 'Belgium'];
        foreach (['name', 'storeName', 'city', 'region', 'country'] as $field) {
            assertHttpException(fn () => $service->register([...$input, $field => ' A ']), 422, $field);
        }
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM rate_limits')->fetchColumn());
        assertSameValue(true, $service->register($input)['created']);
        assertSameValue(1, count($mailer->messages));
        assertSameValue(0, (int) $pdo->query('SELECT verified FROM sellers')->fetchColumn());
        assertSameValue('pending', $pdo->query('SELECT status FROM users')->fetchColumn());
    },
    'registration stays pending and can retry when email delivery fails' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $failingMailer = new class implements HtmlMailTransport {
            public function send(string $recipient, string $subject, string $text, ?string $html = null): void
            {
                throw new RuntimeException('SMTP unavailable');
            }
        };
        $input = ['name' => 'Ana Silva', 'email' => 'ana@example.test', 'password' => 'Abc1234!', 'role' => 'customer', 'acceptTerms' => true];
        $service = new AuthService($pdo, $failingMailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        assertHttpException(static fn () => $service->register($input), 503);
        assertSameValue($input['email'], SessionManager::registrationEmail());
        assertSameValue(0, SessionManager::registrationResendAfter());
        assertSameValue('pending', $pdo->query('SELECT status FROM users')->fetchColumn());
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM email_verification_tokens')->fetchColumn());
        $mailer = new RegistrationTestMailer();
        $retry = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        $retry->resendVerification(['email' => $input['email']]);
        assertSameValue(1, (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());
        assertSameValue(1, count($mailer->messages));
        assertSameValue(1, (int) $pdo->query('SELECT COUNT(*) FROM email_verification_tokens')->fetchColumn());
        $pdo->exec('UPDATE email_verification_tokens SET created_at = CURRENT_TIMESTAMP - INTERVAL 31 SECOND');
        $duplicate = $service->register($input);
        assertSameValue(false, $duplicate['created']);
        assertSameValue(true, $duplicate['deliveryFailed']);
        assertSameValue($input['email'], SessionManager::registrationEmail());
        assertSameValue(0, SessionManager::registrationResendAfter());
        assertTrueValue((bool) preg_match('/código de confirmação é ([0-9]{4})\./', $mailer->messages[0]['text'], $sent));
        $retry->verifyEmail(['email' => $input['email'], 'code' => $sent[1]]);
    },
    'verification resend respects the session, account cooldown and pending status' => static function (): void {
        $pdo = authRegressionDatabase();
        if (!$pdo) return;
        $previous = $_SESSION ?? [];
        try {
            $_SESSION = [];
            $mailer = new RegistrationTestMailer();
            $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
            $input = ['email' => 'ana@example.test'];
            $signup = $input + ['name' => 'Ana Silva', 'password' => 'Abc1234!', 'role' => 'customer', 'acceptTerms' => true];
            assertHttpException(static fn () => $service->resendVerification($input), 403);
            $service->register($signup);
            assertTrueValue(SessionManager::registrationResendAfter() > 0);
            assertHttpException(static fn () => $service->resendVerification(['email' => 'other@example.test']), 403);
            assertHttpException(static fn () => $service->resendVerification($input), 429);
            $original = $_SESSION;
            $_SESSION = [];
            $service->register($signup);
            assertSameValue(1, count($mailer->messages));
            SessionManager::delayRegistrationResend(0);
            assertHttpException(static fn () => $service->resendVerification($input), 429);
            assertTrueValue(SessionManager::registrationResendAfter() > 0);

            $pdo->exec('UPDATE email_verification_tokens SET created_at = CURRENT_TIMESTAMP - INTERVAL 30 SECOND');
            $before = $pdo->query('SELECT * FROM users')->fetch();
            $service->register([...$signup, 'name' => 'Another Name', 'password' => 'Different123!']);
            assertSameValue(2, count($mailer->messages));
            assertSameValue($input['email'], $mailer->messages[1]['recipient']);
            assertSameValue($before, $pdo->query('SELECT * FROM users')->fetch());
            assertHttpException(static fn () => $service->resendVerification($input), 429);
            $pdo->exec('UPDATE email_verification_tokens SET created_at = CURRENT_TIMESTAMP - INTERVAL 30 SECOND');
            SessionManager::delayRegistrationResend(0);
            $service->resendVerification($input);
            assertSameValue(3, count($mailer->messages));
            assertSameValue($before, $pdo->query('SELECT * FROM users')->fetch());
            $_SESSION = $original;
            SessionManager::delayRegistrationResend(0);
            assertHttpException(static fn () => $service->resendVerification($input), 429);
            assertTrueValue((bool) preg_match('/código de confirmação é ([0-9]{4})\./', $mailer->messages[2]['text'], $matches));
            assertTrueValue((bool) preg_match('/código de confirmação é ([0-9]{4})\./', $mailer->messages[1]['text'], $old));
            assertTrueValue($old[1] !== $matches[1]);
            assertSameValue(1, (int) $pdo->query('SELECT COUNT(*) FROM email_verification_tokens')->fetchColumn());
            assertHttpException(static fn () => $service->verifyEmail($input + ['code' => $old[1]]), 422);
            $service->verifyEmail($input + ['code' => $matches[1]]);
            SessionManager::delayRegistrationResend(0);
            $service->resendVerification($input);
            $duplicate = $service->register($signup);
            assertSameValue(false, $duplicate['created']);
            assertSameValue(null, SessionManager::registrationEmail());
            assertHttpException(static fn () => $service->resendVerification($input), 403);
            assertSameValue(3, count($mailer->messages));
            assertSameValue($before['password_hash'], $pdo->query('SELECT password_hash FROM users')->fetchColumn());
            assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM email_verification_tokens')->fetchColumn());
        } finally {
            $_SESSION = $previous;
        }
    },
    'repeating an initial signup sends a code only to the original address and protects other account states' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $previous = $_SESSION ?? [];
        try {
            $_SESSION = [];
            $pdo->exec("INSERT INTO users (name, email, password_hash, role, status, auth_version, is_demo) VALUES
                ('Original', 'initial@example.test', 'original', 'seller', 'pending', 1, FALSE),
                ('Changed', 'changed@example.test', 'original', 'customer', 'pending', 2, FALSE),
                ('Disabled', 'disabled@example.test', 'original', 'customer', 'disabled', 1, FALSE),
                ('Admin', 'admin@example.test', 'original', 'admin', 'pending', 1, FALSE)");
            $before = $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll();
            $mailer = new RegistrationTestMailer();
            $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
            foreach (['changed', 'disabled', 'admin', 'initial'] as $name) {
                $input = ['email' => $name . '@example.test'];
                $duplicate = $service->register($input + ['name' => 'New', 'password' => 'Different123!', 'role' => 'customer', 'acceptTerms' => true]);
                assertSameValue(false, $duplicate['created']);
                assertSameValue($name === 'initial' ? $input['email'] : null, SessionManager::registrationEmail());
                if ($name !== 'initial') assertHttpException(static fn () => $service->resendVerification($input), 403);
            }
            SessionManager::delayRegistrationResend(0);
            assertSameValue(['initial@example.test'], array_column($mailer->messages, 'recipient'));
            assertSameValue($before, $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll());
            $pdo->exec('UPDATE email_verification_tokens SET created_at = CURRENT_TIMESTAMP - INTERVAL 31 SECOND');
            $pdo->exec("UPDATE users SET auth_version = auth_version + 1 WHERE email = 'initial@example.test'");
            $service->resendVerification($input);
            assertSameValue(1, count($mailer->messages));
        } finally {
            $_SESSION = $previous;
        }
    },
    'public duplicate registration preserves pending established accounts, stores and tokens' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $password = 'Original-owner-password-2026!';
        $insert = $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, status, auth_version)
            VALUES (1, 'Existing Seller', 'seller@example.test', :password, 'seller', 'pending', 4),
                   (2, 'Pending Admin', 'admin@example.test', :adminPassword, 'admin', 'pending', 6)");
        $insert->execute([':password' => password_hash($password, PASSWORD_DEFAULT), ':adminPassword' => password_hash($password, PASSWORD_DEFAULT)]);
        $pdo->exec("INSERT INTO sellers (id, user_id, display_name, slug, city, state, country)
            VALUES (1, 1, 'Established Store', 'established-store', 'Brussels', 'Brussels-Capital', 'Belgium')");
        $pdo->exec("INSERT INTO products (id, seller_id, name, slug, description, category, price, stock)
            VALUES (1, 1, 'Existing plant', 'existing-plant', 'Existing description', 'Plantas', 10, 2)");
        $tokenHash = hash('sha256', 'existing-admin-email-change-token');
        $pdo->prepare('INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (1, :hash, CURRENT_TIMESTAMP + INTERVAL 24 HOUR)')
            ->execute([':hash' => $tokenHash]);
        $before = $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll();
        $store = $pdo->query('SELECT * FROM sellers')->fetchAll();
        $products = $pdo->query('SELECT * FROM products')->fetchAll();
        $mailer = new RegistrationTestMailer();
        $service = new AuthService($pdo, $mailer, new RateLimiter($pdo), new AdminNotificationService($pdo, new Mailer()));
        foreach (['seller@example.test', 'admin@example.test'] as $email) {
            $result = $service->register(['name' => 'Attacker Name', 'email' => $email, 'password' => 'Attacker-password-2026!', 'role' => 'customer', 'acceptTerms' => true]);
            assertSameValue(false, $result['created']);
            assertSameValue(null, $result['developmentVerificationUrl']);
        }
        assertSameValue($before, $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll());
        assertSameValue($store, $pdo->query('SELECT * FROM sellers')->fetchAll());
        assertSameValue($products, $pdo->query('SELECT * FROM products')->fetchAll());
        assertSameValue([$tokenHash], $pdo->query('SELECT token_hash FROM email_verification_tokens')->fetchAll(PDO::FETCH_COLUMN));
        assertSameValue([], $mailer->messages);

        // Even the existing password only permits a resend, never role/profile replacement.
        $pdo->exec('UPDATE email_verification_tokens SET created_at = CURRENT_TIMESTAMP - INTERVAL 30 SECOND');
        $service->register(['name' => 'Changed Name', 'email' => 'seller@example.test', 'password' => $password, 'role' => 'customer', 'acceptTerms' => true]);
        assertSameValue($before, $pdo->query('SELECT * FROM users ORDER BY id')->fetchAll());
        assertSameValue($store, $pdo->query('SELECT * FROM sellers')->fetchAll());
        assertSameValue(1, count($mailer->messages));
        assertTrueValue(str_contains($mailer->messages[0]['text'], 'Existing Seller'));
        assertSameValue(2, (int) $pdo->query('SELECT COUNT(*) FROM email_verification_tokens')->fetchColumn());
    },
    'deletion rechecks the admin and the selected account and protects self, demo and stale targets' => static function (): void {
        $pdo = authRegressionDatabase();
        if (!$pdo) return;
        $pdo->exec("INSERT INTO users (id, name, email, password_hash, role, status, is_demo, email_verified_at) VALUES
            (1, 'Admin', 'admin@example.test', 'stub', 'admin', 'active', FALSE, CURRENT_TIMESTAMP),
            (2, 'Demo', 'demo@example.test', 'stub', 'admin', 'active', TRUE, CURRENT_TIMESTAMP),
            (3, 'Customer', 'customer@example.test', 'stub', 'customer', 'active', FALSE, CURRENT_TIMESTAMP),
            (4, 'Pending', 'pending@example.test', 'stub', 'seller', 'pending', FALSE, NULL)");
        $service = new AdminService($pdo, new RateLimiter($pdo));
        $admin = ['id' => 1, 'authVersion' => 1];
        $self = ['id' => 1, 'email' => 'admin@example.test', 'role' => 'admin'];
        $target = ['id' => 4, 'email' => 'pending@example.test', 'role' => 'seller'];
        assertHttpException(fn () => $service->deleteUser($self, $admin), 409);
        assertHttpException(fn () => $service->deleteUser($self, ['id' => 2, 'authVersion' => 1]), 409);
        assertHttpException(fn () => $service->deleteUser(['id' => 2, 'email' => 'demo@example.test', 'role' => 'admin'], $admin), 409);
        assertHttpException(fn () => $service->deleteUser($target, ['id' => 3, 'authVersion' => 1]), 403);
        assertHttpException(fn () => $service->deleteUser($target, ['id' => 1, 'authVersion' => 2]), 403);
        assertHttpException(fn () => $service->deleteUser(['id' => 4], $admin), 422);
        assertHttpException(fn () => $service->deleteUser($target + ['force' => true], $admin), 422);
        assertHttpException(fn () => $service->deleteUser([...$target, 'email' => 'changed@example.test'], $admin), 409);
        assertHttpException(fn () => $service->deleteUser([...$target, 'role' => 'admin'], $admin), 409);
        assertSameValue(4, (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM admin_audit_log')->fetchColumn());
        assertSameValue(4, $service->deleteUser($target, $admin)['id']);
        assertHttpException(fn () => $service->deleteUser($target, $admin), 404);
        $audit = $pdo->query('SELECT * FROM admin_audit_log')->fetchAll();
        assertSameValue(1, count($audit));
        assertSameValue('user.deleted', $audit[0]['action_name']);
        assertSameValue(1, (int) $audit[0]['admin_user_id']);
        assertSameValue(4, (int) $audit[0]['target_id']);
        assertSameValue(['role' => 'seller', 'status' => 'pending'], json_decode($audit[0]['previous_value'], true));
        assertSameValue(null, $audit[0]['new_value']);
        $pdo->exec("INSERT INTO users (name, email, password_hash) VALUES ('New', 'pending@example.test', 'stub')");
    },
    'deletion protects archived seller products and return records and rolls back if audit fails' => static function (): void {
        $pdo = authRegressionDatabase();
        if (!$pdo) return;
        $pdo->exec("INSERT INTO users (id, name, email, password_hash, role, status, email_verified_at) VALUES
            (1, 'Admin', 'admin@example.test', 'stub', 'admin', 'active', CURRENT_TIMESTAMP),
            (2, 'Owner', 'owner@example.test', 'stub', 'customer', 'disabled', NULL),
            (3, 'Customer', 'buyer@example.test', 'stub', 'customer', 'active', CURRENT_TIMESTAMP),
            (4, 'Other', 'other@example.test', 'stub', 'customer', 'disabled', NULL)");
        $pdo->exec("INSERT INTO sellers (id, user_id, display_name, slug, city, state) VALUES (1, 2, 'Store', 'store', 'City', 'Region')");
        $pdo->exec("INSERT INTO products (seller_id, name, slug, description, category, price, status)
            VALUES (1, 'Plant', 'plant', 'Plant', 'Plantas', 12, 'archived')");
        $pdo->exec("INSERT INTO withdrawal_requests (request_number, order_id, user_id, request_type) VALUES ('TEST-1', 1, 3, 'withdrawal')");
        $service = new AdminService($pdo, new RateLimiter($pdo));
        $admin = ['id' => 1, 'authVersion' => 1];
        foreach ([2 => 'owner', 3 => 'buyer'] as $id => $name) {
            assertHttpException(fn () => $service->deleteUser(['id' => $id, 'email' => "$name@example.test", 'role' => 'customer'], $admin), 409);
        }
        $pdo->exec('ALTER TABLE admin_audit_log ADD CONSTRAINT chk_deletion_test CHECK (target_id <> 4)');
        try {
            $service->deleteUser(['id' => 4, 'email' => 'other@example.test', 'role' => 'customer'], $admin);
            throw new RuntimeException('Expected an audit failure.');
        } catch (PDOException $exception) {
            assertTrueValue(str_contains($exception->getMessage(), 'chk_deletion_test'));
        }
        assertSameValue(4, (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());
        assertSameValue(1, (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn());
        assertSameValue(1, (int) $pdo->query('SELECT COUNT(*) FROM withdrawal_requests')->fetchColumn());
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM admin_audit_log')->fetchColumn());
    },
    'deleting a disposable account preserves the order and removes only its dependent account data' => static function (): void {
        $connection = [getenv('DB_HOST'), getenv('DB_DATABASE'), getenv('DB_USERNAME')];
        if (!mysqlIntegrationTestsCanMutateDatabase($connection)) return;
        // Real constraints are absent on the temporary copies used by the other tests.
        $pdo = new PDO(
            'mysql:host=' . $connection[0] . ';port=' . (getenv('DB_PORT') ?: '3306') . ';dbname=' . $connection[1] . ';charset=utf8mb4',
            $connection[2], (string) getenv('DB_PASSWORD'),
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
        );
        $key = 'fixture-' . bin2hex(random_bytes(8));
        $email = "$key@example.test";
        $adminEmail = "admin-$email";
        try {
            $create = $pdo->prepare("INSERT INTO users (name, email, password_hash, role, status, email_verified_at)
                VALUES ('Test', ?, 'stub', ?, 'active', CURRENT_TIMESTAMP)");
            $create->execute([$adminEmail, 'admin']);
            $adminId = (int) $pdo->lastInsertId();
            $create->execute([$email, 'seller']);
            $id = (int) $pdo->lastInsertId();
            $pdo->prepare("INSERT INTO sellers (user_id, display_name, slug, city, state) VALUES (?, 'Test', ?, 'City', 'Region')")
                ->execute([$id, $key]);
            $pdo->prepare('INSERT INTO user_profiles (user_id) VALUES (?)')->execute([$id]);
            foreach (['email_verification_tokens', 'password_reset_tokens'] as $table) {
                $pdo->prepare("INSERT INTO $table (user_id, token_hash, expires_at) VALUES (?, ?, CURRENT_TIMESTAMP + INTERVAL 1 HOUR)")
                    ->execute([$id, hash('sha256', $key)]);
            }
            $pdo->prepare("INSERT INTO orders (order_number, user_id, customer_name, email, address_line, city, postal_code,
                delivery_method, payment_method, status, subtotal, shipping_amount, total, currency)
                VALUES (?, ?, 'Test', ?, 'Test', 'City', '1000', 'standard', 'test', 'cancelled', 10, 0, 10, 'EUR')")
                ->execute([$key, $id, $email]);
            $service = new AdminService($pdo, new RateLimiter($pdo));
            $service->deleteUser(['id' => $id, 'email' => $email, 'role' => 'seller'], ['id' => $adminId, 'authVersion' => 1]);
            $order = $pdo->prepare('SELECT user_id, total FROM orders WHERE order_number = ?');
            $order->execute([$key]);
            assertSameValue(['user_id' => null, 'total' => '10.00'], $order->fetch());
            foreach (['sellers', 'user_profiles', 'email_verification_tokens', 'password_reset_tokens'] as $table) {
                assertSameValue(0, (int) $pdo->query("SELECT COUNT(*) FROM $table WHERE user_id = $id")->fetchColumn());
            }
        } finally {
            $pdo->prepare('DELETE FROM orders WHERE order_number = ? AND email = ?')->execute([$key, $email]);
            if (isset($adminId, $id)) {
                $pdo->prepare("DELETE FROM admin_audit_log WHERE admin_user_id = ? AND action_name = 'user.deleted' AND target_id = ?")
                    ->execute([$adminId, $id]);
            }
            $pdo->prepare('DELETE FROM users WHERE email IN (?, ?)')->execute([$adminEmail, $email]);
        }
    },
    'membership updates reject revoked actors and obsolete session versions before mutations' => static function (): void {
        $pdo = authRegressionDatabase();
        if ($pdo === null) return;
        $insert = $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, status, auth_version, email_verified_at)
            VALUES (1, 'Revoked Admin', 'revoked@example.test', :hash, 'customer', 'disabled', 2, CURRENT_TIMESTAMP)");
        $insert->execute([':hash' => password_hash('Owner-password-2026!', PASSWORD_DEFAULT)]);
        $service = new AdminService($pdo, new RateLimiter($pdo));
        $input = ['id' => 1, 'name' => 'Revoked Admin', 'email' => 'revoked@example.test', 'role' => 'admin', 'status' => 'active', 'emailVerified' => true];
        assertHttpException(static fn () => $service->updateUser($input, ['id' => 1, 'authVersion' => 1]), 403);
        assertSameValue('customer', $pdo->query('SELECT role FROM users WHERE id = 1')->fetchColumn());
        assertSameValue('disabled', $pdo->query('SELECT status FROM users WHERE id = 1')->fetchColumn());
        $pdo->exec("UPDATE users SET role = 'admin', status = 'active' WHERE id = 1");
        assertHttpException(static fn () => $service->updateUser($input, ['id' => 1, 'authVersion' => 1]), 403);
        assertSameValue(0, (int) $pdo->query('SELECT COUNT(*) FROM admin_audit_log')->fetchColumn());
        assertSameValue(2, (int) $pdo->query('SELECT auth_version FROM users WHERE id = 1')->fetchColumn());
        // Failed authorization released the membership lock and a current actor still works.
        $result = $service->updateUser($input, ['id' => 1, 'authVersion' => 2]);
        assertSameValue('admin', $result['user']['role']);
    },
];

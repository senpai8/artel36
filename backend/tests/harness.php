<?php
declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

final class AssertionFailure extends RuntimeException {}

final class Suite
{
    private int $passed = 0;
    private int $failed = 0;
    public $beforeEach = null;

    public function test(string $label, callable $run): void
    {
        try {
            if ($this->beforeEach !== null) { ($this->beforeEach)($label); }
            $run();
            $this->passed++;
            echo "PASS {$label}\n";
        } catch (Throwable $e) {
            $this->failed++;
            if ($e instanceof AssertionFailure) { echo $e->getMessage() . "\n"; }
            // Only fixed test labels. No DB credentials or submitted fields in CI logs.
            echo "FAIL {$label} (" . get_class($e) . "; " . basename($e->getFile()) . ":" . $e->getLine() . ")\n";
        }
    }

    public function finish(): never
    {
        echo "RESULT {$this->passed} passed; {$this->failed} failed\n";
        exit($this->failed === 0 ? 0 : 1);
    }
}

function check(bool $condition): void
{
    if (!$condition) {
        $site = debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 1)[0];
        throw new AssertionFailure('ASSERTION_FAILED ' . basename($site['file']) . ':' . $site['line']);
    }
}

function sample(array $overrides = []): stdClass
{
    // Fictional NANP reserved 555-01xx range, no real visitor data.
    return (object) array_merge([
        'name' => 'Тестовый посетитель',
        'phone' => '+1 202 555 0100',
        'product_slug' => 'doktor-arteli',
        'message' => 'Синтетическая заявка для автоматической проверки',
        'consent' => true,
        'consent_version' => 'v1',
        'website' => '',
    ], $overrides);
}

function testServer(array $overrides = []): array
{
    return array_merge([
        'REQUEST_METHOD' => 'POST',
        'REQUEST_URI' => '/api/v1/leads',
        'REMOTE_ADDR' => '127.0.0.1',
        'HTTP_ORIGIN' => 'http://localhost:8080',
        'CONTENT_TYPE' => 'application/json',
    ], $overrides);
}

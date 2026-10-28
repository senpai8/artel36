<?php
declare(strict_types=1);

namespace Artel36;

final class Config
{
    public function __construct(private array $values = [])
    {
    }

    public static function load(): self
    {
        $path = getenv('ARTEL_ENV_FILE') ?: dirname(__DIR__) . '/.env';
        $values = [];
        if (is_file($path)) {
            $values = @parse_ini_file($path, false, INI_SCANNER_RAW);
            if ($values === false) {
                throw new \RuntimeException('CONFIG_INVALID');
            }
        }
        return new self(array_merge($values, getenv()));
    }

    public function get(string $key, string $default = ''): string
    {
        return (string) ($this->values[$key] ?? $default);
    }

    public function enabled(string $key): bool
    {
        return $this->get($key) === 'true';
    }

    public function integer(string $key, int $default, int $min, int $max): int
    {
        $value = filter_var($this->get($key, (string) $default), FILTER_VALIDATE_INT);
        if ($value === false || $value < $min || $value > $max) {
            throw new \RuntimeException('CONFIG_INVALID');
        }
        return $value;
    }

    public function origin(): string
    {
        $origin = $this->get('APP_ORIGIN');
        $canonical = Security::originOf($origin);
        if ($canonical === null || $canonical !== $origin) {
            throw new \RuntimeException('CONFIG_INVALID');
        }
        return $origin;
    }

    public function local(): bool
    {
        return in_array($this->get('APP_ENV', 'production'), ['local', 'test'], true);
    }

    public function intakeEnabled(): bool
    {
        return $this->enabled('LEADS_ENABLED') && ($this->local()
            || ($this->enabled('OPERATOR_READY') && $this->enabled('RU_STORAGE_CONFIRMED')));
    }
}

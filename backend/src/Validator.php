<?php
declare(strict_types=1);

namespace Artel36;

final class Validator
{
    private array $schema;
    private array $slugs;

    public function __construct(?string $contractRoot = null)
    {
        $contractRoot ??= dirname(__DIR__, 2) . '/contracts';
        $this->schema = json_decode((string) file_get_contents($contractRoot . '/lead-request.schema.json'), true, 32, JSON_THROW_ON_ERROR);
        $this->slugs = array_column(json_decode((string) file_get_contents($contractRoot . '/products.json'), true, 32, JSON_THROW_ON_ERROR), 'slug');
    }

    public function errors(\stdClass $input): array
    {
        $data = get_object_vars($input);
        $errors = [];
        if (array_diff(array_keys($data), array_keys($this->schema['properties']))) {
            // Do not echo arbitrary attacker-controlled field names.
            $errors['_request'] = 'unknown_fields';
        }
        foreach ($this->schema['required'] as $key) {
            if (!array_key_exists($key, $data)) {
                $errors[$key] = 'required';
            }
        }
        foreach ($this->schema['properties'] as $key => $rule) {
            if (!array_key_exists($key, $data)) {
                continue;
            }
            $value = $data[$key];
            if (array_key_exists('const', $rule) && $value !== $rule['const']) {
                $errors[$key] = 'invalid';
            }
            if (isset($rule['enum']) && !in_array($value, $rule['enum'], true)) {
                $errors[$key] = 'invalid';
            }
            if ($key === 'product_slug' && $value === null) {
                continue;
            }
            if (isset($rule['type'])) {
                if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) {
                    $errors[$key] = 'invalid';
                    continue;
                }
                $length = mb_strlen($value, 'UTF-8');
                if ($length < ($rule['minLength'] ?? 0) || $length > ($rule['maxLength'] ?? PHP_INT_MAX)) {
                    $errors[$key] = 'invalid';
                }
                if (isset($rule['pattern']) && !preg_match('~' . $rule['pattern'] . '~uD', $value)) {
                    $errors[$key] = 'invalid';
                }
            }
            if ($key === 'phone' && is_string($value)) {
                $digits = preg_replace('/[^0-9]/', '', $value);
                if (strlen($digits) < 7 || strlen($digits) > 15 || preg_match('/[\x00-\x1f\x7f]/', $value)) {
                    $errors[$key] = 'invalid';
                }
            }
            if ($key === 'name' && is_string($value) && (mb_strlen(trim($value)) < 2 || preg_match('/[\x00-\x1f\x7f]/', $value))) {
                $errors[$key] = 'invalid';
            }
            if ($key === 'message' && is_string($value) && str_contains($value, "\0")) {
                $errors[$key] = 'invalid';
            }
            if ($key === 'product_slug' && !in_array($value, $this->slugs, true)) {
                $errors[$key] = 'invalid';
            }
        }
        return $errors;
    }
}

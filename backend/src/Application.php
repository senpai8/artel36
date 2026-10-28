<?php
declare(strict_types=1);

namespace Artel36;

final class Application
{
    public function __construct(private Config $config)
    {
    }

    /** Return [HTTP status, JSON body, extra headers]. No transport side effects. */
    public function handle(array $server, string $body): array
    {
        try {
            if (!Security::transportAllowed($this->config, $server)) {
                return [403, ['code' => 'FORBIDDEN'], []];
            }
            $path = parse_url($server['REQUEST_URI'] ?? '/', PHP_URL_PATH);
            // PATH_INFO fallback for hosts without mod_rewrite; same handler and checks.
            $path = str_replace('/api/v1/index.php/', '/api/v1/', (string) $path);
            if (!in_array($path, ['/api/v1/health', '/api/v1/leads'], true)) {
                return [404, ['code' => 'NOT_FOUND'], []];
            }
            $method = $path === '/api/v1/health' ? 'GET' : 'POST';
            if (($server['REQUEST_METHOD'] ?? '') !== $method) {
                return [405, ['code' => 'METHOD_NOT_ALLOWED'], ['Allow' => $method]];
            }
            if ($path === '/api/v1/health') {
                return [200, ['status' => 'ok'], []];
            }
            if (!Security::sameOrigin($this->config, $server)) {
                return [403, ['code' => 'FORBIDDEN'], []];
            }
            if (!$this->config->intakeEnabled()) {
                return [503, ['code' => 'INTAKE_DISABLED'], []];
            }
            $type = strtolower(trim(explode(';', (string) ($server['CONTENT_TYPE'] ?? ''))[0]));
            if ($type !== 'application/json' || !empty($server['HTTP_CONTENT_ENCODING'])) {
                return [415, ['code' => 'UNSUPPORTED_MEDIA_TYPE'], []];
            }
            // 400 is the contract's malformed-request status; no new 413 contract.
            if (strlen($body) > 8192 || (float) ($server['CONTENT_LENGTH'] ?? 0) > 8192) {
                return [400, ['code' => 'PAYLOAD_TOO_LARGE'], []];
            }
            $db = Database::connect($this->config);
            [$allowed, $retry] = (new RateLimiter($db, $this->config))->consume($server['REMOTE_ADDR'] ?? '');
            if (!$allowed) {
                return [429, ['code' => 'RATE_LIMITED'], ['Retry-After' => (string) $retry]];
            }
            try {
                $data = json_decode($body, false, 32, JSON_THROW_ON_ERROR);
            } catch (\JsonException $e) {
                return [400, ['code' => 'INVALID_JSON'], []];
            }
            if (!$data instanceof \stdClass) {
                return [422, ['code' => 'VALIDATION_ERROR', 'fields' => ['_request' => 'object_required']], []];
            }
            $errors = (new Validator())->errors($data);
            if ($errors) {
                return [422, ['code' => 'VALIDATION_ERROR', 'fields' => $errors], []];
            }
            $id = (new LeadRepository($db))->save($data);
            return [201, ['id' => $id, 'status' => 'accepted', 'message' => 'Заявка сохранена'], []];
        } catch (\PDOException $e) {
            return [503, ['code' => 'SERVICE_UNAVAILABLE'], []];
        } catch (\Throwable $e) {
            return [500, ['code' => 'INTERNAL_ERROR'], []];
        }
    }
}

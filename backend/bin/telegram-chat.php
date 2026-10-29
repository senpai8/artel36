<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
try {
    require dirname(__DIR__) . '/bootstrap.php';
    $token = Artel36\Config::load()->get('TELEGRAM_BOT_TOKEN');
    if (!preg_match('/\A[0-9]+:[A-Za-z0-9_-]+\z/', $token)) { throw new RuntimeException(); }
    $curl = curl_init('https://api.telegram.org/bot' . $token . '/getUpdates');
    curl_setopt_array($curl, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => 'timeout=0&limit=100',
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2]);
    $raw = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    $body = is_string($raw) ? json_decode($raw, true) : null;
    if ($status !== 200 || ($body['ok'] ?? false) !== true) { throw new RuntimeException(); }
    $ids = [];
    foreach ($body['result'] as $update) {
        $id = $update['message']['chat']['id'] ?? null;
        if (is_int($id)) { $ids[(string) $id] = true; }
    }
    foreach (array_keys($ids) as $id) { echo $id . PHP_EOL; }
    if (!$ids) { echo "NO_CHAT: send /start to your dedicated bot first\n"; }
} catch (Throwable $e) {
    fwrite(STDERR, "TELEGRAM_SETUP_FAILED\n"); exit(1);
}

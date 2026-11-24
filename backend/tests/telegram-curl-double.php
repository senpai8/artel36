<?php
declare(strict_types=1);

namespace Artel36;

// Only the transfer and its HTTP status are synthetic. ext-curl owns the handle.
final class TelegramReply
{
    public static string|false $body = false;
    public static int $status = 0;
    public static int $calls = 0;
    public static ?\WeakReference $handle = null;

    public static function notifier(): ProductionNotifier
    {
        return new ProductionNotifier(new Config(['TELEGRAM_BOT_TOKEN' => '1:fixture', 'TELEGRAM_CHAT_ID' => '-42']));
    }
}

function curl_exec(\CurlHandle $handle): string|false
{
    TelegramReply::$calls++;
    TelegramReply::$handle = \WeakReference::create($handle);
    return TelegramReply::$body;
}

function curl_getinfo(\CurlHandle $handle, int $option): int
{
    if ($option !== CURLINFO_RESPONSE_CODE || TelegramReply::$handle?->get() !== $handle) {
        throw new \LogicException('Unexpected cURL info request');
    }
    return TelegramReply::$status;
}

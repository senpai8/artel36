<?php
declare(strict_types=1);

namespace Artel36;

final class NotificationContent
{
    public static function telegram(array $lead): string
    {
        // Explicit allowlist. Never serialize the lead or include input-derived text.
        return 'lead.created ' . $lead['id'] . ' ' . self::utc($lead['created_at']);
    }

    public static function email(array $lead): array
    {
        $lines = [
            'Событие' => 'Новая заявка АРТЕЛЬ 36',
            'ID' => $lead['id'],
            'Время UTC' => self::utc($lead['created_at']),
            'Имя' => $lead['name'],
            'Телефон' => $lead['phone'],
            'Товар' => $lead['product_slug'] ?? 'Не выбран',
            'Комментарий' => $lead['message'] ?? '',
            'Версия согласия' => $lead['consent_version'],
            'Согласие UTC' => self::utc($lead['consent_at']),
        ];
        $html = '<!doctype html><html lang="ru"><meta charset="utf-8"><body>';
        $text = '';
        foreach ($lines as $label => $value) {
            $html .= '<p><b>' . htmlspecialchars($label, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . ':</b> '
                . nl2br(htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')) . '</p>';
            $text .= $label . ': ' . $value . "\n";
        }
        return ['html' => $html . '</body></html>', 'text' => $text];
    }

    private static function utc(string $date): string
    {
        return (new \DateTimeImmutable($date, new \DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.u\Z');
    }
}
